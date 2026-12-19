import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  NotFoundException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";
import { EmailService } from "../email/email.service";
import { AccountStatus } from "@prisma/client";
import * as bcrypt from "bcrypt";
import * as crypto from "crypto";
import { RegisterDto } from "./dto/register.dto";
import { LoginDto } from "./dto/login.dto";
import { ForgotPasswordDto } from "./dto/forgot-password.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { ChangePasswordDto } from "./dto/change-password.dto";

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private emailService: EmailService,
    private configService: ConfigService,
  ) {}

  async googleLogin(googleUser: any, deviceInfo?: string, ipAddress?: string) {
    const { email, firstName, lastName, profileImage, providerId } = googleUser;

    // Check if user exists
    let user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      // Create new user from Google data
      user = await this.prisma.user.create({
        data: {
          email,
          firstName,
          lastName,
          profileImage,
          // For OAuth users, we don't have a password
          passwordHash: await this.hashPassword(
            crypto.randomBytes(32).toString("hex"),
          ),
          emailVerified: true, // Google accounts are already verified
          accountStatus: AccountStatus.ACTIVE,
        },
      });
    } else if (!user.emailVerified) {
      // If user exists but email not verified, verify it now
      await this.prisma.user.update({
        where: { id: user.id },
        data: { emailVerified: true },
      });
      user.emailVerified = true;
    }

    // Generate tokens
    const accessToken = this.generateJwtToken(user.id, user.email);
    const refreshToken = await this.generateRefreshToken(
      user.id,
      deviceInfo,
      ipAddress,
    );

    return {
      accessToken,
      refreshToken,
      user: this.sanitizeUser(user),
    };
  }

  async register(registerDto: RegisterDto) {
    const { email, password, firstName, lastName } = registerDto;

    // Normalize email
    const normalizedEmail = email.toLowerCase().trim();

    // Check if user already exists
    const existingUser = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      throw new ConflictException("Email already registered");
    }

    // Hash password
    const passwordHash = await this.hashPassword(password);

    // Generate email verification token
    const emailVerificationToken = this.generateSecureToken();
    const emailVerificationExpiresAt = new Date(
      Date.now() + 24 * 60 * 60 * 1000,
    ); // 24 hours

    // Create user
    const user = await this.prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        firstName,
        lastName,
        emailVerificationToken,
        emailVerificationExpiresAt,
      },
    });

    // Send verification email
    await this.emailService.sendVerificationEmail(
      user.email,
      emailVerificationToken,
    );

    return {
      message:
        "Registration successful. Please check your email to verify your account.",
      user: this.sanitizeUser(user),
    };
  }

  async login(
    loginDto: LoginDto,
    deviceInfo?: string,
    ipAddress?: string,
  ) {
    const { email, password } = loginDto;

    // Normalize email
    const normalizedEmail = email.toLowerCase().trim();

    // Check for account lockout BEFORE attempting authentication
    await this.checkAccountLockout(normalizedEmail, ipAddress);

    // Find user
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      // Record failed attempt (even if user doesn't exist - prevents enumeration)
      await this.recordLoginAttempt(
        normalizedEmail,
        null,
        ipAddress,
        deviceInfo,
        false,
        "invalid_credentials",
      );
      throw new UnauthorizedException("Invalid credentials");
    }

    // Check account status
    if (user.accountStatus !== AccountStatus.ACTIVE) {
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

    // Verify password
    const isPasswordValid = await this.comparePassword(
      password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      // Record failed attempt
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

    // Check email verification (optional - can allow login before verification)
    // if (!user.emailVerified) {
    //   throw new UnauthorizedException('Please verify your email before logging in');
    // }

    // Record successful login
    await this.recordLoginAttempt(
      normalizedEmail,
      user.id,
      ipAddress,
      deviceInfo,
      true,
      null,
    );

    // Clear failed attempts on successful login
    await this.clearFailedLoginAttempts(user.id);

    // Generate tokens
    const accessToken = this.generateJwtToken(user.id, user.email);
    const refreshToken = await this.generateRefreshToken(
      user.id,
      deviceInfo,
      ipAddress,
    );

    return {
      accessToken,
      refreshToken,
      user: this.sanitizeUser(user),
    };
  }

  async verifyEmail(token: string) {
    const user = await this.prisma.user.findFirst({
      where: {
        emailVerificationToken: token,
        emailVerificationExpiresAt: {
          gte: new Date(),
        },
      },
    });

    if (!user) {
      throw new BadRequestException("Invalid or expired verification token");
    }

    // Mark email as verified and clear token
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        emailVerificationToken: null,
        emailVerificationExpiresAt: null,
      },
    });

    return {
      message: "Email verified successfully",
    };
  }

  async forgotPassword(forgotPasswordDto: ForgotPasswordDto) {
    const { email } = forgotPasswordDto;
    const normalizedEmail = email.toLowerCase().trim();

    // Always return success to prevent user enumeration
    const genericMessage =
      "If an account exists, password reset instructions have been sent.";

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      // Return success even if user doesn't exist
      return { message: genericMessage };
    }

    // Generate password reset token
    const passwordResetToken = this.generateSecureToken();
    const passwordResetExpiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    // Store reset token
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetToken,
        passwordResetExpiresAt,
      },
    });

    // Send reset email
    await this.emailService.sendPasswordResetEmail(
      user.email,
      passwordResetToken,
    );

    return { message: genericMessage };
  }

  async resetPassword(resetPasswordDto: ResetPasswordDto) {
    const { token, newPassword } = resetPasswordDto;

    const user = await this.prisma.user.findFirst({
      where: {
        passwordResetToken: token,
        passwordResetExpiresAt: {
          gte: new Date(),
        },
      },
    });

    if (!user) {
      throw new BadRequestException("Invalid or expired reset token");
    }

    // Hash new password
    const passwordHash = await this.hashPassword(newPassword);

    // Update password and clear reset token
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        passwordResetToken: null,
        passwordResetExpiresAt: null,
      },
    });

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

    // Verify current password
    const isPasswordValid = await this.comparePassword(
      currentPassword,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException("Current password is incorrect");
    }

    // Hash new password
    const passwordHash = await this.hashPassword(newPassword);

    // Update password
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    return {
      message: "Password changed successfully",
    };
  }

  async validateUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || user.accountStatus !== AccountStatus.ACTIVE) {
      return null;
    }

    return this.sanitizeUser(user);
  }

  // Helper methods
  private async hashPassword(password: string): Promise<string> {
    const saltRounds = 12;
    return bcrypt.hash(password, saltRounds);
  }

  private async comparePassword(
    password: string,
    hash: string,
  ): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  private generateSecureToken(): string {
    return crypto.randomBytes(32).toString("hex");
  }

  private generateJwtToken(userId: string, email: string): string {
    const payload = { sub: userId, email };
    return this.jwtService.sign(payload);
  }

  private sanitizeUser(user: any) {
    const {
      passwordHash,
      passwordResetToken,
      emailVerificationToken,
      ...safeUser
    } = user;
    return safeUser;
  }

  // ==================== REFRESH TOKEN METHODS ====================

  /**
   * Generate a refresh token and store it in the database
   */
  async generateRefreshToken(
    userId: string,
    deviceInfo?: string,
    ipAddress?: string,
  ): Promise<string> {
    // Generate a cryptographically secure random token
    const refreshToken = crypto.randomBytes(64).toString("hex");

    // Hash the token before storing (never store plain tokens!)
    const tokenHash = await bcrypt.hash(refreshToken, 10);

    // Generate a family ID for token rotation tracking
    const family = crypto.randomBytes(16).toString("hex");

    // Calculate expiration (30 days from now)
    const expiresAt = new Date(
      Date.now() + 30 * 24 * 60 * 60 * 1000,
    );

    // Store hashed token in database
    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        family,
        deviceInfo,
        ipAddress,
        expiresAt,
      },
    });

    // Return the plain token (only time we see it!)
    return refreshToken;
  }

  /**
   * Validate a refresh token and return the user
   */
  async validateRefreshToken(token: string): Promise<any> {
    // Get all non-revoked, non-expired tokens from database
    const storedTokens = await this.prisma.refreshToken.findMany({
      where: {
        isRevoked: false,
        expiresAt: {
          gt: new Date(),
        },
      },
      include: {
        user: true,
      },
    });

    // Find matching token by comparing hashes
    let matchedToken = null;
    for (const storedToken of storedTokens) {
      const isMatch = await bcrypt.compare(token, storedToken.tokenHash);
      if (isMatch) {
        matchedToken = storedToken;
        break;
      }
    }

    if (!matchedToken) {
      throw new UnauthorizedException("Invalid or expired refresh token");
    }

    // Check if this token family was already used (token reuse detection!)
    const familyTokens = await this.prisma.refreshToken.findMany({
      where: {
        family: matchedToken.family,
        id: { not: matchedToken.id },
      },
    });

    // If we find another token in the same family that was used after this one,
    // it means this token was reused (security breach!)
    const reusedToken = familyTokens.find(
      (t) => t.lastUsedAt > matchedToken.lastUsedAt,
    );

    if (reusedToken) {
      // TOKEN REUSE DETECTED! Revoke all tokens in this family
      await this.revokeTokenFamily(
        matchedToken.family,
        "token_reuse",
      );
      throw new UnauthorizedException(
        "Token reuse detected. All sessions have been revoked for security.",
      );
    }

    // Update last used timestamp
    await this.prisma.refreshToken.update({
      where: { id: matchedToken.id },
      data: { lastUsedAt: new Date() },
    });

    return matchedToken.user;
  }

  /**
   * Rotate refresh token (generate new one, revoke old one)
   */
  async rotateRefreshToken(
    oldToken: string,
    deviceInfo?: string,
    ipAddress?: string,
  ): Promise<{ accessToken: string; refreshToken: string; user: any }> {
    // Validate old token
    const user = await this.validateRefreshToken(oldToken);

    // Get the old token record to preserve the family
    const storedTokens = await this.prisma.refreshToken.findMany({
      where: {
        userId: user.id,
        isRevoked: false,
      },
    });

    let oldTokenRecord = null;
    for (const storedToken of storedTokens) {
      const isMatch = await bcrypt.compare(oldToken, storedToken.tokenHash);
      if (isMatch) {
        oldTokenRecord = storedToken;
        break;
      }
    }

    if (!oldTokenRecord) {
      throw new UnauthorizedException("Token not found");
    }

    // Revoke the old token
    await this.prisma.refreshToken.update({
      where: { id: oldTokenRecord.id },
      data: {
        isRevoked: true,
        revokedAt: new Date(),
        revokedBy: "system",
        revokeReason: "rotated",
      },
    });

    // Generate new refresh token in the same family
    const newRefreshToken = crypto.randomBytes(64).toString("hex");
    const tokenHash = await bcrypt.hash(newRefreshToken, 10);

    const expiresAt = new Date(
      Date.now() + 30 * 24 * 60 * 60 * 1000,
    );

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        family: oldTokenRecord.family, // Same family for rotation tracking
        deviceInfo,
        ipAddress,
        expiresAt,
      },
    });

    // Generate new access token
    const accessToken = this.generateJwtToken(user.id, user.email);

    return {
      accessToken,
      refreshToken: newRefreshToken,
      user: this.sanitizeUser(user),
    };
  }

  /**
   * Revoke a specific refresh token
   */
  async revokeRefreshToken(
    token: string,
    revokedBy: string = "user",
    reason: string = "logout",
  ): Promise<void> {
    const storedTokens = await this.prisma.refreshToken.findMany({
      where: { isRevoked: false },
    });

    for (const storedToken of storedTokens) {
      const isMatch = await bcrypt.compare(token, storedToken.tokenHash);
      if (isMatch) {
        await this.prisma.refreshToken.update({
          where: { id: storedToken.id },
          data: {
            isRevoked: true,
            revokedAt: new Date(),
            revokedBy,
            revokeReason: reason,
          },
        });
        return;
      }
    }
  }

  /**
   * Revoke all refresh tokens for a user
   */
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

  /**
   * Revoke all tokens in a family (used when token reuse is detected)
   */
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

  /**
   * Get all active sessions for a user
   */
  async getUserSessions(userId: string): Promise<any[]> {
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

    return sessions;
  }

  /**
   * Revoke a specific session by ID
   */
  async revokeSession(
    sessionId: string,
    userId: string,
  ): Promise<void> {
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

  /**
   * Clean up expired and revoked tokens (maintenance task)
   */
  async cleanupExpiredTokens(): Promise<number> {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const result = await this.prisma.refreshToken.deleteMany({
      where: {
        OR: [
          {
            expiresAt: {
              lt: new Date(),
            },
          },
          {
            isRevoked: true,
            revokedAt: {
              lt: thirtyDaysAgo,
            },
          },
        ],
      },
    });

    return result.count;
  }


  // ==================== ACCOUNT LOCKOUT METHODS ====================

  /**
   * Check if account or IP is locked out
   */
  private async checkAccountLockout(
    email: string,
    ipAddress?: string,
  ): Promise<void> {
    const now = new Date();
    const lookbackWindow = new Date(now.getTime() - 15 * 60 * 1000); // Last 15 minutes

    // Count failed attempts by email in the last 15 minutes
    const emailAttempts = await this.prisma.loginAttempt.count({
      where: {
        email,
        success: false,
        createdAt: {
          gte: lookbackWindow,
        },
      },
    });

    // Progressive lockout based on failed attempts
    if (emailAttempts >= 10) {
      throw new UnauthorizedException(
        "Too many failed login attempts. Account temporarily locked. Please try again in 15 minutes or reset your password.",
      );
    } else if (emailAttempts >= 5) {
      // Soft lockout with delay
      const delay = Math.min(2000 * (emailAttempts - 4), 30000); // 2s to 30s
      await new Promise((resolve) => setTimeout(resolve, delay));
    }

    // Check IP-based rate limiting (prevents distributed attacks)
    if (ipAddress) {
      const ipAttempts = await this.prisma.loginAttempt.count({
        where: {
          ipAddress,
          success: false,
          createdAt: {
            gte: lookbackWindow,
          },
        },
      });

      if (ipAttempts >= 20) {
        throw new UnauthorizedException(
          "Too many failed attempts from this IP address. Please try again later.",
        );
      }
    }
  }

  /**
   * Record a login attempt (success or failure)
   */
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

  /**
   * Clear failed login attempts after successful login
   */
  private async clearFailedLoginAttempts(userId: string): Promise<void> {
    // We don't actually delete them (keep for audit), just mark them as cleared
    // by the successful login. The checkAccountLockout only looks at recent failures.
    // Optionally, you could delete old failed attempts here for cleanup.
  }

  /**
   * Clean up old login attempts (maintenance task - run periodically)
   */
  async cleanupOldLoginAttempts(): Promise<number> {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const result = await this.prisma.loginAttempt.deleteMany({
      where: {
        createdAt: {
          lt: thirtyDaysAgo,
        },
      },
    });

    return result.count;
  }
}
