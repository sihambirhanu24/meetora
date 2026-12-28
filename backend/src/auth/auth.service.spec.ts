import { Test, TestingModule } from "@nestjs/testing";
import {
  ConflictException,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  ServiceUnavailableException,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import { AccountStatus } from "@prisma/client";
import * as bcrypt from "bcrypt";
import { AuthService } from "./auth.service";
import { AuthController } from "./auth.controller";
import { GoogleStrategy } from "./strategies/google.strategy";
import { GoogleAuthGuard } from "./guards/google-auth.guard";
import {
  deriveOAuthStateKey,
  issueOAuthState,
  consumeOAuthState,
  MAX_OAUTH_STATE_ENTRIES,
} from "./utils/oauth-state.util";
import { PrismaService } from "../prisma/prisma.service";
import { EmailService } from "../email/email.service";
import { VerifiedEmailGuard } from "./guards/verified-email.guard";
import { hashToken, safeEqual } from "./utils/token.util";
import {
  OAUTH_STATE_COOKIE,
  OAUTH_LINK_INTENT_COOKIE,
  accessTokenCookieOptions,
  refreshTokenCookieOptions,
  oauthStateCookieOptions,
  oauthLinkIntentCookieOptions,
} from "./utils/cookie.util";
import { validatePasswordStrength } from "./validators/password.validator";

jest.mock("bcrypt");

describe("AuthService & Auth Security", () => {
  let service: AuthService;

  const mockTx = {
    refreshToken: {
      updateMany: jest.fn(),
      create: jest.fn(),
    },
    user: {
      update: jest.fn(),
    },
  };

  const mockPrismaService = {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    refreshToken: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    loginAttempt: {
      findFirst: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      deleteMany: jest.fn(),
    },
    $transaction: jest.fn((arg: any) => {
      if (typeof arg === "function") {
        return arg(mockTx);
      }
      return Promise.all(arg);
    }),
  };

  const mockEmailService = {
    isConfigured: jest.fn(() => true),
    sendVerificationEmail: jest.fn(),
    sendVerificationCodeEmail: jest.fn(),
    sendPasswordResetEmail: jest.fn(),
  };

  const mockJwtService = {
    sign: jest.fn(),
    verify: jest.fn(),
  };

  const mockConfigService = {
    get: jest.fn((key: string, defaultValue?: any) => {
      const map: Record<string, string> = {
        JWT_SECRET: "a-very-strong-test-secret-with-at-least-32-chars",
        JWT_EXPIRATION: "15m",
        NODE_ENV: "test",
        FRONTEND_URL: "http://localhost:3002",
      };
      return map[key] ?? defaultValue;
    }),
    getOrThrow: jest.fn((key: string) => {
      const map: Record<string, string> = {
        JWT_SECRET: "a-very-strong-test-secret-with-at-least-32-chars",
      };
      if (!(key in map)) throw new Error(`Missing config ${key}`);
      return map[key];
    }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: EmailService, useValue: mockEmailService },
        { provide: JwtService, useValue: mockJwtService },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);

    // Sensible defaults for lockout & refresh creation
    mockPrismaService.loginAttempt.findFirst.mockResolvedValue(null);
    mockPrismaService.loginAttempt.count.mockResolvedValue(0);
    mockPrismaService.loginAttempt.create.mockResolvedValue({});
    mockPrismaService.refreshToken.create.mockResolvedValue({
      id: "session-uuid-1",
    });
    mockPrismaService.refreshToken.updateMany.mockResolvedValue({ count: 1 });
    mockTx.refreshToken.updateMany.mockResolvedValue({ count: 1 });
    mockTx.refreshToken.create.mockResolvedValue({ id: "session-uuid-2" });
    mockJwtService.sign.mockReturnValue("jwt-token");
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // ─────────────────────────────────────────────
  // Registration (D5: soft verification gating)
  // ─────────────────────────────────────────────
  describe("register", () => {
    const registerDto = {
      email: "test@example.com",
      password: "Password123!",
      firstName: "John",
      lastName: "Doe",
    };

    it("should register a new user as UNVERIFIED and store hashed verification token", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);
      mockPrismaService.user.create.mockImplementation(({ data }: any) =>
        Promise.resolve({
          id: "1",
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      );
      (bcrypt.hash as jest.Mock).mockResolvedValue("hashedPassword");

      const result = await service.register(registerDto);

      expect(result.message).toContain("Registration successful");
      const createData = mockPrismaService.user.create.mock.calls[0][0].data;
      const emailedToken =
        mockEmailService.sendVerificationEmail.mock.calls[0][1];
      expect(createData.accountStatus).toBe(AccountStatus.UNVERIFIED);
      expect(createData.emailVerified).toBe(false);
      // DB stores SHA-256 hash, NEVER raw emailed token
      expect(createData.emailVerificationToken).toBe(hashToken(emailedToken));
      expect(createData.emailVerificationToken).not.toBe(emailedToken);
      expect(result.emailSent).toBe(true);
    });

    it("should still return account with emailSent=false when verification email delivery fails", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);
      mockPrismaService.user.create.mockImplementation(({ data }: any) =>
        Promise.resolve({
          id: "2",
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      );
      (bcrypt.hash as jest.Mock).mockResolvedValue("hashedPassword");
      mockEmailService.sendVerificationEmail.mockRejectedValueOnce(
        new Error("Resend email delivery failed (HTTP 403)"),
      );

      const result = await service.register(registerDto);

      expect(result.emailSent).toBe(false);
      expect(result.message).toContain("could not send the verification email");
      expect(result.user.emailVerified).toBe(false);
    });

    it("should normalize email to lowercase before storing", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);
      mockPrismaService.user.create.mockResolvedValue({
        id: "1",
        email: "test@example.com",
        firstName: "John",
        lastName: "Doe",
        emailVerified: false,
        accountStatus: AccountStatus.UNVERIFIED,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      (bcrypt.hash as jest.Mock).mockResolvedValue("hashedPassword");

      await service.register({ ...registerDto, email: "TEST@EXAMPLE.COM" });

      expect(mockPrismaService.user.findUnique).toHaveBeenCalledWith({
        where: { email: "test@example.com" },
      });
    });

    it("should throw ConflictException if email already exists", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        id: "1",
        email: "test@example.com",
      });

      await expect(service.register(registerDto)).rejects.toThrow(
        ConflictException,
      );
    });

    it("should NOT return sensitive fields in registration response", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);
      mockPrismaService.user.create.mockResolvedValue({
        id: "1",
        email: "test@example.com",
        firstName: "John",
        lastName: "Doe",
        passwordHash: "SECRET_HASH",
        emailVerificationToken: "SECRET_TOK",
        emailVerificationExpiresAt: new Date(),
        passwordResetToken: "SECRET_RST",
        passwordResetExpiresAt: new Date(),
        emailVerified: false,
        accountStatus: AccountStatus.UNVERIFIED,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      (bcrypt.hash as jest.Mock).mockResolvedValue("hashedPassword");

      const result = await service.register(registerDto);

      expect(result.user).not.toHaveProperty("passwordHash");
      expect(result.user).not.toHaveProperty("passwordResetToken");
      expect(result.user).not.toHaveProperty("passwordResetExpiresAt");
      expect(result.user).not.toHaveProperty("emailVerificationToken");
      expect(result.user).not.toHaveProperty("emailVerificationExpiresAt");
      expect(result.user.hasPassword).toBe(true);
    });
  });

  // ─────────────────────────────────────────────
  // Login & Lockout
  // ─────────────────────────────────────────────
  describe("login", () => {
    const loginDto = {
      email: "test@example.com",
      password: "Password123!",
    };

    const mockActiveUser = {
      id: "1",
      email: "test@example.com",
      passwordHash: "hashedPassword",
      accountStatus: AccountStatus.ACTIVE,
      firstName: "John",
      lastName: "Doe",
      emailVerified: true,
      lockedUntil: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    it("should login with valid credentials and include sid in JWT", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockActiveUser);
      mockPrismaService.user.update.mockResolvedValue(mockActiveUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      const result = await service.login(loginDto, "Chrome", "127.0.0.1");

      expect(result.accessToken).toBe("jwt-token");
      expect(result.sessionId).toBe("session-uuid-1");
      expect(result.user.email).toBe("test@example.com");
      expect(mockJwtService.sign).toHaveBeenCalledWith({
        sub: "1",
        email: "test@example.com",
        sid: "session-uuid-1",
      });
      // Stored refresh token is SHA-256 hash of returned token
      const storedHash =
        mockPrismaService.refreshToken.create.mock.calls[0][0].data.tokenHash;
      expect(storedHash).toBe(hashToken(result.refreshToken));
      expect(storedHash).not.toBe(result.refreshToken);
    });

    it("should allow UNVERIFIED user to login (D5 soft verification gating)", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        ...mockActiveUser,
        emailVerified: false,
        accountStatus: AccountStatus.UNVERIFIED,
      });
      mockPrismaService.user.update.mockResolvedValue({});
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      const result = await service.login(loginDto);
      expect(result.accessToken).toBe("jwt-token");
      expect(result.user.accountStatus).toBe(AccountStatus.UNVERIFIED);
    });

    it("should NOT return sensitive fields in login response", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockActiveUser);
      mockPrismaService.user.update.mockResolvedValue({});
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      const result = await service.login(loginDto);

      expect(result.user).not.toHaveProperty("passwordHash");
      expect(result.user).not.toHaveProperty("passwordResetToken");
      expect(result.user).not.toHaveProperty("emailVerificationToken");
      expect(result.user).not.toHaveProperty("googleId");
      expect(result.user).not.toHaveProperty("lockedUntil");
    });

    it("should throw UnauthorizedException with wrong password", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockActiveUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
      expect(mockPrismaService.loginAttempt.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            success: false,
            failureReason: "invalid_credentials",
          }),
        }),
      );
    });

    it("should perform dummy bcrypt compare and throw UnauthorizedException if user not found", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
      expect(bcrypt.compare).toHaveBeenCalled();
    });

    it("should reject Google-only account attempting password login", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        ...mockActiveUser,
        passwordHash: null,
        googleId: "g-123",
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
      expect(bcrypt.compare).toHaveBeenCalled();
    });

    it("should throw UnauthorizedException if account is suspended", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        ...mockActiveUser,
        accountStatus: AccountStatus.SUSPENDED,
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      await expect(service.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it("should throw UnauthorizedException if account is disabled", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        ...mockActiveUser,
        accountStatus: AccountStatus.DISABLED,
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      await expect(service.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it("should reject locked account with HTTP 429 without blocking event loop", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        ...mockActiveUser,
        lockedUntil: new Date(Date.now() + 10 * 60 * 1000),
      });

      try {
        await service.login(loginDto);
        fail("Expected HttpException 429");
      } catch (err: any) {
        expect(err).toBeInstanceOf(HttpException);
        expect(err.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      }
    });

    it("should lock account after 10 failed attempts", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockActiveUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);
      // First count in checkAccountLockout -> 9 (allowed); second after record -> 10 (lock!)
      mockPrismaService.loginAttempt.count
        .mockResolvedValueOnce(9)
        .mockResolvedValueOnce(10);
      mockPrismaService.user.update.mockResolvedValue({});

      await expect(service.login(loginDto)).rejects.toThrow(
        UnauthorizedException,
      );
      expect(mockPrismaService.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "1" },
          data: expect.objectContaining({
            lockedUntil: expect.any(Date),
          }),
        }),
      );
    });

    it("should normalize email before looking up user", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockActiveUser);
      mockPrismaService.user.update.mockResolvedValue({});
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      await service.login({ ...loginDto, email: "TEST@EXAMPLE.COM" });

      expect(mockPrismaService.user.findUnique).toHaveBeenCalledWith({
        where: { email: "test@example.com" },
      });
    });
  });

  // ─────────────────────────────────────────────
  // Refresh Token Rotation, Reuse & Expiration
  // ─────────────────────────────────────────────
  describe("refresh token rotation & reuse detection", () => {
    const rawOld = "raw-old-token-abc";
    const oldHash = hashToken(rawOld);
    const activeUser = {
      id: "u1",
      email: "u1@example.com",
      accountStatus: AccountStatus.ACTIVE,
      emailVerified: true,
    };

    it("should rotate valid refresh token atomically within the same family", async () => {
      mockPrismaService.refreshToken.findUnique.mockResolvedValue({
        id: "rt-1",
        userId: "u1",
        tokenHash: oldHash,
        family: "fam-1",
        isRevoked: false,
        expiresAt: new Date(Date.now() + 60_000),
        user: activeUser,
      });

      const res = await service.rotateRefreshToken(rawOld, "Firefox", "1.2.3.4");

      expect(mockPrismaService.refreshToken.findUnique).toHaveBeenCalledWith({
        where: { tokenHash: oldHash },
        include: { user: true },
      });
      expect(mockTx.refreshToken.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "rt-1", isRevoked: false },
        }),
      );
      expect(mockTx.refreshToken.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: "u1",
            family: "fam-1",
            tokenHash: hashToken(res.refreshToken),
          }),
        }),
      );
      expect(res.sessionId).toBe("session-uuid-2");
      expect(mockJwtService.sign).toHaveBeenCalledWith({
        sub: "u1",
        email: "u1@example.com",
        sid: "session-uuid-2",
      });
    });

    it("should detect reuse of an already-revoked token and revoke entire family", async () => {
      mockPrismaService.refreshToken.findUnique.mockResolvedValue({
        id: "rt-revoked",
        userId: "u1",
        tokenHash: oldHash,
        family: "fam-compromised",
        isRevoked: true,
        expiresAt: new Date(Date.now() + 60_000),
        user: activeUser,
      });

      await expect(service.rotateRefreshToken(rawOld)).rejects.toThrow(
        "Token reuse detected",
      );
      expect(mockPrismaService.refreshToken.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { family: "fam-compromised", isRevoked: false },
          data: expect.objectContaining({
            isRevoked: true,
            revokeReason: "token_reuse",
          }),
        }),
      );
    });

    it("should treat concurrent rotation race (count=0) as reuse and revoke family", async () => {
      mockPrismaService.refreshToken.findUnique.mockResolvedValue({
        id: "rt-race",
        userId: "u1",
        tokenHash: oldHash,
        family: "fam-race",
        isRevoked: false,
        expiresAt: new Date(Date.now() + 60_000),
        user: activeUser,
      });
      mockTx.refreshToken.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.rotateRefreshToken(rawOld)).rejects.toThrow(
        "Token reuse detected",
      );
      expect(mockPrismaService.refreshToken.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { family: "fam-race", isRevoked: false },
        }),
      );
    });

    it("should reject expired refresh token", async () => {
      mockPrismaService.refreshToken.findUnique.mockResolvedValue({
        id: "rt-expired",
        userId: "u1",
        tokenHash: oldHash,
        family: "fam-1",
        isRevoked: false,
        expiresAt: new Date(Date.now() - 1000),
        user: activeUser,
      });

      await expect(service.rotateRefreshToken(rawOld)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it("should reject refresh for suspended user and revoke family", async () => {
      mockPrismaService.refreshToken.findUnique.mockResolvedValue({
        id: "rt-susp",
        userId: "u1",
        tokenHash: oldHash,
        family: "fam-susp",
        isRevoked: false,
        expiresAt: new Date(Date.now() + 60_000),
        user: { ...activeUser, accountStatus: AccountStatus.SUSPENDED },
      });

      await expect(service.rotateRefreshToken(rawOld)).rejects.toThrow(
        UnauthorizedException,
      );
      expect(mockPrismaService.refreshToken.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { family: "fam-susp", isRevoked: false },
        }),
      );
    });
  });

  // ─────────────────────────────────────────────
  // Logout & Session Revocation
  // ─────────────────────────────────────────────
  describe("logout & session management", () => {
    it("should revoke current session by sid on logout", async () => {
      const revoked = await service.revokeSessionById(
        "session-1",
        "user-1",
        "logout",
      );
      expect(revoked).toBe(true);
      expect(mockPrismaService.refreshToken.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "session-1", userId: "user-1", isRevoked: false },
          data: expect.objectContaining({
            isRevoked: true,
            revokeReason: "logout",
          }),
        }),
      );
    });

    it("should revoke raw refresh token via O(1) SHA-256 hash", async () => {
      await service.revokeRefreshToken("raw-tok", "user", "logout");
      expect(mockPrismaService.refreshToken.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { tokenHash: hashToken("raw-tok"), isRevoked: false },
        }),
      );
    });

    it("should mark isCurrent accurately in getUserSessions", async () => {
      mockPrismaService.refreshToken.findMany.mockResolvedValue([
        { id: "s1", deviceInfo: "Chrome" },
        { id: "s2", deviceInfo: "Safari" },
      ]);
      const sessions = await service.getUserSessions("user-1", "s2");
      expect(sessions[0].isCurrent).toBe(false);
      expect(sessions[1].isCurrent).toBe(true);
    });

    it("should reject revoking a session owned by another user", async () => {
      mockPrismaService.refreshToken.findFirst.mockResolvedValue(null);
      await expect(service.revokeSession("other-id", "user-1")).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // ─────────────────────────────────────────────
  // Email Verification & Resend
  // ─────────────────────────────────────────────
  describe("verifyEmail & resendVerification", () => {
    it("should verify email by hashed token and promote UNVERIFIED -> ACTIVE", async () => {
      mockPrismaService.user.findFirst.mockResolvedValue({
        id: "1",
        accountStatus: AccountStatus.UNVERIFIED,
      });
      mockPrismaService.user.update.mockResolvedValue({});

      const result = await service.verifyEmail("valid-token");

      expect(mockPrismaService.user.findFirst).toHaveBeenCalledWith({
        where: {
          emailVerificationToken: hashToken("valid-token"),
          emailVerificationExpiresAt: { gte: expect.any(Date) },
        },
      });
      expect(result.message).toContain("Email verified");
      expect(mockPrismaService.user.update).toHaveBeenCalledWith({
        where: { id: "1" },
        data: {
          emailVerified: true,
          accountStatus: AccountStatus.ACTIVE,
          emailVerificationToken: null,
          emailVerificationExpiresAt: null,
        },
      });
    });

    it("should NOT override SUSPENDED status during verifyEmail", async () => {
      mockPrismaService.user.findFirst.mockResolvedValue({
        id: "1",
        accountStatus: AccountStatus.SUSPENDED,
      });
      mockPrismaService.user.update.mockResolvedValue({});

      await service.verifyEmail("valid-token");

      expect(mockPrismaService.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            accountStatus: AccountStatus.SUSPENDED,
          }),
        }),
      );
    });

    it("should throw BadRequestException with invalid or expired token", async () => {
      mockPrismaService.user.findFirst.mockResolvedValue(null);
      await expect(service.verifyEmail("invalid-token")).rejects.toThrow(
        BadRequestException,
      );
    });

    it("should return generic message on resendVerificationEmail without leaking existence", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);
      const res = await service.resendVerificationEmail("nobody@example.com");
      expect(res.message).toContain("If an unverified account exists");
      expect(mockEmailService.sendVerificationEmail).not.toHaveBeenCalled();
    });
  });

  // ─────────────────────────────────────────────
  // Forgot Password & Reset Password
  // ─────────────────────────────────────────────
  describe("forgotPassword & resetPassword", () => {
    it("should return generic message when user does NOT exist", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);
      const result = await service.forgotPassword({ email: "x@example.com" });
      expect(result.message).toContain("If an account exists");
    });

    it("should store SHA-256 hashed reset token and send raw token in email", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        id: "1",
        email: "test@example.com",
        accountStatus: AccountStatus.ACTIVE,
      });
      mockPrismaService.user.update.mockResolvedValue({});

      const result = await service.forgotPassword({
        email: "test@example.com",
      });

      expect(result.message).toContain("If an account exists");
      const rawToken =
        mockEmailService.sendPasswordResetEmail.mock.calls[0][1];
      const stored = mockPrismaService.user.update.mock.calls[0][0].data;
      expect(stored.passwordResetToken).toBe(hashToken(rawToken));
      expect(stored.passwordResetToken).not.toBe(rawToken);
      expect(stored.passwordResetExpiresAt.getTime()).toBeGreaterThan(
        Date.now(),
      );
    });

    it("should reset password, update passwordChangedAt, clear token, and REVOKE ALL sessions", async () => {
      mockPrismaService.user.findFirst.mockResolvedValue({
        id: "1",
        passwordResetToken: hashToken("valid-reset-token"),
        passwordResetExpiresAt: new Date(Date.now() + 10000),
      });
      mockPrismaService.user.update.mockResolvedValue({});
      (bcrypt.hash as jest.Mock).mockResolvedValue("newHashedPassword");

      const result = await service.resetPassword({
        token: "valid-reset-token",
        newPassword: "NewPassword123!",
      });

      expect(result.message).toContain("Password reset");
      expect(bcrypt.hash).toHaveBeenCalledWith("NewPassword123!", 12);
      expect(mockPrismaService.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            passwordHash: "newHashedPassword",
            passwordResetToken: null,
            passwordResetExpiresAt: null,
            passwordChangedAt: expect.any(Date),
            lockedUntil: null,
          }),
        }),
      );
      expect(mockPrismaService.refreshToken.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: "1", isRevoked: false },
          data: expect.objectContaining({
            isRevoked: true,
            revokeReason: "password_reset",
          }),
        }),
      );
    });

    it("should throw BadRequestException with invalid or expired reset token", async () => {
      mockPrismaService.user.findFirst.mockResolvedValue(null);
      await expect(
        service.resetPassword({ token: "bad", newPassword: "NewPassword123!" }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ─────────────────────────────────────────────
  // Change Password
  // ─────────────────────────────────────────────
  describe("changePassword", () => {
    const userId = "user-id-123";
    const dto = {
      currentPassword: "OldPassword123!",
      newPassword: "NewPassword456!",
    };
    const mockUser = {
      id: userId,
      email: "test@example.com",
      passwordHash: "hashedOldPassword",
      accountStatus: AccountStatus.ACTIVE,
    };

    it("should change password and update passwordChangedAt", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (bcrypt.hash as jest.Mock).mockResolvedValue("hashedNewPassword");
      mockPrismaService.user.update.mockResolvedValue({});

      const result = await service.changePassword(userId, dto);
      expect(result.message).toContain("Password changed");
      expect(bcrypt.hash).toHaveBeenCalledWith("NewPassword456!", 12);
      expect(mockPrismaService.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            passwordHash: "hashedNewPassword",
            passwordChangedAt: expect.any(Date),
          }),
        }),
      );
    });

    it("should throw UnauthorizedException with wrong current password", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);
      await expect(service.changePassword(userId, dto)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it("should throw NotFoundException if user does not exist", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);
      await expect(service.changePassword("missing", dto)).rejects.toThrow(
        NotFoundException,
      );
    });

    it("should reject changePassword for Google-only accounts without password", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        ...mockUser,
        passwordHash: null,
      });
      await expect(service.changePassword(userId, dto)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  // ─────────────────────────────────────────────
  // Google OAuth & Explicit Linking (D8)
  // ─────────────────────────────────────────────
  describe("Google OAuth & explicit linking (D8)", () => {
    const googleProfile = {
      email: "User@Gmail.com",
      emailVerified: true,
      firstName: "Ada",
      lastName: "Lovelace",
      profileImage: "https://example.com/p.png",
      provider: "google" as const,
      providerId: "google-sub-123",
    };

    it("should register a genuinely new verified Google user with null passwordHash", async () => {
      mockPrismaService.user.findUnique
        .mockResolvedValueOnce(null) // by googleId
        .mockResolvedValueOnce(null); // by email
      mockPrismaService.user.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: "g-user-1", ...data }),
      );

      const res = await service.googleLogin(googleProfile, "Chrome", "1.1.1.1");

      const data = mockPrismaService.user.create.mock.calls[0][0].data;
      expect(data.email).toBe("user@gmail.com");
      expect(data.passwordHash).toBeNull();
      expect(data.googleId).toBe("google-sub-123");
      expect(data.emailVerified).toBe(true);
      expect(data.accountStatus).toBe(AccountStatus.ACTIVE);
      expect(res.user.hasPassword).toBe(false);
      expect(res.user.googleLinked).toBe(true);
    });

    it("should link verified Google account to existing unlinked email account, verify it, and preserve passwordHash", async () => {
      mockPrismaService.user.findUnique
        .mockResolvedValueOnce(null) // not linked by googleId
        .mockResolvedValueOnce({
          id: "existing-1",
          email: "user@gmail.com",
          passwordHash: "existing-bcrypt-hash",
          googleId: null,
          emailVerified: false,
          accountStatus: AccountStatus.UNVERIFIED,
        });
      mockPrismaService.user.update.mockImplementationOnce(({ data }: any) =>
        Promise.resolve({
          id: "existing-1",
          email: "user@gmail.com",
          passwordHash: "existing-bcrypt-hash",
          ...data,
        }),
      );

      const res = await service.googleLogin(googleProfile, "Chrome", "1.1.1.1");

      const updateData = mockPrismaService.user.update.mock.calls[0][0].data;
      expect(updateData.googleId).toBe("google-sub-123");
      expect(updateData.googleEmail).toBe("user@gmail.com");
      expect(updateData.emailVerified).toBe(true);
      expect(updateData.accountStatus).toBe(AccountStatus.ACTIVE);
      expect(updateData.emailVerificationToken).toBeNull();
      expect(updateData.emailVerificationExpiresAt).toBeNull();
      expect(updateData).not.toHaveProperty("passwordHash");
      expect(res.user.emailVerified).toBe(true);
      expect(res.user.hasPassword).toBe(true);
      expect(res.user.googleLinked).toBe(true);
      expect(res.accessToken).toBeDefined();
    });

    it("should refuse to overwrite a different linked Google account or bypass SUSPENDED status on email match", async () => {
      // Different googleId already linked
      mockPrismaService.user.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: "existing-linked",
          email: "user@gmail.com",
          googleId: "other-google-sub",
          emailVerified: true,
          accountStatus: AccountStatus.ACTIVE,
        });
      await expect(service.googleLogin(googleProfile)).rejects.toThrow(
        new ConflictException("google_already_linked"),
      );
      expect(mockPrismaService.user.update).not.toHaveBeenCalled();

      // Suspended account matching email
      mockPrismaService.user.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({
          id: "existing-suspended",
          email: "user@gmail.com",
          googleId: null,
          emailVerified: true,
          accountStatus: AccountStatus.SUSPENDED,
        });
      await expect(service.googleLogin(googleProfile)).rejects.toThrow(
        new UnauthorizedException("account_inactive"),
      );
      expect(mockPrismaService.user.update).not.toHaveBeenCalled();
    });

    it("should reject unverified Google email", async () => {
      await expect(
        service.googleLogin({ ...googleProfile, emailVerified: false }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it("should reject suspended Google-linked account", async () => {
      mockPrismaService.user.findUnique.mockResolvedValueOnce({
        id: "g-susp",
        googleId: "google-sub-123",
        accountStatus: AccountStatus.SUSPENDED,
      });

      await expect(service.googleLogin(googleProfile)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it("should require password reauth in prepareGoogleLink", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        id: "u1",
        passwordHash: "hash",
        googleId: null,
        accountStatus: AccountStatus.ACTIVE,
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(
        service.prepareGoogleLink("u1", "wrong-pw"),
      ).rejects.toThrow(UnauthorizedException);

      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      const { intentToken } = await service.prepareGoogleLink("u1", "right-pw");
      expect(intentToken).toBeDefined();
      expect(mockJwtService.sign).toHaveBeenCalledWith(
        { sub: "u1", purpose: "google_link" },
        { expiresIn: "5m" },
      );
    });

    it("should link googleId in completeGoogleLink WITHOUT touching passwordHash", async () => {
      mockJwtService.verify.mockReturnValue({
        sub: "u1",
        purpose: "google_link",
      });
      mockPrismaService.user.findUnique
        .mockResolvedValueOnce({
          id: "u1",
          email: "existing@example.com",
          passwordHash: "keep-this",
          accountStatus: AccountStatus.ACTIVE,
        })
        .mockResolvedValueOnce(null); // googleId unused
      mockPrismaService.user.update.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: "u1", passwordHash: "keep-this", ...data }),
      );

      await service.completeGoogleLink("intent-jwt", googleProfile);

      const updateData = mockPrismaService.user.update.mock.calls[0][0].data;
      expect(updateData.googleId).toBe("google-sub-123");
      expect(updateData).not.toHaveProperty("passwordHash");
      expect(updateData).not.toHaveProperty("email");
    });

    it("should promote UNVERIFIED to ACTIVE when linking Google with the exact same verified email", async () => {
      mockJwtService.verify.mockReturnValue({
        sub: "u-unverified",
        purpose: "google_link",
      });
      mockPrismaService.user.findUnique
        .mockResolvedValueOnce({
          id: "u-unverified",
          email: "user@gmail.com",
          passwordHash: "keep-this-hash",
          emailVerified: false,
          accountStatus: AccountStatus.UNVERIFIED,
          googleId: null,
        })
        .mockResolvedValueOnce(null); // googleId unused
      mockPrismaService.user.update.mockImplementation(({ data }: any) =>
        Promise.resolve({
          id: "u-unverified",
          email: "user@gmail.com",
          passwordHash: "keep-this-hash",
          ...data,
        }),
      );

      const res = await service.completeGoogleLink("intent-jwt", googleProfile);

      const updateData = mockPrismaService.user.update.mock.calls[0][0].data;
      expect(updateData.googleId).toBe("google-sub-123");
      expect(updateData.googleEmail).toBe("user@gmail.com");
      expect(updateData.emailVerified).toBe(true);
      expect(updateData.accountStatus).toBe(AccountStatus.ACTIVE);
      expect(updateData.emailVerificationToken).toBeNull();
      expect(updateData.emailVerificationExpiresAt).toBeNull();
      expect(updateData).not.toHaveProperty("passwordHash");
      expect(res.emailVerified).toBe(true);
      expect(res.hasPassword).toBe(true);
    });

    it("should NOT verify an UNVERIFIED account when linking a different Google email", async () => {
      mockJwtService.verify.mockReturnValue({
        sub: "u-diff",
        purpose: "google_link",
      });
      mockPrismaService.user.findUnique
        .mockResolvedValueOnce({
          id: "u-diff",
          email: "different@company.com",
          passwordHash: "keep-this-hash",
          emailVerified: false,
          accountStatus: AccountStatus.UNVERIFIED,
          googleId: null,
        })
        .mockResolvedValueOnce(null); // googleId unused
      mockPrismaService.user.update.mockImplementation(({ data }: any) =>
        Promise.resolve({
          id: "u-diff",
          email: "different@company.com",
          passwordHash: "keep-this-hash",
          emailVerified: false,
          accountStatus: AccountStatus.UNVERIFIED,
          ...data,
        }),
      );

      const res = await service.completeGoogleLink("intent-jwt", googleProfile);

      const updateData = mockPrismaService.user.update.mock.calls[0][0].data;
      expect(updateData.googleId).toBe("google-sub-123");
      expect(updateData.googleEmail).toBe("user@gmail.com");
      expect(updateData).not.toHaveProperty("emailVerified");
      expect(updateData).not.toHaveProperty("accountStatus");
      expect(updateData).not.toHaveProperty("passwordHash");
      expect(res.emailVerified).toBe(false);
    });

    it("should reject completeGoogleLink when Google email is unverified", async () => {
      await expect(
        service.completeGoogleLink("intent-jwt", {
          ...googleProfile,
          emailVerified: false,
        }),
      ).rejects.toThrow(new UnauthorizedException("google_email_unverified"));
      expect(mockPrismaService.user.update).not.toHaveBeenCalled();
    });

    it("should reject completeGoogleLink when googleId is already linked to another user", async () => {
      mockJwtService.verify.mockReturnValue({
        sub: "u1",
        purpose: "google_link",
      });
      mockPrismaService.user.findUnique
        .mockResolvedValueOnce({
          id: "u1",
          email: "user@gmail.com",
          passwordHash: "hash",
          emailVerified: false,
          accountStatus: AccountStatus.UNVERIFIED,
          googleId: null,
        })
        .mockResolvedValueOnce({
          id: "other-user",
          googleId: "google-sub-123",
        });

      await expect(
        service.completeGoogleLink("intent-jwt", googleProfile),
      ).rejects.toThrow(new ConflictException("google_already_linked"));
      expect(mockPrismaService.user.update).not.toHaveBeenCalled();
    });

    it("should reject completeGoogleLink when account already has a different Google account linked", async () => {
      mockJwtService.verify.mockReturnValue({
        sub: "u1",
        purpose: "google_link",
      });
      mockPrismaService.user.findUnique.mockResolvedValueOnce({
        id: "u1",
        email: "user@gmail.com",
        passwordHash: "hash",
        emailVerified: true,
        accountStatus: AccountStatus.ACTIVE,
        googleId: "already-linked-sub",
      });

      await expect(
        service.completeGoogleLink("intent-jwt", googleProfile),
      ).rejects.toThrow(new ConflictException("google_already_linked"));
      expect(mockPrismaService.user.update).not.toHaveBeenCalled();
    });

    it("GoogleStrategy.validate should enforce trusted verified email signals", async () => {
      const strategyConfig = {
        getOrThrow: jest.fn((key: string) => {
          const map: Record<string, string> = {
            GOOGLE_CLIENT_ID: "test-client-id",
            GOOGLE_CLIENT_SECRET: "test-client-secret",
            GOOGLE_CALLBACK_URL: "http://localhost:3001/api/auth/google/callback",
          };
          return map[key];
        }),
      } as unknown as ConfigService;

      const strategy = new GoogleStrategy(strategyConfig);

      // Valid verified Google profile -> normalized email
      await expect(
        strategy.validate("at", "rt", {
          id: "google-sub-999",
          emails: [{ value: "  Ada@Gmail.COM ", verified: true }],
          _json: { email: "ada@gmail.com", email_verified: true },
          name: { givenName: "Ada", familyName: "Lovelace" },
          photos: [{ value: "https://example.com/a.png" }],
        }),
      ).resolves.toMatchObject({
        email: "ada@gmail.com",
        emailVerified: true,
        provider: "google",
        providerId: "google-sub-999",
      });

      // Contradictory primaryEmail.verified=false must reject even if _json claims true
      await expect(
        strategy.validate("at", "rt", {
          id: "google-sub-999",
          emails: [{ value: "ada@gmail.com", verified: false }],
          _json: { email: "ada@gmail.com", email_verified: true },
        }),
      ).rejects.toThrow(new UnauthorizedException("google_email_unverified"));

      // Mismatched _json.email must reject
      await expect(
        strategy.validate("at", "rt", {
          id: "google-sub-999",
          emails: [{ value: "ada@gmail.com", verified: true }],
          _json: { email: "attacker@gmail.com", email_verified: true },
        }),
      ).rejects.toThrow(new UnauthorizedException("google_email_mismatch"));

      // Missing provider id must reject
      await expect(
        strategy.validate("at", "rt", {
          emails: [{ value: "ada@gmail.com", verified: true }],
          _json: { email: "ada@gmail.com", email_verified: true },
        }),
      ).rejects.toThrow(new UnauthorizedException("google_missing_provider_id"));

      // Missing email must reject
      await expect(
        strategy.validate("at", "rt", {
          id: "google-sub-999",
          emails: [],
        }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it("should refuse unlink if account has no password set (anti-lockout)", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        id: "u1",
        googleId: "google-sub-123",
        passwordHash: null,
      });

      await expect(
        service.unlinkGoogleAccount("u1", "anything"),
      ).rejects.toThrow(BadRequestException);
    });

    it("should promote already-linked UNVERIFIED account on googleLogin ONLY when verified Google email matches user.email", async () => {
      mockPrismaService.user.findUnique.mockResolvedValueOnce({
        id: "u-linked-same",
        email: "user@gmail.com",
        passwordHash: "keep-hash",
        googleId: "google-sub-123",
        emailVerified: false,
        accountStatus: AccountStatus.UNVERIFIED,
      });
      mockPrismaService.user.update.mockImplementationOnce(({ data }: any) =>
        Promise.resolve({
          id: "u-linked-same",
          email: "user@gmail.com",
          passwordHash: "keep-hash",
          googleId: "google-sub-123",
          ...data,
        }),
      );

      const resSame = await service.googleLogin(googleProfile, "Chrome", "1.1.1.1");
      expect(mockPrismaService.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "u-linked-same" },
          data: expect.objectContaining({
            emailVerified: true,
            accountStatus: AccountStatus.ACTIVE,
            emailVerificationToken: null,
            emailVerificationExpiresAt: null,
          }),
        }),
      );
      expect(resSame.user.emailVerified).toBe(true);

      // Different email stays unverified
      mockPrismaService.user.update.mockClear();
      mockPrismaService.user.findUnique.mockResolvedValueOnce({
        id: "u-linked-diff",
        email: "other@company.com",
        passwordHash: "keep-hash",
        googleId: "google-sub-123",
        emailVerified: false,
        accountStatus: AccountStatus.UNVERIFIED,
      });
      const resDiff = await service.googleLogin(googleProfile, "Chrome", "1.1.1.1");
      expect(mockPrismaService.user.update).not.toHaveBeenCalled();
      expect(resDiff.user.emailVerified).toBe(false);
    });
  });

  // ─────────────────────────────────────────────
  // 6-digit Email Verification Code (OTP)
  // ─────────────────────────────────────────────
  describe("6-digit email verification code (OTP)", () => {
    it("should send a random 6-digit code, store only hashed otp:0:<hash>, and never return the code", async () => {
      mockEmailService.isConfigured.mockReturnValue(true);
      mockEmailService.sendVerificationCodeEmail.mockResolvedValueOnce(undefined);
      mockPrismaService.user.findUnique.mockResolvedValueOnce({
        id: "u-otp-1",
        email: "otp@example.com",
        emailVerified: false,
        accountStatus: AccountStatus.UNVERIFIED,
      });
      mockPrismaService.user.update.mockResolvedValueOnce({});

      const result = await service.sendEmailVerificationCode("u-otp-1");

      expect(result).toEqual({
        message: "Verification code sent to your email.",
        expiresInMinutes: 10,
        alreadyVerified: false,
      });
      expect(mockEmailService.sendVerificationCodeEmail).toHaveBeenCalledTimes(1);
      const [sentTo, sentCode] =
        mockEmailService.sendVerificationCodeEmail.mock.calls[0];
      expect(sentTo).toBe("otp@example.com");
      expect(sentCode).toMatch(/^\d{6}$/);
      expect(JSON.stringify(result)).not.toContain(sentCode);

      const savedData = mockPrismaService.user.update.mock.calls[0][0].data;
      expect(savedData.emailVerificationToken).toMatch(/^otp:0:[a-f0-9]{64}$/);
      expect(savedData.emailVerificationToken).not.toContain(sentCode);
    });

    it("should reject sendEmailVerificationCode honestly when email delivery is disabled", async () => {
      mockEmailService.isConfigured.mockReturnValue(false);
      await expect(service.sendEmailVerificationCode("u-otp-1")).rejects.toThrow(
        ServiceUnavailableException,
      );
      expect(mockEmailService.sendVerificationCodeEmail).not.toHaveBeenCalled();
      mockEmailService.isConfigured.mockReturnValue(true);
    });

    it("should clear stored OTP and throw 503 if SMTP delivery fails", async () => {
      mockEmailService.isConfigured.mockReturnValue(true);
      mockEmailService.sendVerificationCodeEmail.mockRejectedValueOnce(
        new Error("SMTP connection refused"),
      );
      mockPrismaService.user.findUnique.mockResolvedValueOnce({
        id: "u-otp-fail",
        email: "otp@example.com",
        emailVerified: false,
        accountStatus: AccountStatus.UNVERIFIED,
      });
      mockPrismaService.user.update.mockResolvedValue({});

      await expect(service.sendEmailVerificationCode("u-otp-fail")).rejects.toThrow(
        ServiceUnavailableException,
      );
      expect(mockPrismaService.user.update).toHaveBeenLastCalledWith({
        where: { id: "u-otp-fail" },
        data: {
          emailVerificationToken: null,
          emailVerificationExpiresAt: null,
        },
      });
    });

    it("should verify valid code, enforce user binding, expire old codes, increment attempts, and lock after 5 wrong tries", async () => {
      const future = new Date(Date.now() + 5 * 60_000);
      const past = new Date(Date.now() - 1_000);
      const storedHash = hashToken("meetora:email-otp:v1:u-otp-1:123456");

      // Valid code promotes UNVERIFIED -> ACTIVE
      mockPrismaService.user.findUnique.mockResolvedValueOnce({
        id: "u-otp-1",
        email: "otp@example.com",
        emailVerified: false,
        accountStatus: AccountStatus.UNVERIFIED,
        emailVerificationToken: `otp:0:${storedHash}`,
        emailVerificationExpiresAt: future,
      });
      mockPrismaService.user.update.mockImplementationOnce(({ data }: any) =>
        Promise.resolve({
          id: "u-otp-1",
          email: "otp@example.com",
          ...data,
        }),
      );
      const ok = await service.verifyEmailCode("u-otp-1", "123456");
      expect(ok.user.emailVerified).toBe(true);
      expect(ok.user.accountStatus).toBe(AccountStatus.ACTIVE);
      expect(mockPrismaService.user.update).toHaveBeenLastCalledWith({
        where: { id: "u-otp-1" },
        data: {
          emailVerified: true,
          accountStatus: AccountStatus.ACTIVE,
          emailVerificationToken: null,
          emailVerificationExpiresAt: null,
        },
      });

      // Cross-user binding: same code hash for user 1 must NOT verify user 2
      mockPrismaService.user.findUnique.mockResolvedValueOnce({
        id: "u-otp-2",
        email: "other@example.com",
        emailVerified: false,
        accountStatus: AccountStatus.UNVERIFIED,
        emailVerificationToken: `otp:0:${storedHash}`,
        emailVerificationExpiresAt: future,
      });
      mockPrismaService.user.update.mockResolvedValueOnce({});
      await expect(service.verifyEmailCode("u-otp-2", "123456")).rejects.toThrow(
        BadRequestException,
      );
      expect(mockPrismaService.user.update).toHaveBeenLastCalledWith({
        where: { id: "u-otp-2" },
        data: {
          emailVerificationToken: `otp:1:${storedHash}`,
        },
      });

      // 5th wrong attempt wipes the code completely
      mockPrismaService.user.findUnique.mockResolvedValueOnce({
        id: "u-otp-1",
        email: "otp@example.com",
        emailVerified: false,
        accountStatus: AccountStatus.UNVERIFIED,
        emailVerificationToken: `otp:4:${storedHash}`,
        emailVerificationExpiresAt: future,
      });
      mockPrismaService.user.update.mockResolvedValueOnce({});
      await expect(service.verifyEmailCode("u-otp-1", "999999")).rejects.toThrow(
        "Too many incorrect attempts",
      );
      expect(mockPrismaService.user.update).toHaveBeenLastCalledWith({
        where: { id: "u-otp-1" },
        data: {
          emailVerificationToken: null,
          emailVerificationExpiresAt: null,
        },
      });

      // Expired code rejected
      mockPrismaService.user.findUnique.mockResolvedValueOnce({
        id: "u-otp-1",
        email: "otp@example.com",
        emailVerified: false,
        accountStatus: AccountStatus.UNVERIFIED,
        emailVerificationToken: `otp:0:${storedHash}`,
        emailVerificationExpiresAt: past,
      });
      await expect(service.verifyEmailCode("u-otp-1", "123456")).rejects.toThrow(
        BadRequestException,
      );

      // Link token hash rejected by OTP endpoint
      mockPrismaService.user.findUnique.mockResolvedValueOnce({
        id: "u-otp-1",
        email: "otp@example.com",
        emailVerified: false,
        accountStatus: AccountStatus.UNVERIFIED,
        emailVerificationToken: hashToken("long-link-token"),
        emailVerificationExpiresAt: future,
      });
      await expect(service.verifyEmailCode("u-otp-1", "123456")).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  // ─────────────────────────────────────────────
  // validateUser & VerifiedEmailGuard (D5)
  // ─────────────────────────────────────────────
  describe("validateUser & VerifiedEmailGuard", () => {
    it("should return sanitized user for ACTIVE and UNVERIFIED users", async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        id: "1",
        email: "test@example.com",
        passwordHash: "SECRET",
        accountStatus: AccountStatus.UNVERIFIED,
        emailVerified: false,
      });
      const user = await service.validateUser("1");
      expect(user).not.toBeNull();
      expect(user).not.toHaveProperty("passwordHash");
    });

    it("should return null for missing, SUSPENDED, or DISABLED user", async () => {
      mockPrismaService.user.findUnique.mockResolvedValueOnce(null);
      expect(await service.validateUser("none")).toBeNull();

      mockPrismaService.user.findUnique.mockResolvedValueOnce({
        id: "1",
        accountStatus: AccountStatus.SUSPENDED,
      });
      expect(await service.validateUser("1")).toBeNull();

      mockPrismaService.user.findUnique.mockResolvedValueOnce({
        id: "1",
        accountStatus: AccountStatus.DISABLED,
      });
      expect(await service.validateUser("1")).toBeNull();
    });

    it("VerifiedEmailGuard should block UNVERIFIED users with 403 EMAIL_NOT_VERIFIED", () => {
      const guard = new VerifiedEmailGuard();
      const ctx: any = {
        switchToHttp: () => ({
          getRequest: () => ({
            user: {
              id: "u1",
              emailVerified: false,
              accountStatus: AccountStatus.UNVERIFIED,
            },
          }),
        }),
      };

      expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    });

    it("VerifiedEmailGuard should allow verified ACTIVE users", () => {
      const guard = new VerifiedEmailGuard();
      const ctx: any = {
        switchToHttp: () => ({
          getRequest: () => ({
            user: {
              id: "u1",
              emailVerified: true,
              accountStatus: AccountStatus.ACTIVE,
            },
          }),
        }),
      };

      expect(guard.canActivate(ctx)).toBe(true);
    });
  });

  // ─────────────────────────────────────────────
  // Utilities & Password Policy
  // ─────────────────────────────────────────────
  describe("crypto helpers, cookie flags & password validator", () => {
    it("should configure SameSite=Lax, HttpOnly, and env-appropriate Secure flag", () => {
      expect(accessTokenCookieOptions("production")).toMatchObject({
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/",
      });
      expect(accessTokenCookieOptions("development")).toMatchObject({
        httpOnly: true,
        secure: false,
        sameSite: "lax",
      });
      expect(refreshTokenCookieOptions("production")).toMatchObject({
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/api/auth/refresh",
      });
    });

    it("should compare tokens in constant time with safeEqual", () => {
      expect(safeEqual("abcd", "abcd")).toBe(true);
      expect(safeEqual("abcd", "abce")).toBe(false);
      expect(safeEqual("abcd", "abc")).toBe(false);
    });

    it("should accept common special chars including # and - and reject spaces", () => {
      expect(validatePasswordStrength("Test123!@#")).toBe(true);
      expect(validatePasswordStrength("My-Pass_2026")).toBe(true);
      expect(validatePasswordStrength("Weak pass1!")).toBe(false);
      expect(validatePasswordStrength("PASSWORD!!!")).toBe(false);
    });
  });

  // ─────────────────────────────────────────────
  // Disabled Email Provider & Google Callback
  // ─────────────────────────────────────────────
  describe("optional email disabled mode & Google OAuth callback", () => {
    it("handles register, resendVerification, and forgotPassword honestly when email is disabled", async () => {
      mockEmailService.isConfigured.mockReturnValue(false);
      mockPrismaService.user.findUnique.mockResolvedValue(null);
      mockPrismaService.user.create.mockImplementation(({ data }: any) =>
        Promise.resolve({
          id: "u-no-mail",
          ...data,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      );
      (bcrypt.hash as jest.Mock).mockResolvedValue("hashedPassword");

      const reg = await service.register({
        email: "nomail@example.com",
        password: "Password123!",
        firstName: "No",
        lastName: "Mail",
      });
      expect(reg.emailSent).toBe(false);
      expect(reg.emailProviderConfigured).toBe(false);
      expect(reg.user.emailVerified).toBe(false);
      expect(mockEmailService.sendVerificationEmail).not.toHaveBeenCalled();

      await expect(
        service.resendVerificationEmail("nomail@example.com"),
      ).rejects.toThrow(ServiceUnavailableException);

      mockPrismaService.user.findUnique.mockClear();
      await expect(
        service.forgotPassword({ email: "nomail@example.com" }),
      ).rejects.toThrow(ServiceUnavailableException);
      expect(mockPrismaService.user.findUnique).not.toHaveBeenCalled();

      mockEmailService.isConfigured.mockReturnValue(true);
    });

    it("redirects cleanly on cancelled Google consent, missing user, and successful login without double slashes", async () => {
      const testSecret = "a-very-strong-test-secret-with-at-least-32-chars";
      const stateKey = deriveOAuthStateKey(testSecret);
      const cfg: any = {
        get: jest.fn((key: string, def?: any) => {
          if (key === "FRONTEND_URL") return "https://app.meetora.example///";
          if (key === "NODE_ENV") return "production";
          if (key === "OAUTH_STATE_SECRET") return undefined;
          return def;
        }),
        getOrThrow: jest.fn((key: string) => {
          if (key === "JWT_SECRET") return testSecret;
          throw new Error(`Missing ${key}`);
        }),
      };
      const controller = new AuthController(service, cfg);
      const makeRes = () => ({
        cookie: jest.fn(),
        clearCookie: jest.fn(),
        redirect: jest.fn(),
      });
      const makeState = () => issueOAuthState(undefined, stateKey);

      // Cancelled consent
      const cancelRes = makeRes();
      await controller.googleAuthCallback(
        {
          query: { error: "access_denied" },
          cookies: {},
          headers: {},
        } as any,
        cancelRes as any,
      );
      expect(cancelRes.clearCookie).toHaveBeenCalledWith(
        OAUTH_LINK_INTENT_COOKIE,
        expect.any(Object),
      );
      expect(cancelRes.redirect).toHaveBeenCalledWith(
        "https://app.meetora.example/auth/sign-in?error=oauth_cancelled",
      );

      // Missing state cookie redirects with oauth_state_invalid
      const missingCookieRes = makeRes();
      await controller.googleAuthCallback(
        {
          query: { state: "some-state" },
          cookies: {},
          headers: {},
        } as any,
        missingCookieRes as any,
      );
      expect(missingCookieRes.redirect).toHaveBeenCalledWith(
        "https://app.meetora.example/auth/sign-in?error=oauth_state_invalid",
      );

      // Invalid state during link flow redirects back to security settings
      const linkInvalidRes = makeRes();
      await controller.googleAuthCallback(
        {
          query: { state: "bad-state" },
          cookies: { [OAUTH_LINK_INTENT_COOKIE]: "intent-token" },
          headers: {},
        } as any,
        linkInvalidRes as any,
      );
      expect(linkInvalidRes.redirect).toHaveBeenCalledWith(
        "https://app.meetora.example/settings?tab=security&error=oauth_state_invalid",
      );

      // Missing user after state check
      const missingUserRes = makeRes();
      const s1 = makeState();
      await controller.googleAuthCallback(
        {
          query: { state: s1.state },
          cookies: { [OAUTH_STATE_COOKIE]: s1.cookieValue },
          headers: {},
          user: undefined,
        } as any,
        missingUserRes as any,
      );
      expect(missingUserRes.redirect).toHaveBeenCalledWith(
        "https://app.meetora.example/auth/sign-in?error=oauth_failed",
      );

      // Existing account conflict
      jest
        .spyOn(service, "googleLogin")
        .mockRejectedValueOnce(
          new ConflictException("account_exists_link_required"),
        );
      const conflictRes = makeRes();
      const s2 = makeState();
      await controller.googleAuthCallback(
        {
          query: { state: s2.state },
          cookies: { [OAUTH_STATE_COOKIE]: s2.cookieValue },
          headers: {},
          user: { providerId: "g-1", email: "a@example.com", emailVerified: true },
        } as any,
        conflictRes as any,
      );
      expect(conflictRes.redirect).toHaveBeenCalledWith(
        "https://app.meetora.example/auth/sign-in?error=account_exists_link_required",
      );

      // Successful login redirects without double slashes and sets cookies
      jest.spyOn(service, "googleLogin").mockResolvedValueOnce({
        accessToken: "jwt-access",
        refreshToken: "raw-refresh",
        sessionId: "sid-1",
        user: { id: "u-1" } as any,
      });
      const okRes = makeRes();
      const s3 = makeState();
      await controller.googleAuthCallback(
        {
          query: { state: s3.state },
          cookies: { [OAUTH_STATE_COOKIE]: s3.cookieValue },
          headers: { "user-agent": "jest" },
          user: { providerId: "g-2", email: "new@example.com", emailVerified: true },
        } as any,
        okRes as any,
      );
      expect(okRes.cookie).toHaveBeenCalledTimes(3);
      expect(okRes.redirect).toHaveBeenCalledWith(
        "https://app.meetora.example/dashboard?google_login=success",
      );

      // Capabilities endpoint reflects real email delivery state
      mockEmailService.isConfigured.mockReturnValue(false);
      expect(controller.getCapabilities()).toEqual({
        emailDeliveryConfigured: false,
      });
      mockEmailService.isConfigured.mockReturnValue(true);
      expect(controller.getCapabilities()).toEqual({
        emailDeliveryConfigured: true,
      });
    });

    it("validates signed OAuth state for success, missing, invalid, tampered, expired, replayed, and concurrent flows", () => {
      const key = deriveOAuthStateKey("super-secret-oauth-test-key-32-chars!!");
      const t0 = 1_700_000_000_000;

      // Successful single-use issue & consume
      const first = issueOAuthState(undefined, key, t0, 600_000);
      const ok = consumeOAuthState(first.cookieValue, first.state, key, t0 + 1_000);
      expect(ok).toMatchObject({
        valid: true,
        reason: "ok",
        nextCookieValue: null,
        shouldClearCookie: true,
        remainingCount: 0,
      });

      // Missing state query param
      expect(consumeOAuthState(first.cookieValue, "", key, t0 + 1_000)).toMatchObject({
        valid: false,
        reason: "missing_query_state",
      });

      // Missing state cookie
      expect(consumeOAuthState(undefined, first.state, key, t0 + 1_000)).toMatchObject({
        valid: false,
        reason: "missing_state_cookie",
      });

      // Tampered cookie signature
      const tampered = `${first.cookieValue}x`;
      expect(consumeOAuthState(tampered, first.state, key, t0 + 1_000)).toMatchObject({
        valid: false,
        reason: "invalid_cookie_signature",
        shouldClearCookie: true,
      });

      // Malformed cookie value
      expect(consumeOAuthState("not-a-signed-cookie", first.state, key, t0 + 1_000)).toMatchObject({
        valid: false,
        reason: "malformed_state_cookie",
        shouldClearCookie: true,
      });

      // Invalid / mismatched state does NOT wipe other active state
      const mismatch = consumeOAuthState(first.cookieValue, "wrong-state", key, t0 + 1_000);
      expect(mismatch).toMatchObject({
        valid: false,
        reason: "state_not_found_or_replayed",
        shouldClearCookie: false,
        remainingCount: 1,
      });

      // Expired state rejected and pruned
      expect(consumeOAuthState(first.cookieValue, first.state, key, t0 + 600_001)).toMatchObject({
        valid: false,
        reason: "state_expired",
        shouldClearCookie: true,
        remainingCount: 0,
      });

      // Multiple concurrent tabs: completing tab 1 preserves tabs 2 and 3; replay of tab 1 fails
      const tab1 = issueOAuthState(undefined, key, t0, 600_000);
      const tab2 = issueOAuthState(tab1.cookieValue, key, t0 + 100, 600_000);
      const tab3 = issueOAuthState(tab2.cookieValue, key, t0 + 200, 600_000);
      expect(tab3.activeCount).toBe(3);

      const afterTab1 = consumeOAuthState(tab3.cookieValue, tab1.state, key, t0 + 500);
      expect(afterTab1.valid).toBe(true);
      expect(afterTab1.remainingCount).toBe(2);
      expect(afterTab1.shouldClearCookie).toBe(false);
      expect(afterTab1.nextCookieValue).toBeTruthy();

      // Replaying tab 1 against updated cookie fails while leaving tabs 2 & 3 intact
      const replayTab1 = consumeOAuthState(afterTab1.nextCookieValue!, tab1.state, key, t0 + 600);
      expect(replayTab1.valid).toBe(false);
      expect(replayTab1.reason).toBe("state_not_found_or_replayed");
      expect(replayTab1.remainingCount).toBe(2);

      // Tab 3 still succeeds
      const afterTab3 = consumeOAuthState(afterTab1.nextCookieValue!, tab3.state, key, t0 + 700);
      expect(afterTab3.valid).toBe(true);
      expect(afterTab3.remainingCount).toBe(1);

      // Overflow cap keeps only MAX_OAUTH_STATE_ENTRIES most recent states
      let rollingCookie: string | undefined;
      const issuedStates: string[] = [];
      for (let i = 0; i < MAX_OAUTH_STATE_ENTRIES + 2; i += 1) {
        const issued = issueOAuthState(rollingCookie, key, t0 + i, 600_000);
        rollingCookie = issued.cookieValue;
        issuedStates.push(issued.state);
        expect(issued.activeCount).toBeLessThanOrEqual(MAX_OAUTH_STATE_ENTRIES);
      }
      // Oldest evicted state is rejected, newest still succeeds
      expect(consumeOAuthState(rollingCookie, issuedStates[0], key, t0 + 100)).toMatchObject({
        valid: false,
        reason: "state_not_found_or_replayed",
      });
      expect(
        consumeOAuthState(rollingCookie, issuedStates[issuedStates.length - 1], key, t0 + 100).valid,
      ).toBe(true);
    });

    it("GoogleAuthGuard sets SameSite=Lax cookie on initiate and rejects invalid state before calling Passport token exchange", async () => {
      const prevSameSite = process.env.COOKIE_SAME_SITE;
      process.env.COOKIE_SAME_SITE = "none";
      try {
        const cfg: any = {
          get: jest.fn((key: string, def?: any) => {
            if (key === "NODE_ENV") return "production";
            if (key === "OAUTH_STATE_SECRET") return undefined;
            return def;
          }),
          getOrThrow: jest.fn((key: string) => {
            if (key === "JWT_SECRET") return "guard-test-secret-with-at-least-32-chars";
            throw new Error(`Missing ${key}`);
          }),
        };
        const guard = new GoogleAuthGuard(cfg);

        // Initiation always uses SameSite=Lax even when COOKIE_SAME_SITE=none
        const initRes = { cookie: jest.fn(), clearCookie: jest.fn() };
        const initCtx: any = {
          switchToHttp: () => ({
            getRequest: () => ({
              path: "/api/auth/google",
              cookies: {},
              headers: { "x-forwarded-proto": "https" },
              secure: true,
            }),
            getResponse: () => initRes,
          }),
        };
        const opts = guard.getAuthenticateOptions(initCtx);
        expect(typeof opts.state).toBe("string");
        expect(opts.state!.length).toBeGreaterThanOrEqual(32);
        expect(initRes.cookie).toHaveBeenCalledWith(
          OAUTH_STATE_COOKIE,
          expect.any(String),
          expect.objectContaining({
            httpOnly: true,
            secure: true,
            sameSite: "lax",
            path: "/api/auth/google",
          }),
        );
        expect(oauthStateCookieOptions("production").sameSite).toBe("lax");
        expect(oauthLinkIntentCookieOptions("production").sameSite).toBe("none");

        // Callback with missing cookie must NOT call super.canActivate (Google token exchange)
        const superProto = Object.getPrototypeOf(GoogleAuthGuard.prototype);
        const superSpy = jest
          .spyOn(superProto, "canActivate")
          .mockResolvedValue(true);

        const badReq: any = {
          path: "/api/auth/google/callback",
          query: { state: opts.state, code: "auth-code" },
          cookies: {},
          headers: { "x-forwarded-proto": "https" },
          secure: true,
        };
        const badRes = { cookie: jest.fn(), clearCookie: jest.fn() };
        const badCtx: any = {
          switchToHttp: () => ({
            getRequest: () => badReq,
            getResponse: () => badRes,
          }),
        };
        const allowed = await guard.canActivate(badCtx);
        expect(allowed).toBe(true);
        expect(badReq.oauthStateValidated).toBe(false);
        expect(badReq.oauthStateReason).toBe("missing_state_cookie");
        expect(superSpy).not.toHaveBeenCalled();

        // Callback with valid state consumes it and proceeds to super.canActivate
        const setCookieVal = initRes.cookie.mock.calls[0][1];
        const goodReq: any = {
          path: "/api/auth/google/callback",
          query: { state: opts.state, code: "auth-code" },
          cookies: { [OAUTH_STATE_COOKIE]: setCookieVal },
          headers: { "x-forwarded-proto": "https" },
          secure: true,
        };
        const goodRes = { cookie: jest.fn(), clearCookie: jest.fn() };
        const goodCtx: any = {
          switchToHttp: () => ({
            getRequest: () => goodReq,
            getResponse: () => goodRes,
          }),
        };
        await guard.canActivate(goodCtx);
        expect(goodReq.oauthStateValidated).toBe(true);
        expect(goodReq.oauthStateReason).toBe("ok");
        expect(goodRes.clearCookie).toHaveBeenCalledWith(
          OAUTH_STATE_COOKIE,
          expect.objectContaining({ sameSite: "lax", secure: true }),
        );
        expect(superSpy).toHaveBeenCalledTimes(1);

        superSpy.mockRestore();
      } finally {
        if (prevSameSite === undefined) delete process.env.COOKIE_SAME_SITE;
        else process.env.COOKIE_SAME_SITE = prevSameSite;
      }
    });
  });
});
