import {
  BadRequestException,
  ForbiddenException,
  HttpStatus,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

function createConfig(values: Record<string, any>): ConfigService {
  return {
    get: jest.fn((key: string, defaultValue?: any) =>
      Object.prototype.hasOwnProperty.call(values, key)
        ? values[key]
        : defaultValue,
    ),
  } as unknown as ConfigService;
}
import * as nodemailer from "nodemailer";
import { createSecurityHeadersMiddleware } from "./middleware/security-headers.middleware";
import { createCsrfMiddleware } from "./middleware/csrf.middleware";
import {
  escapeHtml,
  sanitizeExternalUrl,
  stripQueryString,
} from "./utils/security.util";
import { AllExceptionsFilter } from "./filters/http-exception.filter";
import { EmailService } from "../email/email.service";
import { HealthController } from "../health/health.controller";
import { UsersService } from "../users/users.service";
import { SearchService } from "../search/search.service";
import {
  ACCESS_TOKEN_COOKIE,
  CSRF_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
} from "../auth/utils/cookie.util";
import { AuthController } from "../auth/auth.controller";

function createMockRes() {
  const headers: Record<string, string> = {};
  const removedHeaders: string[] = [];
  const res: any = {
    statusCode: 200,
    body: undefined,
    clearedCookies: [] as Array<{ name: string; options: any }>,
    setCookies: [] as Array<{ name: string; value: string; options: any }>,
    setHeader(key: string, value: string) {
      headers[key.toLowerCase()] = value;
      return res;
    },
    getHeader(key: string) {
      return headers[key.toLowerCase()];
    },
    removeHeader(key: string) {
      removedHeaders.push(key.toLowerCase());
      delete headers[key.toLowerCase()];
      return res;
    },
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(payload: any) {
      res.body = payload;
      return res;
    },
    cookie(name: string, value: string, options: any) {
      res.setCookies.push({ name, value, options });
      return res;
    },
    clearCookie(name: string, options: any) {
      res.clearedCookies.push({ name, options });
      return res;
    },
    _headers: headers,
    _removedHeaders: removedHeaders,
  };
  return res;
}

describe("Backend Security Hardening", () => {
  describe("security.util", () => {
    it("escapes HTML special characters", () => {
      expect(escapeHtml(`<script>alert("x"&'y')</script>`)).toBe(
        "&lt;script&gt;alert(&quot;x&quot;&amp;&#39;y&#39;)&lt;/script&gt;",
      );
      expect(escapeHtml(null)).toBe("");
      expect(escapeHtml(undefined)).toBe("");
    });

    it("sanitizes external URLs and blocks dangerous schemes", () => {
      expect(sanitizeExternalUrl("javascript:alert(1)")).toBeNull();
      expect(sanitizeExternalUrl("JAVASCRIPT:alert(1)")).toBeNull();
      expect(sanitizeExternalUrl("data:text/html,<script>x</script>")).toBeNull();
      expect(sanitizeExternalUrl("vbscript:msgbox(1)")).toBeNull();
      expect(sanitizeExternalUrl("file:///etc/passwd")).toBeNull();
      expect(sanitizeExternalUrl("")).toBeNull();
      expect(sanitizeExternalUrl("   ")).toBeNull();
      expect(sanitizeExternalUrl("https://app.meetora.com/room/123")).toBe(
        "https://app.meetora.com/room/123",
      );
      expect(sanitizeExternalUrl("http://localhost:3002/room/123")).toBe(
        "http://localhost:3002/room/123",
      );
      expect(sanitizeExternalUrl("meet.example.com/abc")).toBe(
        "https://meet.example.com/abc",
      );
    });

    it("strips query strings from URLs", () => {
      expect(
        stripQueryString("/api/auth/verify-email?token=secret123&foo=bar"),
      ).toBe("/api/auth/verify-email");
      expect(stripQueryString("/api/meetings")).toBe("/api/meetings");
      expect(stripQueryString(undefined)).toBe("");
    });
  });

  describe("createSecurityHeadersMiddleware", () => {
    it("sets strict security headers and HSTS in production", () => {
      const mw = createSecurityHeadersMiddleware(true);
      const res = createMockRes();
      const next = jest.fn();

      mw({} as any, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(res._removedHeaders).toContain("x-powered-by");
      expect(res.getHeader("x-content-type-options")).toBe("nosniff");
      expect(res.getHeader("x-frame-options")).toBe("DENY");
      expect(res.getHeader("x-xss-protection")).toBe("0");
      expect(res.getHeader("referrer-policy")).toBe(
        "strict-origin-when-cross-origin",
      );
      expect(res.getHeader("content-security-policy")).toBe(
        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
      );
      expect(res.getHeader("strict-transport-security")).toContain(
        "max-age=31536000",
      );
    });

    it("omits HSTS in development while keeping base headers", () => {
      const mw = createSecurityHeadersMiddleware(false);
      const res = createMockRes();
      const next = jest.fn();

      mw({} as any, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(res.getHeader("x-content-type-options")).toBe("nosniff");
      expect(res.getHeader("strict-transport-security")).toBeUndefined();
    });
  });

  describe("createCsrfMiddleware", () => {
    const prodOrigin = "https://app.meetora.com";
    const prodMw = createCsrfMiddleware([prodOrigin], true);
    const devMw = createCsrfMiddleware(["http://localhost:3002"], false);

    it("allows safe methods without Origin or CSRF token", () => {
      const res = createMockRes();
      const next = jest.fn();
      prodMw(
        { method: "GET", headers: {}, originalUrl: "/api/meetings" } as any,
        res,
        next,
      );
      expect(next).toHaveBeenCalledTimes(1);
    });

    it("rejects forbidden Origin in production even on exempt auth routes", () => {
      const res = createMockRes();
      const next = jest.fn();
      prodMw(
        {
          method: "POST",
          headers: { origin: "https://evil.example" },
          originalUrl: "/api/auth/login",
          cookies: {},
        } as any,
        res,
        next,
      );
      expect(next).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(403);
      expect(res.body.message).toEqual(["Forbidden origin"]);
    });

    it("allows exempt auth entry route with valid Origin and no CSRF token", () => {
      const res = createMockRes();
      const next = jest.fn();
      prodMw(
        {
          method: "POST",
          headers: { origin: prodOrigin },
          originalUrl: "/api/auth/login?next=/dashboard",
          cookies: {},
        } as any,
        res,
        next,
      );
      expect(next).toHaveBeenCalledTimes(1);
    });

    it("rejects cookie-authenticated mutation missing Origin in production", () => {
      const res = createMockRes();
      const next = jest.fn();
      prodMw(
        {
          method: "POST",
          headers: { "x-csrf-token": "tok123" },
          originalUrl: "/api/meetings",
          cookies: {
            [ACCESS_TOKEN_COOKIE]: "jwt",
            [CSRF_TOKEN_COOKIE]: "tok123",
          },
        } as any,
        res,
        next,
      );
      expect(next).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(403);
      expect(res.body.message).toEqual(["Missing Origin header"]);
    });

    it("rejects cookie-authenticated mutation with missing or mismatched X-CSRF-Token", () => {
      for (const headerVal of [undefined, "wrong-token"]) {
        const res = createMockRes();
        const next = jest.fn();
        prodMw(
          {
            method: "DELETE",
            headers: {
              origin: prodOrigin,
              ...(headerVal ? { "x-csrf-token": headerVal } : {}),
            },
            originalUrl: "/api/meetings/123",
            cookies: {
              [ACCESS_TOKEN_COOKIE]: "jwt",
              [CSRF_TOKEN_COOKIE]: "expected-token",
            },
          } as any,
          res,
          next,
        );
        expect(next).not.toHaveBeenCalled();
        expect(res.statusCode).toBe(403);
        expect(res.body.message).toEqual(["Invalid CSRF token"]);
      }
    });

    it("allows cookie-authenticated mutation with matching Origin and X-CSRF-Token", () => {
      const res = createMockRes();
      const next = jest.fn();
      prodMw(
        {
          method: "POST",
          headers: {
            origin: prodOrigin,
            "x-csrf-token": "matching-csrf-token",
          },
          originalUrl: "/api/meetings",
          cookies: {
            [ACCESS_TOKEN_COOKIE]: "jwt",
            [CSRF_TOKEN_COOKIE]: "matching-csrf-token",
          },
        } as any,
        res,
        next,
      );
      expect(next).toHaveBeenCalledTimes(1);
    });

    it("in development, allows cookie auth without csrf_token cookie but enforces when present", () => {
      const next1 = jest.fn();
      devMw(
        {
          method: "POST",
          headers: { origin: "http://localhost:3002" },
          originalUrl: "/api/meetings",
          cookies: { [ACCESS_TOKEN_COOKIE]: "jwt" },
        } as any,
        createMockRes(),
        next1,
      );
      expect(next1).toHaveBeenCalledTimes(1);

      const res2 = createMockRes();
      const next2 = jest.fn();
      devMw(
        {
          method: "POST",
          headers: { origin: "http://localhost:3002" },
          originalUrl: "/api/meetings",
          cookies: {
            [ACCESS_TOKEN_COOKIE]: "jwt",
            [CSRF_TOKEN_COOKIE]: "dev-token",
          },
        } as any,
        res2,
        next2,
      );
      expect(next2).not.toHaveBeenCalled();
      expect(res2.statusCode).toBe(403);
    });
  });

  describe("AllExceptionsFilter", () => {
    const originalEnv = process.env.NODE_ENV;
    let consoleErrorSpy: jest.SpyInstance;

    beforeEach(() => {
      consoleErrorSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
    });

    afterEach(() => {
      process.env.NODE_ENV = originalEnv;
      consoleErrorSpy.mockRestore();
    });

    function runFilter(exception: unknown, url: string) {
      const res = createMockRes();
      const host: any = {
        switchToHttp: () => ({
          getResponse: () => res,
          getRequest: () => ({ originalUrl: url, url, method: "GET" }),
        }),
      };
      new AllExceptionsFilter().catch(exception, host);
      return res;
    }

    it("hides internal 5xx error details and stack in production and strips query strings", () => {
      process.env.NODE_ENV = "production";
      const res = runFilter(
        new Error("SELECT * FROM users WHERE secret='abc'"),
        "/api/auth/verify-email?token=sensitive",
      );

      expect(res.statusCode).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
      expect(res.body.message).toEqual(["Internal server error"]);
      expect(res.body.stack).toBeUndefined();
      expect(res.body.path).toBe("/api/auth/verify-email");
      expect(JSON.stringify(consoleErrorSpy.mock.calls)).not.toContain(
        "sensitive",
      );
      expect(JSON.stringify(consoleErrorSpy.mock.calls)).not.toContain(
        "secret='abc'",
      );
    });

    it("never exposes Prisma invocation details or server paths even in development", () => {
      process.env.NODE_ENV = "development";
      const prismaErr = new Error(
        "Invalid `this.prisma.loginAttempt.findFirst()` invocation in /opt/render/project/src/backend/dist/src/auth/auth.service.js:638:60 The table `public.login_attempts` does not exist in the current database.",
      );
      prismaErr.name = "PrismaClientKnownRequestError";
      const res = runFilter(prismaErr, "/api/auth/login");

      expect(res.statusCode).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
      expect(res.body.message).toEqual(["Internal server error"]);
      expect(res.body.stack).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toContain("login_attempts");
      expect(JSON.stringify(res.body)).not.toContain("/opt/render/");
    });

    it("preserves custom error code on HttpException", () => {
      process.env.NODE_ENV = "production";
      const res = runFilter(
        new ForbiddenException({
          code: "EMAIL_NOT_VERIFIED",
          message: "Please verify your email",
        }),
        "/api/meetings",
      );

      expect(res.statusCode).toBe(403);
      expect(res.body.code).toBe("EMAIL_NOT_VERIFIED");
      expect(res.body.message).toEqual(["Please verify your email"]);
      expect(res.body.stack).toBeUndefined();
    });
  });

  describe("EmailService", () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it("allows EMAIL_PROVIDER=console in development and redacts tokens from preview logs", async () => {
      const logSpy = jest.spyOn(Logger.prototype, "log").mockImplementation();
      const config = createConfig({
        NODE_ENV: "development",
        EMAIL_PROVIDER: "console",
        FRONTEND_URL: "http://localhost:3002",
      });

      const service = new EmailService(config);
      await service.sendVerificationEmail("dev@example.com", "dev-secret-token-123");

      expect(logSpy).toHaveBeenCalledTimes(1);
      const logged = String(logSpy.mock.calls[0][0]);
      expect(logged).toContain("[console email]");
      expect(logged).toContain("token=[REDACTED]");
      expect(logged).not.toContain("dev-secret-token-123");
    });

    it("rejects EMAIL_PROVIDER=console in production", () => {
      const config = createConfig({
        NODE_ENV: "production",
        EMAIL_PROVIDER: "console",
      });
      expect(() => new EmailService(config)).toThrow(
        "EMAIL_PROVIDER=console is not allowed in production",
      );
    });

    it("uses implicit TLS (secure: true) on SMTP port 465", () => {
      const createTransportSpy = jest
        .spyOn(nodemailer, "createTransport")
        .mockReturnValue({ sendMail: jest.fn() } as any);

      const config = createConfig({
        NODE_ENV: "production",
        EMAIL_PROVIDER: "smtp",
        SMTP_HOST: "smtp.example.com",
        SMTP_PORT: "465",
        SMTP_USER: "user",
        SMTP_PASSWORD: "password",
      });

      new EmailService(config);

      expect(createTransportSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          port: 465,
          secure: true,
          requireTLS: false,
        }),
      );
    });

    it("enforces requireTLS in production on SMTP port 587", () => {
      const createTransportSpy = jest
        .spyOn(nodemailer, "createTransport")
        .mockReturnValue({ sendMail: jest.fn() } as any);

      const config = createConfig({
        NODE_ENV: "production",
        EMAIL_PROVIDER: "smtp",
        SMTP_HOST: "smtp.example.com",
        SMTP_PORT: 587,
        SMTP_USER: "user",
        SMTP_PASSWORD: "password",
      });

      new EmailService(config);

      expect(createTransportSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          port: 587,
          secure: false,
          requireTLS: true,
        }),
      );
    });

    it("escapes HTML, strips subject CRLF, blocks javascript: meetingLink, and sends text fallback", async () => {
      const sendMail = jest.fn().mockResolvedValue({ messageId: "1" });
      jest
        .spyOn(nodemailer, "createTransport")
        .mockReturnValue({ sendMail } as any);

      const config = createConfig({
        NODE_ENV: "test",
        EMAIL_PROVIDER: "smtp",
        SMTP_HOST: "smtp.example.com",
        SMTP_PORT: 587,
        FRONTEND_URL: "https://app.meetora.com/",
      });

      const service = new EmailService(config);

      await service.sendMeetingInvitation("invitee@example.com", {
        title: "Q4 Review\r\nBcc: evil@example.com",
        hostName: `<img src=x onerror=alert(1)>`,
        description: `<script>steal()</script>`,
        meetingLink: "javascript:alert(1)",
        startTime: new Date("2026-12-20T10:00:00Z"),
        endTime: new Date("2026-12-20T11:00:00Z"),
      });

      const sent = sendMail.mock.calls[0][0];
      expect(sent.subject).not.toMatch(/[\r\n]/);
      expect(sent.html).not.toContain("<script>");
      expect(sent.html).not.toContain("<img ");
      expect(sent.html).not.toContain("javascript:");
      expect(sent.html).toContain("&lt;script&gt;steal()&lt;/script&gt;");
      expect(sent.html).toContain(
        "&lt;img src=x onerror=alert(1)&gt;",
      );
      expect(sent.text).toContain("https://app.meetora.com/meetings");
    });

    it("encodes workspace invitation token and uses canonical /workspaces/invitations/:token path", async () => {
      const sendMail = jest.fn().mockResolvedValue({ messageId: "2" });
      jest
        .spyOn(nodemailer, "createTransport")
        .mockReturnValue({ sendMail } as any);

      const config = createConfig({
        NODE_ENV: "test",
        EMAIL_PROVIDER: "smtp",
        FRONTEND_URL: "https://app.meetora.com",
      });

      const service = new EmailService(config);
      await service.sendWorkspaceInvitation("member@example.com", {
        workspaceName: "Core <Team>",
        inviterName: "Alice & Bob",
        role: "member",
        token: "tok+/=123",
        expiresAt: new Date("2026-12-27T00:00:00Z"),
      });

      const sent = sendMail.mock.calls[0][0];
      expect(sent.html).toContain(
        "https://app.meetora.com/workspaces/invitations/tok%2B%2F%3D123",
      );
      expect(sent.html).toContain("Core &lt;Team&gt;");
      expect(sent.html).toContain("Alice &amp; Bob");
      expect(sent.text).toContain(
        "https://app.meetora.com/workspaces/invitations/tok%2B%2F%3D123",
      );
    });

    it("rejects unset EMAIL_PROVIDER in production and unsupported providers in any environment", () => {
      const prodUnset = createConfig({
        NODE_ENV: "production",
      });
      expect(() => new EmailService(prodUnset)).toThrow(
        "EMAIL_PROVIDER=console is not allowed in production",
      );

      const invalidDev = createConfig({
        NODE_ENV: "development",
        EMAIL_PROVIDER: "mailgun",
      });
      expect(() => new EmailService(invalidDev)).toThrow(
        'Unsupported EMAIL_PROVIDER "mailgun"',
      );

      const invalidProd = createConfig({
        NODE_ENV: "production",
        EMAIL_PROVIDER: "smpt",
      });
      expect(() => new EmailService(invalidProd)).toThrow(
        'Unsupported EMAIL_PROVIDER "smpt"',
      );
    });

    it("requires RESEND_API_KEY and EMAIL_FROM when EMAIL_PROVIDER=resend", () => {
      const missingKey = createConfig({
        NODE_ENV: "production",
        EMAIL_PROVIDER: "resend",
        EMAIL_FROM: "noreply@meetora.example",
      });
      expect(() => new EmailService(missingKey)).toThrow(
        "RESEND_API_KEY is required when EMAIL_PROVIDER=resend",
      );

      const missingFrom = createConfig({
        NODE_ENV: "production",
        EMAIL_PROVIDER: "resend",
        RESEND_API_KEY: "re_test_key_placeholder",
      });
      expect(() => new EmailService(missingFrom)).toThrow(
        "EMAIL_FROM is required when EMAIL_PROVIDER=resend",
      );

      const invalidFrom = createConfig({
        NODE_ENV: "production",
        EMAIL_PROVIDER: "resend",
        RESEND_API_KEY: "re_test_key_placeholder",
        EMAIL_FROM: "not-an-email",
      });
      expect(() => new EmailService(invalidFrom)).toThrow(
        "EMAIL_FROM must be a valid sender email address",
      );
    });

    it("requires SMTP credentials when EMAIL_PROVIDER=smtp in production", () => {
      const missingSmtp = createConfig({
        NODE_ENV: "production",
        EMAIL_PROVIDER: "smtp",
        SMTP_HOST: "smtp.example.com",
      });
      expect(() => new EmailService(missingSmtp)).toThrow(
        "Missing required SMTP environment variables in production: SMTP_USER, SMTP_PASSWORD",
      );
    });

    it("sends verification and password-reset emails via Resend API without logging keys or tokens", async () => {
      const apiKey = "re_fake_test_secret_value_123";
      const verifyToken = "verify-raw-token-abc";
      const resetToken = "reset-raw-token-xyz";
      const fetchMock = jest
        .spyOn(global, "fetch")
        .mockResolvedValue({
          ok: true,
          json: async () => ({ id: "email_123" }),
        } as Response);
      const logSpy = jest.spyOn(Logger.prototype, "log").mockImplementation();

      const config = createConfig({
        NODE_ENV: "production",
        EMAIL_PROVIDER: "resend",
        RESEND_API_KEY: apiKey,
        EMAIL_FROM: "noreply@meetora.example",
        FRONTEND_URL: "https://app.meetora.example/",
      });

      const service = new EmailService(config);
      await service.sendVerificationEmail("user@example.com", verifyToken);
      await service.sendPasswordResetEmail("user@example.com", resetToken);

      expect(fetchMock).toHaveBeenCalledTimes(2);
      const [verifyUrl, verifyInit] = fetchMock.mock.calls[0];
      expect(verifyUrl).toBe("https://api.resend.com/emails");
      expect(verifyInit?.method).toBe("POST");
      expect((verifyInit?.headers as Record<string, string>).Authorization).toBe(
        `Bearer ${apiKey}`,
      );
      const verifyBody = JSON.parse(String(verifyInit?.body));
      expect(verifyBody.from).toBe('"Meetora" <noreply@meetora.example>');
      expect(verifyBody.to).toEqual(["user@example.com"]);
      expect(verifyBody.subject).toBe("Verify your Meetora account");
      expect(verifyBody.html).toContain(
        `https://app.meetora.example/auth/verify-email?token=${verifyToken}`,
      );

      const [, resetInit] = fetchMock.mock.calls[1];
      const resetBody = JSON.parse(String(resetInit?.body));
      expect(resetBody.subject).toBe("Reset your Meetora password");
      expect(resetBody.text).toContain(
        `https://app.meetora.example/auth/reset-password?token=${resetToken}`,
      );

      const combinedLogs = logSpy.mock.calls.flat().join(" ");
      expect(combinedLogs).not.toContain(apiKey);
      expect(combinedLogs).not.toContain(verifyToken);
      expect(combinedLogs).not.toContain(resetToken);
    });

    it("throws sanitized error on Resend API rejection and network failure without leaking secrets", async () => {
      const apiKey = "re_fake_test_secret_value_999";
      const logErrorSpy = jest
        .spyOn(Logger.prototype, "error")
        .mockImplementation();

      const config = createConfig({
        NODE_ENV: "production",
        EMAIL_PROVIDER: "resend",
        RESEND_API_KEY: apiKey,
        EMAIL_FROM: "noreply@meetora.example",
        FRONTEND_URL: "https://app.meetora.example",
      });
      const service = new EmailService(config);

      jest.spyOn(global, "fetch").mockResolvedValueOnce({
        ok: false,
        status: 403,
        statusText: "Forbidden",
        json: async () => ({
          message: `Invalid key ${apiKey}`,
        }),
      } as Response);

      await expect(
        service.sendVerificationEmail("user@example.com", "secret-tok-1"),
      ).rejects.toThrow("Resend email delivery failed (HTTP 403): Invalid key [REDACTED]");

      jest
        .spyOn(global, "fetch")
        .mockRejectedValueOnce(new Error(`timeout with ${apiKey} and ?token=secret-tok-2`));

      await expect(
        service.sendPasswordResetEmail("user@example.com", "secret-tok-2"),
      ).rejects.toThrow("Failed to send email via Resend: timeout with [REDACTED] and ?token=[REDACTED]");

      const combinedErrors = logErrorSpy.mock.calls.flat().join(" ");
      expect(combinedErrors).not.toContain(apiKey);
      expect(combinedErrors).not.toContain("secret-tok-1");
      expect(combinedErrors).not.toContain("secret-tok-2");
    });
  });

  describe("HealthController", () => {
    it("returns ok when database responds", async () => {
      const prisma = { $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]) };
      const controller = new HealthController(prisma as any);
      const res = await controller.check();
      expect(res.status).toBe("ok");
      expect(res.database).toBe("connected");
    });

    it("throws 503 when database query fails", async () => {
      const prisma = {
        $queryRaw: jest.fn().mockRejectedValue(new Error("DB down")),
      };
      const controller = new HealthController(prisma as any);
      await expect(controller.check()).rejects.toThrow(
        ServiceUnavailableException,
      );
    });
  });

  describe("UsersService.sanitizeUser", () => {
    it("strips sensitive internal fields from user profile", async () => {
      const prisma = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: "u1",
            email: "alice@example.com",
            firstName: "Alice",
            lastName: "Smith",
            passwordHash: "$2b$10$hash",
            passwordResetToken: "reset-hash",
            passwordResetExpiresAt: new Date(),
            emailVerificationToken: "verify-hash",
            emailVerificationExpiresAt: new Date(),
            googleId: "google-sub-123",
            lockedUntil: new Date(),
          }),
        },
      };
      const config = createConfig({
        FRONTEND_URL: "https://app.meetora.com",
      });
      const service = new UsersService(prisma as any, config);
      const profile = await service.getProfile("u1");

      expect(profile.passwordHash).toBeUndefined();
      expect(profile.passwordResetToken).toBeUndefined();
      expect(profile.emailVerificationToken).toBeUndefined();
      expect(profile.googleId).toBeUndefined();
      expect(profile.lockedUntil).toBeUndefined();
      expect(profile.hasPassword).toBe(true);
      expect(profile.googleLinked).toBe(true);
    });
  });

  describe("SearchService", () => {
    it("returns empty array for short queries and rejects overly long queries", async () => {
      const prisma = {
        meeting: { findMany: jest.fn() },
        workspace: { findMany: jest.fn() },
        user: { findMany: jest.fn() },
      };
      const service = new SearchService(prisma as any);

      expect(await service.search("u1", " a ")).toEqual([]);
      await expect(service.search("u1", "x".repeat(101))).rejects.toThrow(
        BadRequestException,
      );
    });

    it("does not expose coworker email addresses in search results", async () => {
      const prisma = {
        meeting: { findMany: jest.fn().mockResolvedValue([]) },
        workspace: { findMany: jest.fn().mockResolvedValue([]) },
        user: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: "u2",
              firstName: "Bob",
              lastName: "Jones",
              jobTitle: null,
              profileImage: null,
            },
          ]),
        },
      };
      const service = new SearchService(prisma as any);
      const results = await service.search("u1", "Bob");

      expect(results).toHaveLength(1);
      expect(results[0].subtitle).toBe("Workspace member");
      expect(results[0].metadata).toEqual({ profileImage: null });
      const userQuery = prisma.user.findMany.mock.calls[0][0];
      expect(userQuery.select.email).toBeUndefined();
    });
  });

  describe("AuthController CSRF cookie cleanup", () => {
    const mockAuthService: any = {
      revokeAllUserTokens: jest.fn().mockResolvedValue(2),
      changePassword: jest.fn().mockResolvedValue({ message: "Updated" }),
      rotateRefreshToken: jest.fn().mockRejectedValue(new Error("Revoked")),
    };
    const config = createConfig({
      NODE_ENV: "production",
      FRONTEND_URL: "https://app.meetora.com",
    });
    const controller = new AuthController(mockAuthService, config);

    it("clears csrf_token cookie on logoutAll, changePassword, and failed refresh", async () => {
      const resLogoutAll = createMockRes();
      await controller.logoutAll({ id: "u1" }, resLogoutAll);
      expect(resLogoutAll.clearedCookies.map((c: any) => c.name)).toEqual(
        expect.arrayContaining([
          ACCESS_TOKEN_COOKIE,
          REFRESH_TOKEN_COOKIE,
          CSRF_TOKEN_COOKIE,
        ]),
      );

      const resChange = createMockRes();
      await controller.changePassword(
        { id: "u1" },
        { currentPassword: "old", newPassword: "NewPassword123!" } as any,
        resChange,
      );
      expect(resChange.clearedCookies.map((c: any) => c.name)).toEqual(
        expect.arrayContaining([
          ACCESS_TOKEN_COOKIE,
          REFRESH_TOKEN_COOKIE,
          CSRF_TOKEN_COOKIE,
        ]),
      );

      const resRefresh = createMockRes();
      await expect(
        controller.refresh(
          {
            cookies: { [REFRESH_TOKEN_COOKIE]: "bad-token" },
            headers: {},
            ip: "127.0.0.1",
          } as any,
          resRefresh,
        ),
      ).rejects.toThrow("Revoked");
      expect(resRefresh.clearedCookies.map((c: any) => c.name)).toEqual(
        expect.arrayContaining([
          ACCESS_TOKEN_COOKIE,
          REFRESH_TOKEN_COOKIE,
          CSRF_TOKEN_COOKIE,
        ]),
      );
    });
  });
});
