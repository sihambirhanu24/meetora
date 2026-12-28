import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  Body,
  HttpCode,
  HttpStatus,
  UseGuards,
  Res,
  Req,
  UnauthorizedException,
  ConflictException,
  ParseUUIDPipe,
  Logger,
} from "@nestjs/common";
import { Response, Request } from "express";
import { ConfigService } from "@nestjs/config";
import { Throttle } from "@nestjs/throttler";
import { AuthService } from "./auth.service";
import { RegisterDto } from "./dto/register.dto";
import { LoginDto } from "./dto/login.dto";
import { ForgotPasswordDto } from "./dto/forgot-password.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { ChangePasswordDto } from "./dto/change-password.dto";
import { VerifyEmailDto } from "./dto/verify-email.dto";
import { VerifyEmailCodeDto } from "./dto/verify-email-code.dto";
import { ResendVerificationDto } from "./dto/resend-verification.dto";
import { ReauthPasswordDto } from "./dto/reauth-password.dto";
import { JwtAuthGuard } from "./guards/jwt-auth.guard";
import { GoogleAuthGuard } from "./guards/google-auth.guard";
import { CurrentUser } from "./decorators/current-user.decorator";
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  CSRF_TOKEN_COOKIE,
  OAUTH_STATE_COOKIE,
  OAUTH_LINK_INTENT_COOKIE,
  OAUTH_LINK_MAX_AGE_MS,
  accessTokenCookieOptions,
  refreshTokenCookieOptions,
  csrfTokenCookieOptions,
  clearAccessTokenCookieOptions,
  clearRefreshTokenCookieOptions,
  clearCsrfTokenCookieOptions,
  clearOAuthStateCookieOptions,
  clearOAuthLinkIntentCookieOptions,
  oauthStateCookieOptions,
  oauthLinkIntentCookieOptions,
} from "./utils/cookie.util";
import { generateOpaqueToken } from "./utils/token.util";
import {
  deriveOAuthStateKey,
  consumeOAuthState,
  OAuthStateValidationReason,
} from "./utils/oauth-state.util";

@Controller("auth")
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  private getFrontendUrl(): string {
    return this.configService
      .get<string>("FRONTEND_URL", "http://localhost:3002")
      .trim()
      .replace(/\/+$/, "");
  }

  private getNodeEnv(): string {
    return this.configService.get<string>("NODE_ENV", "development");
  }

  private getOAuthStateKey(): Buffer {
    const secret =
      this.configService.get<string>("OAUTH_STATE_SECRET") ||
      this.configService.getOrThrow<string>("JWT_SECRET");
    return deriveOAuthStateKey(secret);
  }

  private clearOAuthLinkIntentCookie(response: Response): void {
    response.clearCookie(
      OAUTH_LINK_INTENT_COOKIE,
      clearOAuthLinkIntentCookieOptions(this.getNodeEnv()),
    );
  }

  private issueCsrfToken(response: Response): string {
    const csrfToken = generateOpaqueToken(32);
    response.cookie(
      CSRF_TOKEN_COOKIE,
      csrfToken,
      csrfTokenCookieOptions(this.getNodeEnv()),
    );
    return csrfToken;
  }

  // ==================== CSRF TOKEN ====================

  @Get("csrf")
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  getCsrfToken(@Res({ passthrough: true }) response: Response) {
    const csrfToken = this.issueCsrfToken(response);
    return { csrfToken };
  }

  @Get("capabilities")
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  getCapabilities() {
    return this.authService.getCapabilities();
  }

  // ==================== GOOGLE OAUTH & EXPLICIT LINKING (D8) ====================

  @Get("google")
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseGuards(GoogleAuthGuard)
  async googleAuth() {
    // GoogleAuthGuard sets CSRF oauth_state cookie and redirects to Google
  }

  @Get("google/callback")
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @UseGuards(GoogleAuthGuard)
  async googleAuthCallback(
    @Req()
    req: Request & {
      user?: any;
      cookies?: Record<string, string>;
      oauthStateValidated?: boolean;
      oauthStateReason?: OAuthStateValidationReason;
    },
    @Res({ passthrough: true }) response: Response,
  ) {
    const frontendUrl = this.getFrontendUrl();
    const env = this.getNodeEnv();

    const queryState =
      typeof req.query?.state === "string" ? req.query.state : "";
    const linkIntent = req.cookies?.[OAUTH_LINK_INTENT_COOKIE] ?? "";

    // Always clear one-time link intent cookie immediately
    this.clearOAuthLinkIntentCookie(response);

    // If GoogleAuthGuard did not already run (e.g., direct controller call in tests),
    // validate and single-use consume oauth_state here as defense-in-depth.
    let stateValid = req.oauthStateValidated;
    let stateReason: OAuthStateValidationReason = req.oauthStateReason ?? "ok";
    if (typeof stateValid !== "boolean") {
      const stateResult = consumeOAuthState(
        req.cookies?.[OAUTH_STATE_COOKIE],
        queryState,
        this.getOAuthStateKey(),
      );
      if (stateResult.nextCookieValue) {
        response.cookie(
          OAUTH_STATE_COOKIE,
          stateResult.nextCookieValue,
          oauthStateCookieOptions(env),
        );
      } else if (stateResult.shouldClearCookie) {
        response.clearCookie(
          OAUTH_STATE_COOKIE,
          clearOAuthStateCookieOptions(env),
        );
      }
      stateValid = stateResult.valid;
      stateReason = stateResult.reason;
    }

    const oauthError =
      typeof req.query?.error === "string" ? req.query.error : "";
    if (oauthError) {
      const allowedQueryErrors = new Set([
        "google_email_unverified",
        "google_email_mismatch",
        "google_missing_provider_id",
      ]);
      const safeCode =
        oauthError === "access_denied"
          ? "oauth_cancelled"
          : allowedQueryErrors.has(oauthError)
            ? oauthError
            : "oauth_failed";
      if (linkIntent) {
        return response.redirect(
          `${frontendUrl}/settings?tab=security&error=${safeCode}`,
        );
      }
      return response.redirect(`${frontendUrl}/auth/sign-in?error=${safeCode}`);
    }

    if (!stateValid) {
      this.logger.warn(
        `OAuth callback state invalid: reason=${stateReason} hasLinkIntent=${Boolean(linkIntent)}`,
      );
      if (linkIntent) {
        return response.redirect(
          `${frontendUrl}/settings?tab=security&error=oauth_state_invalid`,
        );
      }
      return response.redirect(
        `${frontendUrl}/auth/sign-in?error=oauth_state_invalid`,
      );
    }

    if (!req.user) {
      return response.redirect(
        linkIntent
          ? `${frontendUrl}/settings?tab=security&error=oauth_failed`
          : `${frontendUrl}/auth/sign-in?error=oauth_failed`,
      );
    }

    try {
      // Explicit account-linking flow (D8)
      if (linkIntent) {
        await this.authService.completeGoogleLink(linkIntent, req.user);
        return response.redirect(
          `${frontendUrl}/settings?tab=security&google=linked`,
        );
      }

      // Normal sign-in / new Google account registration flow
      const deviceInfo = req.headers["user-agent"] || "Unknown device";
      const ipAddress = req.ip;

      const result = await this.authService.googleLogin(
        req.user,
        deviceInfo,
        ipAddress,
      );

      response.cookie(
        ACCESS_TOKEN_COOKIE,
        result.accessToken,
        accessTokenCookieOptions(env),
      );
      response.cookie(
        REFRESH_TOKEN_COOKIE,
        result.refreshToken,
        refreshTokenCookieOptions(env),
      );
      this.issueCsrfToken(response);

      return response.redirect(`${frontendUrl}/dashboard?google_login=success`);
    } catch (error: any) {
      let safeCode = "oauth_failed";
      if (error instanceof ConflictException) {
        safeCode =
          error.message === "google_already_linked"
            ? "google_already_linked"
            : "account_exists_link_required";
      } else if (error instanceof UnauthorizedException) {
        const allowed = new Set([
          "account_inactive",
          "google_email_unverified",
          "oauth_link_expired",
          "oauth_link_invalid",
        ]);
        if (allowed.has(error.message)) {
          safeCode = error.message;
        }
      } else {
        // Log only error class/code — never tokens, emails, or full query strings
        const reason = error?.code || error?.name || "UnknownError";
        this.logger.error(`Google OAuth callback failed (${reason})`);
      }

      if (linkIntent) {
        return response.redirect(
          `${frontendUrl}/settings?tab=security&error=${safeCode}`,
        );
      }
      return response.redirect(`${frontendUrl}/auth/sign-in?error=${safeCode}`);
    }
  }

  @Post("google/link/prepare")
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  async prepareGoogleLink(
    @CurrentUser() user: any,
    @Body() dto: ReauthPasswordDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { intentToken } = await this.authService.prepareGoogleLink(
      user.id,
      dto.currentPassword,
    );

    response.cookie(
      OAUTH_LINK_INTENT_COOKIE,
      intentToken,
      oauthLinkIntentCookieOptions(this.getNodeEnv(), OAUTH_LINK_MAX_AGE_MS),
    );

    return {
      redirectUrl: "/api/auth/google",
    };
  }

  @Delete("google/link")
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  async unlinkGoogle(
    @CurrentUser() user: any,
    @Body() dto: ReauthPasswordDto,
  ) {
    return this.authService.unlinkGoogleAccount(user.id, dto.currentPassword);
  }

  // ==================== REGISTRATION & LOGIN ====================

  @Post("register")
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.CREATED)
  async register(@Body() registerDto: RegisterDto) {
    return this.authService.register(registerDto);
  }

  @Post("login")
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() loginDto: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const deviceInfo = request.headers["user-agent"] || "Unknown device";
    const ipAddress = request.ip;
    const env = this.getNodeEnv();

    const result = await this.authService.login(loginDto, deviceInfo, ipAddress);

    response.cookie(
      ACCESS_TOKEN_COOKIE,
      result.accessToken,
      accessTokenCookieOptions(env),
    );
    response.cookie(
      REFRESH_TOKEN_COOKIE,
      result.refreshToken,
      refreshTokenCookieOptions(env),
    );
    const csrfToken = this.issueCsrfToken(response);

    return {
      user: result.user,
      csrfToken,
      message: "Login successful",
    };
  }

  // ==================== LOGOUT, REFRESH & SESSIONS ====================

  @Post("logout")
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async logout(
    @CurrentUser() user: any,
    @Req() request: Request & { cookies?: Record<string, string> },
    @Res({ passthrough: true }) response: Response,
  ) {
    const env = this.getNodeEnv();

    // Primary revocation via JWT `sid` claim (works even when refresh_token cookie
    // is scoped to /api/auth/refresh and not sent to /api/auth/logout!)
    if (user?.sid) {
      await this.authService.revokeSessionById(user.sid, user.id, "logout");
    }

    // Secondary fallback if a client also sends refresh_token cookie directly
    const refreshToken = request.cookies?.[REFRESH_TOKEN_COOKIE];
    if (refreshToken) {
      await this.authService.revokeRefreshToken(refreshToken, "user", "logout");
    }

    response.clearCookie(
      ACCESS_TOKEN_COOKIE,
      clearAccessTokenCookieOptions(env),
    );
    response.clearCookie(
      REFRESH_TOKEN_COOKIE,
      clearRefreshTokenCookieOptions(env),
    );
    response.clearCookie(CSRF_TOKEN_COOKIE, clearCsrfTokenCookieOptions(env));

    return { message: "Logout successful" };
  }

  @Post("refresh")
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() request: Request & { cookies?: Record<string, string> },
    @Res({ passthrough: true }) response: Response,
  ) {
    const refreshToken = request.cookies?.[REFRESH_TOKEN_COOKIE];
    const env = this.getNodeEnv();

    if (!refreshToken) {
      throw new UnauthorizedException("Refresh token not found");
    }

    const deviceInfo = request.headers["user-agent"] || "Unknown device";
    const ipAddress = request.ip;

    try {
      const result = await this.authService.rotateRefreshToken(
        refreshToken,
        deviceInfo,
        ipAddress,
      );

      response.cookie(
        ACCESS_TOKEN_COOKIE,
        result.accessToken,
        accessTokenCookieOptions(env),
      );
      response.cookie(
        REFRESH_TOKEN_COOKIE,
        result.refreshToken,
        refreshTokenCookieOptions(env),
      );
      const csrfToken = this.issueCsrfToken(response);

      return {
        user: result.user,
        csrfToken,
        message: "Token refreshed successfully",
      };
    } catch (error) {
      response.clearCookie(
        ACCESS_TOKEN_COOKIE,
        clearAccessTokenCookieOptions(env),
      );
      response.clearCookie(
        REFRESH_TOKEN_COOKIE,
        clearRefreshTokenCookieOptions(env),
      );
      response.clearCookie(CSRF_TOKEN_COOKIE, clearCsrfTokenCookieOptions(env));
      throw error;
    }
  }

  @Post("logout-all")
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async logoutAll(
    @CurrentUser() user: any,
    @Res({ passthrough: true }) response: Response,
  ) {
    const count = await this.authService.revokeAllUserTokens(
      user.id,
      "user",
      "logout_all",
    );
    const env = this.getNodeEnv();

    response.clearCookie(
      ACCESS_TOKEN_COOKIE,
      clearAccessTokenCookieOptions(env),
    );
    response.clearCookie(
      REFRESH_TOKEN_COOKIE,
      clearRefreshTokenCookieOptions(env),
    );
    response.clearCookie(CSRF_TOKEN_COOKIE, clearCsrfTokenCookieOptions(env));

    return {
      message: `Logged out from ${count} session(s)`,
      count,
    };
  }

  @Get("sessions")
  @UseGuards(JwtAuthGuard)
  async getSessions(@CurrentUser() user: any) {
    return this.authService.getUserSessions(user.id, user.sid);
  }

  @Delete("sessions/:sessionId")
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async revokeSession(
    @CurrentUser() user: any,
    @Param("sessionId", new ParseUUIDPipe({ version: "4" })) sessionId: string,
  ) {
    await this.authService.revokeSession(sessionId, user.id);
    return { message: "Session revoked successfully" };
  }

  @Get("me")
  @UseGuards(JwtAuthGuard)
  async getCurrentUser(@CurrentUser() user: any) {
    // Strip internal session ID from public profile payload
    const { sid, ...publicUser } = user;
    return publicUser;
  }

  // ==================== VERIFICATION & PASSWORD MANAGEMENT ====================

  @Post("verify-email")
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  async verifyEmail(@Body() verifyEmailDto: VerifyEmailDto) {
    return this.authService.verifyEmail(verifyEmailDto.token);
  }

  @Post("verify-email/send-code")
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  async sendEmailVerificationCode(@CurrentUser() user: any) {
    return this.authService.sendEmailVerificationCode(user.id);
  }

  @Post("verify-email/code")
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  async verifyEmailCode(
    @CurrentUser() user: any,
    @Body() dto: VerifyEmailCodeDto,
  ) {
    return this.authService.verifyEmailCode(user.id, dto.code);
  }

  @Post("resend-verification")
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  async resendVerification(@Body() dto: ResendVerificationDto) {
    return this.authService.resendVerificationEmail(dto.email);
  }

  @Post("forgot-password")
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  async forgotPassword(@Body() forgotPasswordDto: ForgotPasswordDto) {
    return this.authService.forgotPassword(forgotPasswordDto);
  }

  @Post("reset-password")
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  async resetPassword(@Body() resetPasswordDto: ResetPasswordDto) {
    return this.authService.resetPassword(resetPasswordDto);
  }

  @Post("change-password")
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @CurrentUser() user: any,
    @Body() changePasswordDto: ChangePasswordDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.changePassword(
      user.id,
      changePasswordDto,
    );

    await this.authService.revokeAllUserTokens(
      user.id,
      "user",
      "password_change",
    );

    const env = this.getNodeEnv();
    response.clearCookie(
      ACCESS_TOKEN_COOKIE,
      clearAccessTokenCookieOptions(env),
    );
    response.clearCookie(
      REFRESH_TOKEN_COOKIE,
      clearRefreshTokenCookieOptions(env),
    );
    response.clearCookie(CSRF_TOKEN_COOKIE, clearCsrfTokenCookieOptions(env));

    return {
      ...result,
      note: "All sessions have been terminated. Please log in again.",
    };
  }
}
