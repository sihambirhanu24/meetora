import {
  Injectable,
  Logger,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
  HttpException,
  HttpStatus,
  Optional,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";
import { EmailService } from "../email/email.service";
import { NotificationsService } from "../notifications/notifications.service";
import { AccountStatus } from "@prisma/client";
import * as bcrypt from "bcrypt";
import * as crypto from "crypto";
import { RegisterDto } from "./dto/register.dto";
import { LoginDto } from "./dto/login.dto";
import { ForgotPasswordDto } from "./dto/forgot-password.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { ChangePasswordDto } from "./dto/change-password.dto";
import { GoogleProfilePayload } from "./strategies/google.strategy";
import { generateOpaqueToken, hashToken, safeEqual } from "./utils/token.util";

const BCRYPT_ROUNDS = 12;
// Pre-computed dummy bcrypt hash (cost 12) for constant-time unknown-user logins
const DUMMY_BCRYPT_HASH =
  "$2b$12$C6UzMDM.H6dfI/f/IKcEeO7u7f2I1n6a2w2O5mK8k7yF3G5zL8u2i";
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const EMAIL_LOCKOUT_THRESHOLD = 10;
const IP_LOCKOUT_THRESHOLD = 20;
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const EMAIL_OTP_TTL_MS = 10 * 60 * 1000;
const EMAIL_OTP_MAX_ATTEMPTS = 5;
const EMAIL_OTP_RECORD_RE = /^otp:(\d+):([a-f0-9]{64})$/;
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private emailService: EmailService,
    private configService: ConfigService,
    @Optional() private notificationsService?: NotificationsService,
  ) {}

  getCapabilities() {
    const emailDeliveryConfigured =
      typeof this.emailService.isConfigured === "function"
        ? this.emailService.isConfigured()
        : true;
    return {
      emailDeliveryConfigured,
    };
  }

  private isAllowedStatus(status: AccountStatus): boolean {
    // D5 soft email verification gating: allow ACTIVE and UNVERIFIED to authenticate.
    // SUSPENDED and DISABLED are strictly blocked.
    return (
      status === AccountStatus.ACTIVE || status === AccountStatus.UNVERIFIED
    );
  }

  // ==================== GOOGLE OAUTH & EXPLICIT LINKING (D8) ====================

  async googleLogin(
    googleUser: GoogleProfilePayload,
    deviceInfo?: string,
    ipAddress?: string,
  ) {
    if (!googleUser?.emailVerified) {
      throw new UnauthorizedException("google_email_unverified");
    }
    if (!googleUser?.providerId) {
      throw new UnauthorizedException("google_missing_provider_id");
    }

    const normalizedEmail = googleUser.email.toLowerCase().trim();

    // 1. Existing explicitly linked or Google-created account (lookup by unique googleId)
    let user = await this.prisma.user.findUnique({
      where: { googleId: googleUser.providerId },
    });

    if (user) {
      if (!this.isAllowedStatus(user.accountStatus)) {
        throw new UnauthorizedException("account_inactive");
      }

      // If this account was linked before matching-email auto-verification existed,
      // promote it safely when Google confirms the exact same verified email.
      const emailsMatch =
        normalizedEmail === user.email.toLowerCase().trim();
      if (!user.emailVerified && googleUser.emailVerified && emailsMatch) {
        const nextStatus =
          user.accountStatus === AccountStatus.UNVERIFIED
            ? AccountStatus.ACTIVE
            : user.accountStatus;
        user = await this.prisma.user.update({
          where: { id: user.id },
          data: {
            emailVerified: true,
            accountStatus: nextStatus,
            emailVerificationToken: null,
            emailVerificationExpiresAt: null,
          },
        });
      }
    } else {
      // 2. Check if an account already exists with this email.
      // Because GoogleStrategy enforces a trusted, verified, matching Google email,
      // safely link an unlinked existing account without overwriting its password
      // or bypassing SUSPENDED/DISABLED status.
      const existingByEmail = await this.prisma.user.findUnique({
        where: { email: normalizedEmail },
      });

      if (existingByEmail) {
        if (!this.isAllowedStatus(existingByEmail.accountStatus)) {
          throw new UnauthorizedException("account_inactive");
        }

        if (
          existingByEmail.googleId &&
          existingByEmail.googleId !== googleUser.providerId
        ) {
          throw new ConflictException("google_already_linked");
        }

        const shouldVerifyEmail = !existingByEmail.emailVerified;
        const nextStatus =
          shouldVerifyEmail &&
          existingByEmail.accountStatus === AccountStatus.UNVERIFIED
            ? AccountStatus.ACTIVE
            : existingByEmail.accountStatus;

        user = await this.prisma.user.update({
          where: { id: existingByEmail.id },
          data: {
            googleId: googleUser.providerId,
            googleEmail: normalizedEmail,
            googleLinkedAt: new Date(),
            ...(shouldVerifyEmail
              ? {
                  emailVerified: true,
                  accountStatus: nextStatus,
                  emailVerificationToken: null,
                  emailVerificationExpiresAt: null,
                }
              : {}),
          },
        });

        await this.notificationsService
          ?.createSecurityAlert(
            user.id,
            "Google Account Connected",
            "Your verified Google account was linked to your existing Meetora account.",
          )
          .catch(() => undefined);
      } else {
        // 3. Genuinely new Google user -> register with verified Google email and null passwordHash
        user = await this.prisma.user.create({
          data: {
            email: normalizedEmail,
            firstName: googleUser.firstName || "Google",
            lastName: googleUser.lastName || "User",
            profileImage: googleUser.profileImage,
            passwordHash: null,
            googleId: googleUser.providerId,
            googleEmail: normalizedEmail,
            googleLinkedAt: new Date(),
            emailVerified: true,
            accountStatus: AccountStatus.ACTIVE,
          },
        });
      }
    }

    const { refreshToken, sessionId } = await this.generateRefreshToken(
      user.id,
      deviceInfo,
      ipAddress,
    );
    const accessToken = this.generateJwtToken(user.id, user.email, sessionId);

    return {
      accessToken,
      refreshToken,
      sessionId,
      user: this.sanitizeUser(user),
    };
  }

  /**
   * Step 1 of explicit Google linking (D8): requires authenticated session AND
   * password reauthentication. Returns a short-lived signed intent token.
   */
  async prepareGoogleLink(userId: string, currentPassword: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || !this.isAllowedStatus(user.accountStatus)) {
      throw new UnauthorizedException("Invalid user session");
    }

    if (user.googleId) {
      throw new ConflictException("Google account is already linked");
    }

    if (!user.passwordHash) {
      throw new BadRequestException(
        "Password reauthentication is not available for this account",
      );
    }

    const isPasswordValid = await this.comparePassword(
      currentPassword,
      user.passwordHash,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedException("Current password is incorrect");
    }

    const intentToken = this.jwtService.sign(
      { sub: user.id, purpose: "google_link" },
      { expiresIn: "5m" },
    );

    return { intentToken };
  }

  /**
   * Step 2 of explicit Google linking (D8): validates signed intent token,
   * enforces unique googleId, and NEVER modifies passwordHash or primary email.
   */
  async completeGoogleLink(
    intentToken: string,
    googleUser: GoogleProfilePayload,
  ) {
    if (!googleUser?.emailVerified) {
      throw new UnauthorizedException("google_email_unverified");
    }
    if (!googleUser?.providerId) {
      throw new UnauthorizedException("google_missing_provider_id");
    }

    let payload: any;
    try {
      payload = this.jwtService.verify(intentToken);
    } catch {
      throw new UnauthorizedException("oauth_link_expired");
    }

    if (payload?.purpose !== "google_link" || typeof payload?.sub !== "string") {
      throw new UnauthorizedException("oauth_link_invalid");
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });
    if (!user || !this.isAllowedStatus(user.accountStatus)) {
      throw new UnauthorizedException("account_inactive");
    }

    if (user.googleId && user.googleId !== googleUser.providerId) {
      throw new ConflictException("google_already_linked");
    }

    const existingGoogleOwner = await this.prisma.user.findUnique({
      where: { googleId: googleUser.providerId },
    });
    if (existingGoogleOwner && existingGoogleOwner.id !== user.id) {
      throw new ConflictException("google_already_linked");
    }

    const normalizedGoogleEmail = googleUser.email.toLowerCase().trim();
    const emailsMatch =
      normalizedGoogleEmail === user.email.toLowerCase().trim();
    const shouldVerifyEmail =
      !user.emailVerified && googleUser.emailVerified === true && emailsMatch;
    const nextStatus =
      shouldVerifyEmail && user.accountStatus === AccountStatus.UNVERIFIED
        ? AccountStatus.ACTIVE
        : user.accountStatus;

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        googleId: googleUser.providerId,
        googleEmail: normalizedGoogleEmail,
        googleLinkedAt: new Date(),
        ...(shouldVerifyEmail
          ? {
              emailVerified: true,
              accountStatus: nextStatus,
              emailVerificationToken: null,
              emailVerificationExpiresAt: null,
            }
          : {}),
      },
    });

    await this.notificationsService
      ?.createSecurityAlert(
        user.id,
        "Google Account Connected",
        "A Google account was linked to your Meetora sign-in settings.",
      )
      .catch(() => undefined);

    return this.sanitizeUser(updated);
  }

  /**
   * Unlinks Google from an authenticated account after password reauthentication.
   * Refuses unlink if the account has no password set (prevents permanent lockout).
   */
  async unlinkGoogleAccount(userId: string, currentPassword: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException("User not found");
    }

    if (!user.googleId) {
      throw new BadRequestException("No Google account is linked");
    }

    if (!user.passwordHash) {
      throw new BadRequestException(
        "Cannot unlink Google until a password is set for this account",
      );
    }

    const isPasswordValid = await this.comparePassword(
      currentPassword,
      user.passwordHash,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedException("Current password is incorrect");
    }

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        googleId: null,
        googleEmail: null,
        googleLinkedAt: null,
      },
    });

    await this.notificationsService
      ?.createSecurityAlert(
        user.id,
        "Google Account Disconnected",
        "Your linked Google account was removed from your Meetora account.",
      )
      .catch(() => undefined);

    return {
      message: "Google account unlinked successfully",
      user: this.sanitizeUser(updated),
    };
  }

  // ==================== REGISTRATION & EMAIL VERIFICATION (D5) ====================

  async register(registerDto: RegisterDto) {
    const { email, password, firstName, lastName } = registerDto;
    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      throw new ConflictException("Email already registered");
    }

    const passwordHash = await this.hashPassword(password);
    const rawVerificationToken = generateOpaqueToken(32);
    const emailVerificationTokenHash = hashToken(rawVerificationToken);
    const emailVerificationExpiresAt = new Date(
      Date.now() + EMAIL_VERIFY_TTL_MS,
    );

    const user = await this.prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        emailVerified: false,
        accountStatus: AccountStatus.UNVERIFIED,
        emailVerificationToken: emailVerificationTokenHash,
        emailVerificationExpiresAt,
      },
    });

    const emailConfigured =
      typeof this.emailService.isConfigured === "function"
        ? this.emailService.isConfigured()
        : true;
    let emailSent = false;

    if (emailConfigured) {
      try {
        await this.emailService.sendVerificationEmail(
          user.email,
          rawVerificationToken,
        );
        emailSent = true;
      } catch (error) {
        this.logger.warn(
          `Verification email delivery failed during registration (userId=${user.id}): ${
            error instanceof Error ? error.name : "UnknownError"
          }`,
        );
      }
    }

    return {
      message: emailSent
        ? "Registration successful. Please check your email to verify your account."
        : emailConfigured
          ? "Account created, but we could not send the verification email right now. Please sign in and use 'Resend verification' to try again."
          : "Account created. Email verification delivery is currently unavailable on this server.",
      emailSent,
      emailProviderConfigured: emailConfigured,
      user: this.sanitizeUser(user),
    };
  }

  async verifyEmail(rawToken: string) {
    const tokenHash = hashToken(rawToken);
    const user = await this.prisma.user.findFirst({
      where: {
        emailVerificationToken: tokenHash,
        emailVerificationExpiresAt: {
          gte: new Date(),
        },
      },
    });

    if (!user) {
      throw new BadRequestException("Invalid or expired verification token");
    }

    // Only transition UNVERIFIED -> ACTIVE; never override SUSPENDED or DISABLED
    const nextStatus =
      user.accountStatus === AccountStatus.UNVERIFIED
        ? AccountStatus.ACTIVE
        : user.accountStatus;

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        accountStatus: nextStatus,
        emailVerificationToken: null,
        emailVerificationExpiresAt: null,
      },
    });

    return {
      message: "Email verified successfully",
    };
  }

  private hashEmailOtp(userId: string, code: string): string {
    return hashToken(`meetora:email-otp:v1:${userId}:${code}`);
  }

  private parseStoredEmailOtp(
    value: string | null | undefined,
  ): { attempts: number; hash: string } | null {
    if (!value || typeof value !== "string") return null;
    const match = EMAIL_OTP_RECORD_RE.exec(value);
    if (!match) return null;
    const attempts = Number(match[1]);
    if (!Number.isInteger(attempts) || attempts < 0) return null;
    return { attempts, hash: match[2] };
  }

  async sendEmailVerificationCode(userId: string) {
    if (
      typeof this.emailService.isConfigured === "function" &&
      !this.emailService.isConfigured()
    ) {
      throw new ServiceUnavailableException(
        "Email delivery is not configured on this server. Configure SMTP (EMAIL_PROVIDER=smtp) to send verification codes.",
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || !this.isAllowedStatus(user.accountStatus)) {
      throw new UnauthorizedException("Invalid user session");
    }

    if (user.emailVerified) {
      return {
        message: "Email is already verified.",
        alreadyVerified: true,
      };
    }

    const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
    const otpRecord = `otp:0:${this.hashEmailOtp(user.id, code)}`;
    const expiresAt = new Date(Date.now() + EMAIL_OTP_TTL_MS);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerificationToken: otpRecord,
        emailVerificationExpiresAt: expiresAt,
      },
    });

    try {
      await this.emailService.sendVerificationCodeEmail(user.email, code);
    } catch (error) {
      await this.prisma.user
        .update({
          where: { id: user.id },
          data: {
            emailVerificationToken: null,
            emailVerificationExpiresAt: null,
          },
        })
        .catch(() => undefined);

      this.logger.warn(
        `Verification code email delivery failed (userId=${user.id}): ${
          error instanceof Error ? error.name : "UnknownError"
        }`,
      );
      throw new ServiceUnavailableException(
        "Could not send verification code right now. Please try again.",
      );
    }

    return {
      message: "Verification code sent to your email.",
      expiresInMinutes: Math.round(EMAIL_OTP_TTL_MS / 60000),
      alreadyVerified: false,
    };
  }

  async verifyEmailCode(userId: string, rawCode: string) {
    const code = typeof rawCode === "string" ? rawCode.trim() : "";
    if (!/^\d{6}$/.test(code)) {
      throw new BadRequestException("Verification code must be 6 digits");
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || !this.isAllowedStatus(user.accountStatus)) {
      throw new UnauthorizedException("Invalid user session");
    }

    if (user.emailVerified) {
      return {
        message: "Email is already verified.",
        user: this.sanitizeUser(user),
      };
    }

    const parsed = this.parseStoredEmailOtp(user.emailVerificationToken);
    if (
      !parsed ||
      !user.emailVerificationExpiresAt ||
      user.emailVerificationExpiresAt < new Date()
    ) {
      throw new BadRequestException(
        "No active verification code found or the code has expired. Please request a new code.",
      );
    }

    const candidateHash = this.hashEmailOtp(user.id, code);
    if (!safeEqual(candidateHash, parsed.hash)) {
      const nextAttempts = parsed.attempts + 1;
      if (nextAttempts >= EMAIL_OTP_MAX_ATTEMPTS) {
        await this.prisma.user.update({
          where: { id: user.id },
          data: {
            emailVerificationToken: null,
            emailVerificationExpiresAt: null,
          },
        });
        throw new BadRequestException(
          "Too many incorrect attempts. Please request a new verification code.",
        );
      }

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          emailVerificationToken: `otp:${nextAttempts}:${parsed.hash}`,
        },
      });
      const remaining = EMAIL_OTP_MAX_ATTEMPTS - nextAttempts;
      throw new BadRequestException(
        `Invalid verification code. ${remaining} attempt(s) remaining.`,
      );
    }

    const nextStatus =
      user.accountStatus === AccountStatus.UNVERIFIED
        ? AccountStatus.ACTIVE
        : user.accountStatus;

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        accountStatus: nextStatus,
        emailVerificationToken: null,
        emailVerificationExpiresAt: null,
      },
    });

    return {
      message: "Email verified successfully",
      user: this.sanitizeUser(updated),
    };
  }

  async resendVerificationEmail(email: string) {
    if (
      typeof this.emailService.isConfigured === "function" &&
      !this.emailService.isConfigured()
    ) {
      throw new ServiceUnavailableException(
        "Email delivery is not configured on this server. Verification emails are currently unavailable.",
      );
    }

    const normalizedEmail = email.toLowerCase().trim();
    const genericMessage =
      "If an unverified account exists for that email, a verification link has been sent.";

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (
      !user ||
      user.emailVerified ||
      !this.isAllowedStatus(user.accountStatus)
    ) {
      return { message: genericMessage };
    }

    const rawVerificationToken = generateOpaqueToken(32);
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerificationToken: hashToken(rawVerificationToken),
        emailVerificationExpiresAt: new Date(Date.now() + EMAIL_VERIFY_TTL_MS),
      },
    });

    await this.emailService.sendVerificationEmail(
      user.email,
      rawVerificationToken,
    );

    return { message: genericMessage };
  }

  // ==================== LOGIN & LOCKOUT ====================

  async login(
    loginDto: LoginDto,
    deviceInfo?: string,
    ipAddress?: string,
  ) {
    const { email, password } = loginDto;
    const normalizedEmail = email.toLowerCase().trim();

    await this.checkAccountLockout(normalizedEmail, ipAddress);

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      // Constant-time dummy compare to mitigate timing-based user enumeration
      await this.comparePassword(password, DUMMY_BCRYPT_HASH);
      await this.recordLoginAttempt(
        normalizedEmail,
        null,
        ipAddress,
        deviceInfo,
        false,
        "invalid_credentials",
      );
      await this.applyLockoutIfThresholdReached(normalizedEmail, null);
      throw new UnauthorizedException("Invalid credentials");
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await this.recordLoginAttempt(
        normalizedEmail,
        user.id,
        ipAddress,
        deviceInfo,
        false,
        "account_locked",
      );
      throw new HttpException(
        "Too many failed login attempts. Account temporarily locked. Please try again later or reset your password.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Google-only accounts cannot log in with a password until one is set
    if (!user.passwordHash) {
      await this.comparePassword(password, DUMMY_BCRYPT_HASH);
      await this.recordLoginAttempt(
        normalizedEmail,
        user.id,
        ipAddress,
        deviceInfo,
        false,
        "invalid_credentials",
      );
      throw new UnauthorizedException("Invalid credentials");
    }

    const isPasswordValid = await this.comparePassword(
      password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      await this.recordLoginAttempt(
        normalizedEmail,
        user.id,
        ipAddress,
        deviceInfo,
        false,
        "invalid_credentials",
      );
      await this.applyLockoutIfThresholdReached(normalizedEmail, user.id);
      throw new UnauthorizedException("Invalid credentials");
    }

    // Check status AFTER verifying password so status isn't leaked to attackers
    if (!this.isAllowedStatus(user.accountStatus)) {
      await this.recordLoginAttempt(
        normalizedEmail,
        user.id,
        ipAddress,
        deviceInfo,
        false,
        "account_suspended",
      );
      throw new UnauthorizedException("Account is not active");
    }

    await this.recordLoginAttempt(
      normalizedEmail,
      user.id,
      ipAddress,
      deviceInfo,
      true,
      null,
    );

    await this.clearFailedLoginAttempts(user.id);

    const { refreshToken, sessionId } = await this.generateRefreshToken(
      user.id,
      deviceInfo,
      ipAddress,
    );
    const accessToken = this.generateJwtToken(user.id, user.email, sessionId);

    return {
      accessToken,
      refreshToken,
      sessionId,
      user: this.sanitizeUser(user),
    };
  }

  // ==================== PASSWORD RESET & CHANGE ====================

  async forgotPassword(forgotPasswordDto: ForgotPasswordDto) {
    if (
      typeof this.emailService.isConfigured === "function" &&
      !this.emailService.isConfigured()
    ) {
      throw new ServiceUnavailableException(
        "Email delivery is not configured on this server. Password reset emails are currently unavailable.",
      );
    }

    const normalizedEmail = forgotPasswordDto.email.toLowerCase().trim();
    const genericMessage =
      "If an account exists, password reset instructions have been sent.";

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user || !this.isAllowedStatus(user.accountStatus)) {
      return { message: genericMessage };
    }

    const rawResetToken = generateOpaqueToken(32);
    const passwordResetExpiresAt = new Date(
      Date.now() + PASSWORD_RESET_TTL_MS,
    );

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetToken: hashToken(rawResetToken),
        passwordResetExpiresAt,
      },
    });

    await this.emailService.sendPasswordResetEmail(user.email, rawResetToken);

    return { message: genericMessage };
  }

  async resetPassword(resetPasswordDto: ResetPasswordDto) {
    const { token, newPassword } = resetPasswordDto;
    const tokenHash = hashToken(token);

    const user = await this.prisma.user.findFirst({
      where: {
        passwordResetToken: tokenHash,
        passwordResetExpiresAt: {
          gte: new Date(),
        },
      },
    });

    if (!user) {
      throw new BadRequestException("Invalid or expired reset token");
    }

    const passwordHash = await this.hashPassword(newPassword);
    const now = new Date();

    // Atomic: update password, clear reset token, unlock account, revoke ALL active sessions
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          passwordResetToken: null,
          passwordResetExpiresAt: null,
          passwordChangedAt: now,
          lockedUntil: null,
        },
      }),
      this.prisma.refreshToken.updateMany({
        where: {
          userId: user.id,
          isRevoked: false,
        },
        data: {
          isRevoked: true,
          revokedAt: now,
          revokedBy: "system",
          revokeReason: "password_reset",
        },
      }),
    ]);

    await this.notificationsService
      ?.createSecurityAlert(
        user.id,
        "Password Reset Completed",
        "Your password was reset and all previous active sessions were revoked.",
      )
      .catch(() => undefined);

    return {
      message: "Password reset successfully",
    };
  }

  async changePassword(userId: string, changePasswordDto: ChangePasswordDto) {
    const { currentPassword, newPassword } = changePasswordDto;

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException("User not found");
    }

    if (!user.passwordHash) {
      throw new BadRequestException(
        "No password is set for this account yet. Use password reset to set a password.",
      );
    }

    const isPasswordValid = await this.comparePassword(
      currentPassword,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException("Current password is incorrect");
    }

    const passwordHash = await this.hashPassword(newPassword);

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        passwordChangedAt: new Date(),
      },
    });

    await this.notificationsService
      ?.createSecurityAlert(
        userId,
        "Password Changed",
        "Your account password was updated. If this wasn't you, reset your password immediately.",
      )
      .catch(() => undefined);

    return {
      message: "Password changed successfully",
    };
  }

  async validateUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || !this.isAllowedStatus(user.accountStatus)) {
      return null;
    }

    return this.sanitizeUser(user);
  }

  // ==================== REFRESH TOKENS (O(1) SHA-256 + ATOMIC ROTATION) ====================

  async generateRefreshToken(
    userId: string,
    deviceInfo?: string,
    ipAddress?: string,
  ): Promise<{ refreshToken: string; sessionId: string }> {
    const refreshToken = generateOpaqueToken(64);
    const tokenHash = hashToken(refreshToken);
    const family = generateOpaqueToken(16);
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

    const created = await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        family,
        deviceInfo,
        ipAddress,
        expiresAt,
      },
    });

    return { refreshToken, sessionId: created.id };
  }

  /**
   * Atomic refresh-token rotation with O(1) indexed SHA-256 lookup and real
   * reuse detection across revoked tokens in the same family.
   */
  async rotateRefreshToken(
    oldRawToken: string,
    deviceInfo?: string,
    ipAddress?: string,
  ): Promise<{
    accessToken: string;
    refreshToken: string;
    sessionId: string;
    user: any;
  }> {
    if (!oldRawToken || typeof oldRawToken !== "string") {
      throw new UnauthorizedException("Refresh token not found");
    }

    const oldTokenHash = hashToken(oldRawToken);

    // Intentionally do NOT filter isRevoked: false so we catch reuse of rotated tokens!
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: oldTokenHash },
      include: { user: true },
    });

    if (!storedToken) {
      throw new UnauthorizedException("Invalid or expired refresh token");
    }

    // TOKEN REUSE DETECTION: presenting any already-revoked token compromises its family
    if (storedToken.isRevoked) {
      await this.revokeTokenFamily(storedToken.family, "token_reuse");
      throw new UnauthorizedException(
        "Token reuse detected. All sessions in this lineage have been revoked for security.",
      );
    }

    if (storedToken.expiresAt <= new Date()) {
      throw new UnauthorizedException("Invalid or expired refresh token");
    }

    if (!storedToken.user || !this.isAllowedStatus(storedToken.user.accountStatus)) {
      await this.revokeTokenFamily(storedToken.family, "account_inactive");
      throw new UnauthorizedException("Account is not active");
    }

    const newRefreshToken = generateOpaqueToken(64);
    const newTokenHash = hashToken(newRefreshToken);
    const now = new Date();
    const newExpiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);

    let rotated: { id: string } | null = null;
    try {
      rotated = await this.prisma.$transaction(async (tx) => {
        // Conditional atomic update guards against concurrent double-refresh race
        const revoked = await tx.refreshToken.updateMany({
          where: {
            id: storedToken.id,
            isRevoked: false,
          },
          data: {
            isRevoked: true,
            revokedAt: now,
            revokedBy: "system",
            revokeReason: "rotated",
            lastUsedAt: now,
          },
        });

        if (revoked.count !== 1) {
          return null;
        }

        return tx.refreshToken.create({
          data: {
            userId: storedToken.userId,
            tokenHash: newTokenHash,
            family: storedToken.family,
            deviceInfo,
            ipAddress,
            expiresAt: newExpiresAt,
            lastUsedAt: now,
          },
          select: { id: true },
        });
      });
    } catch (err) {
      throw err;
    }

    if (!rotated) {
      // Concurrent reuse detected
      await this.revokeTokenFamily(storedToken.family, "token_reuse");
      throw new UnauthorizedException(
        "Token reuse detected. All sessions in this lineage have been revoked for security.",
      );
    }

    const accessToken = this.generateJwtToken(
      storedToken.user.id,
      storedToken.user.email,
      rotated.id,
    );

    return {
      accessToken,
      refreshToken: newRefreshToken,
      sessionId: rotated.id,
      user: this.sanitizeUser(storedToken.user),
    };
  }

  /**
   * O(1) revocation by raw refresh token hash.
   */
  async revokeRefreshToken(
    rawToken: string,
    revokedBy: string = "user",
    reason: string = "logout",
  ): Promise<boolean> {
    if (!rawToken || typeof rawToken !== "string") {
      return false;
    }

    const result = await this.prisma.refreshToken.updateMany({
      where: {
        tokenHash: hashToken(rawToken),
        isRevoked: false,
      },
      data: {
        isRevoked: true,
        revokedAt: new Date(),
        revokedBy,
        revokeReason: reason,
      },
    });

    return result.count > 0;
  }

  /**
   * Revoke current session using JWT `sid` claim — solves the cookie-path bug
   * where POST /api/auth/logout never receives the path-scoped refresh_token cookie.
   */
  async revokeSessionById(
    sessionId: string,
    userId: string,
    reason: string = "logout",
  ): Promise<boolean> {
    if (!sessionId || !userId) {
      return false;
    }

    const result = await this.prisma.refreshToken.updateMany({
      where: {
        id: sessionId,
        userId,
        isRevoked: false,
      },
      data: {
        isRevoked: true,
        revokedAt: new Date(),
        revokedBy: "user",
        revokeReason: reason,
      },
    });

    return result.count > 0;
  }

  async revokeAllUserTokens(
    userId: string,
    revokedBy: string = "user",
    reason: string = "logout_all",
  ): Promise<number> {
    const result = await this.prisma.refreshToken.updateMany({
      where: {
        userId,
        isRevoked: false,
      },
      data: {
        isRevoked: true,
        revokedAt: new Date(),
        revokedBy,
        revokeReason: reason,
      },
    });

    return result.count;
  }

  private async revokeTokenFamily(
    family: string,
    reason: string = "token_reuse",
  ): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: {
        family,
        isRevoked: false,
      },
      data: {
        isRevoked: true,
        revokedAt: new Date(),
        revokedBy: "system",
        revokeReason: reason,
      },
    });
  }

  async getUserSessions(userId: string, currentSessionId?: string) {
    const sessions = await this.prisma.refreshToken.findMany({
      where: {
        userId,
        isRevoked: false,
        expiresAt: {
          gt: new Date(),
        },
      },
      select: {
        id: true,
        deviceInfo: true,
        ipAddress: true,
        lastUsedAt: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: {
        lastUsedAt: "desc",
      },
    });

    return sessions.map((session) => ({
      ...session,
      isCurrent: Boolean(currentSessionId && session.id === currentSessionId),
    }));
  }

  async revokeSession(sessionId: string, userId: string): Promise<void> {
    const session = await this.prisma.refreshToken.findFirst({
      where: {
        id: sessionId,
        userId,
      },
    });

    if (!session) {
      throw new NotFoundException("Session not found");
    }

    await this.prisma.refreshToken.update({
      where: { id: sessionId },
      data: {
        isRevoked: true,
        revokedAt: new Date(),
        revokedBy: "user",
        revokeReason: "manual_revocation",
      },
    });
  }

  async cleanupExpiredTokens(): Promise<number> {
    const thirtyDaysAgo = new Date(Date.now() - REFRESH_TOKEN_TTL_MS);

    const result = await this.prisma.refreshToken.deleteMany({
      where: {
        OR: [
          { expiresAt: { lt: new Date() } },
          { isRevoked: true, revokedAt: { lt: thirtyDaysAgo } },
        ],
      },
    });

    return result.count;
  }

  // ==================== ACCOUNT LOCKOUT (NON-BLOCKING) ====================

  private async checkAccountLockout(
    email: string,
    ipAddress?: string,
  ): Promise<void> {
    const now = new Date();
    const lookbackWindow = new Date(now.getTime() - LOCKOUT_WINDOW_MS);

    // Reset failure count after the latest successful login within the lookback window
    const lastSuccess = await this.prisma.loginAttempt.findFirst({
      where: {
        email,
        success: true,
        createdAt: { gte: lookbackWindow },
      },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });

    const failureSince = lastSuccess?.createdAt ?? lookbackWindow;

    const emailAttempts = await this.prisma.loginAttempt.count({
      where: {
        email,
        success: false,
        createdAt: { gt: failureSince },
      },
    });

    if (emailAttempts >= EMAIL_LOCKOUT_THRESHOLD) {
      throw new HttpException(
        "Too many failed login attempts. Account temporarily locked. Please try again in 15 minutes or reset your password.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (ipAddress) {
      const ipAttempts = await this.prisma.loginAttempt.count({
        where: {
          ipAddress,
          success: false,
          createdAt: { gte: lookbackWindow },
        },
      });

      if (ipAttempts >= IP_LOCKOUT_THRESHOLD) {
        throw new HttpException(
          "Too many failed attempts from this IP address. Please try again later.",
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
  }

  private async applyLockoutIfThresholdReached(
    email: string,
    userId: string | null,
  ): Promise<void> {
    if (!userId) return;

    const lookbackWindow = new Date(Date.now() - LOCKOUT_WINDOW_MS);
    const lastSuccess = await this.prisma.loginAttempt.findFirst({
      where: {
        email,
        success: true,
        createdAt: { gte: lookbackWindow },
      },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });

    const failureSince = lastSuccess?.createdAt ?? lookbackWindow;
    const count = await this.prisma.loginAttempt.count({
      where: {
        email,
        success: false,
        createdAt: { gt: failureSince },
      },
    });

    if (count >= EMAIL_LOCKOUT_THRESHOLD) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { lockedUntil: new Date(Date.now() + LOCKOUT_DURATION_MS) },
      });
    }
  }

  private async recordLoginAttempt(
    email: string,
    userId: string | null,
    ipAddress: string | undefined,
    userAgent: string | undefined,
    success: boolean,
    failureReason: string | null,
  ): Promise<void> {
    await this.prisma.loginAttempt.create({
      data: {
        email,
        userId,
        ipAddress: ipAddress || "unknown",
        userAgent: userAgent || "unknown",
        success,
        failureReason,
      },
    });
  }

  private async clearFailedLoginAttempts(userId: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { lockedUntil: null },
    });
  }

  async cleanupOldLoginAttempts(): Promise<number> {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const result = await this.prisma.loginAttempt.deleteMany({
      where: { createdAt: { lt: thirtyDaysAgo } },
    });

    return result.count;
  }

  // ==================== HELPERS ====================

  private async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, BCRYPT_ROUNDS);
  }

  private async comparePassword(
    password: string,
    hash: string,
  ): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  private generateJwtToken(
    userId: string,
    email: string,
    sessionId?: string,
  ): string {
    const payload: Record<string, any> = { sub: userId, email };
    if (sessionId) {
      payload.sid = sessionId;
    }
    return this.jwtService.sign(payload);
  }

  private sanitizeUser(user: any) {
    if (!user) return null;
    const {
      passwordHash,
      passwordResetToken,
      passwordResetExpiresAt,
      emailVerificationToken,
      emailVerificationExpiresAt,
      googleId,
      lockedUntil,
      ...safeUser
    } = user;

    return {
      ...safeUser,
      hasPassword: Boolean(passwordHash),
      googleLinked: Boolean(googleId),
    };
  }
}
