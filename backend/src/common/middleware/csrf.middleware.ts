import { Request, Response, NextFunction } from "express";
import {
  ACCESS_TOKEN_COOKIE,
  CSRF_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
} from "../../auth/utils/cookie.util";
import { safeEqual } from "../../auth/utils/token.util";
import { stripQueryString } from "../utils/security.util";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// Unauthenticated entry endpoints: Origin validation still applies,
// double-submit CSRF token is not yet issued before authentication.
const CSRF_EXEMPT_PATHS = new Set([
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  "/api/auth/verify-email",
  "/api/auth/resend-verification",
]);

export function createCsrfMiddleware(
  allowedOrigins: string[],
  isProduction: boolean,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (SAFE_METHODS.has(req.method)) {
      return next();
    }

    // 1. Exact-origin validation whenever Origin header is present
    const origin = req.headers.origin;
    if (origin && !allowedOrigins.includes(origin)) {
      return res.status(403).json({
        statusCode: 403,
        message: ["Forbidden origin"],
      });
    }

    const path = stripQueryString(req.originalUrl || req.url);
    if (CSRF_EXEMPT_PATHS.has(path)) {
      return next();
    }

    const cookies = (req as any).cookies ?? {};
    const hasCookieAuth = Boolean(
      cookies[ACCESS_TOKEN_COOKIE] || cookies[REFRESH_TOKEN_COOKIE],
    );

    if (!hasCookieAuth) {
      return next();
    }

    // In production, cookie-authenticated state-changing requests MUST include
    // a matching Origin (if provided) and a valid double-submit X-CSRF-Token header.
    // In development, enforce X-CSRF-Token whenever the csrf_token cookie is present.
    const csrfCookie =
      typeof cookies[CSRF_TOKEN_COOKIE] === "string"
        ? cookies[CSRF_TOKEN_COOKIE]
        : "";
    const csrfHeaderRaw = req.headers["x-csrf-token"];
    const csrfHeader =
      typeof csrfHeaderRaw === "string" ? csrfHeaderRaw.trim() : "";

    const mustEnforceCsrf = isProduction || Boolean(csrfCookie);

    if (mustEnforceCsrf) {
      if (!origin && isProduction) {
        return res.status(403).json({
          statusCode: 403,
          message: ["Missing Origin header"],
        });
      }

      if (!csrfCookie || !csrfHeader || !safeEqual(csrfCookie, csrfHeader)) {
        return res.status(403).json({
          statusCode: 403,
          message: ["Invalid CSRF token"],
        });
      }
    }

    return next();
  };
}
