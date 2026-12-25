import { Injectable, ExecutionContext } from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { Request, Response } from "express";
import {
  generateOpaqueToken,
  hashToken,
} from "../utils/token.util";
import {
  OAUTH_STATE_COOKIE,
  oauthStateCookieOptions,
} from "../utils/cookie.util";

/**
 * Initiates Google OAuth with a stateless, cryptographically random CSRF `state`
 * stored hashed in a short-lived HttpOnly cookie (verified in callback).
 */
@Injectable()
export class GoogleAuthGuard extends AuthGuard("google") {
  getAuthenticateOptions(context: ExecutionContext) {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    // Only mint a new CSRF state on the initial redirect (not on callback)
    if (!req.path.endsWith("/callback")) {
      const state = generateOpaqueToken(32);
      res.cookie(OAUTH_STATE_COOKIE, hashToken(state), oauthStateCookieOptions());
      return {
        state,
        prompt: "select_account",
      };
    }

    return {
      session: false,
    };
  }

  /**
   * Allow AuthController.googleAuthCallback to redirect cleanly on cancelled
   * consent or OAuth errors instead of rendering a raw JSON 401 response.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    if (req.path.endsWith("/callback") && req.query?.error) {
      return true;
    }
    return (await super.canActivate(context)) as boolean;
  }

  handleRequest(err: any, user: any, _info: any, context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<Request>();
    if (req.path.endsWith("/callback") && (err || !user)) {
      req.query = {
        ...req.query,
        error:
          typeof req.query?.error === "string"
            ? req.query.error
            : err?.message || "oauth_failed",
      };
      return null;
    }
    return user;
  }
}
