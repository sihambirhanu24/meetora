import { Injectable, ExecutionContext, Logger } from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { ConfigService } from "@nestjs/config";
import { Request, Response } from "express";
import {
  OAUTH_STATE_COOKIE,
  OAUTH_LINK_INTENT_COOKIE,
  oauthStateCookieOptions,
  clearOAuthStateCookieOptions,
} from "../utils/cookie.util";
import {
  deriveOAuthStateKey,
  issueOAuthState,
  consumeOAuthState,
  OAuthStateValidationReason,
} from "../utils/oauth-state.util";

export interface GoogleOAuthRequest extends Request {
  oauthStateValidated?: boolean;
  oauthStateReason?: OAuthStateValidationReason;
}

/**
 * Initiates Google OAuth with a cryptographically random CSRF `state` bound to
 * the initiating browser via an HMAC-signed, HttpOnly, SameSite=Lax cookie
 * (supports up to 5 concurrent login tabs without overwriting each other).
 *
 * On callback, validates and single-use consumes `state` BEFORE calling
 * Passport's token exchange with Google.
 */
@Injectable()
export class GoogleAuthGuard extends AuthGuard("google") {
  private readonly logger = new Logger(GoogleAuthGuard.name);

  constructor(private readonly configService: ConfigService) {
    super();
  }

  private getNodeEnv(): string {
    return this.configService.get<string>("NODE_ENV", "development");
  }

  private getStateKey(): Buffer {
    const secret =
      this.configService.get<string>("OAUTH_STATE_SECRET") ||
      this.configService.getOrThrow<string>("JWT_SECRET");
    return deriveOAuthStateKey(secret);
  }

  private isCallbackPath(req: Request): boolean {
    return req.path.replace(/\/+$/, "").endsWith("/callback");
  }

  private isRequestHttps(req: Request): boolean {
    const forwardedProto = req.headers?.["x-forwarded-proto"];
    const proto = Array.isArray(forwardedProto)
      ? forwardedProto[0]
      : forwardedProto;
    return req.secure || proto === "https";
  }

  private applyStateCookieUpdate(
    res: Response,
    nextCookieValue: string | null,
    shouldClearCookie: boolean,
    nodeEnv: string,
  ): void {
    if (nextCookieValue) {
      res.cookie(
        OAUTH_STATE_COOKIE,
        nextCookieValue,
        oauthStateCookieOptions(nodeEnv),
      );
    } else if (shouldClearCookie) {
      res.clearCookie(OAUTH_STATE_COOKIE, clearOAuthStateCookieOptions(nodeEnv));
    }
  }

  getAuthenticateOptions(context: ExecutionContext) {
    const http = context.switchToHttp();
    const req = http.getRequest<GoogleOAuthRequest>();
    const res = http.getResponse<Response>();
    const nodeEnv = this.getNodeEnv();

    // Only mint a new CSRF state on the initial redirect (not on callback)
    if (!this.isCallbackPath(req)) {
      const issued = issueOAuthState(
        req.cookies?.[OAUTH_STATE_COOKIE],
        this.getStateKey(),
      );
      const cookieOpts = oauthStateCookieOptions(nodeEnv);
      res.cookie(OAUTH_STATE_COOKIE, issued.cookieValue, cookieOpts);

      this.logger.log(
        `OAuth initiate: stateIssued=true activeStates=${issued.activeCount} hadExistingCookie=${issued.hadExistingValidCookie} hasLinkIntent=${Boolean(req.cookies?.[OAUTH_LINK_INTENT_COOKIE])} sameSite=${cookieOpts.sameSite} secure=${Boolean(cookieOpts.secure)} https=${this.isRequestHttps(req)}`,
      );

      return {
        state: issued.state,
        prompt: "select_account",
        session: false,
      };
    }

    return {
      session: false,
    };
  }

  /**
   * Validates OAuth state BEFORE exchanging the authorization code with Google,
   * and lets AuthController.googleAuthCallback redirect cleanly on errors
   * instead of returning raw JSON 401 responses.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const req = http.getRequest<GoogleOAuthRequest>();
    const res = http.getResponse<Response>();

    if (this.isCallbackPath(req)) {
      const nodeEnv = this.getNodeEnv();
      const queryState =
        typeof req.query?.state === "string" ? req.query.state : "";
      const hasStateCookie = Boolean(req.cookies?.[OAUTH_STATE_COOKIE]);
      const hasLinkIntent = Boolean(req.cookies?.[OAUTH_LINK_INTENT_COOKIE]);
      const providerError =
        typeof req.query?.error === "string" ? req.query.error : "";

      const stateResult = consumeOAuthState(
        req.cookies?.[OAUTH_STATE_COOKIE],
        queryState,
        this.getStateKey(),
      );
      this.applyStateCookieUpdate(
        res,
        stateResult.nextCookieValue,
        stateResult.shouldClearCookie,
        nodeEnv,
      );

      req.oauthStateValidated = stateResult.valid;
      req.oauthStateReason = stateResult.reason;

      if (providerError) {
        this.logger.warn(
          `OAuth callback provider error: error=${providerError === "access_denied" ? "access_denied" : "provider_error"} hasQueryState=${Boolean(queryState)} hasStateCookie=${hasStateCookie} hasLinkIntent=${hasLinkIntent} stateReason=${stateResult.reason} https=${this.isRequestHttps(req)}`,
        );
        return true;
      }

      this.logger.log(
        `OAuth callback arrived: hasQueryState=${Boolean(queryState)} hasStateCookie=${hasStateCookie} hasLinkIntent=${hasLinkIntent} cookieStatus=${stateResult.cookieStatus} stateValid=${stateResult.valid} stateReason=${stateResult.reason} remainingStates=${stateResult.remainingCount} https=${this.isRequestHttps(req)}`,
      );

      if (!stateResult.valid) {
        this.logger.warn(
          `OAuth callback rejected before token exchange: reason=${stateResult.reason} cookieStatus=${stateResult.cookieStatus} hasQueryState=${Boolean(queryState)} hasStateCookie=${hasStateCookie} hasLinkIntent=${hasLinkIntent} https=${this.isRequestHttps(req)}`,
        );
        return true;
      }
    }

    return (await super.canActivate(context)) as boolean;
  }

  handleRequest(err: any, user: any, _info: any, context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<GoogleOAuthRequest>();
    if (this.isCallbackPath(req) && (err || !user)) {
      const reason =
        typeof req.query?.error === "string"
          ? req.query.error
          : err?.message || "oauth_failed";
      const safeReason =
        reason === "google_email_unverified" ||
        reason === "google_email_mismatch" ||
        reason === "google_missing_provider_id" ||
        reason === "access_denied"
          ? reason
          : "oauth_failed";

      this.logger.warn(
        `OAuth callback strategy failure: reason=${safeReason} hasUser=${Boolean(user)} errType=${err?.name || "none"}`,
      );

      req.query = {
        ...req.query,
        error: safeReason,
      };
      return null;
    }
    return user;
  }
}
