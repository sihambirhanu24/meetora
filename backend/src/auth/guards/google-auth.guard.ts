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
}
