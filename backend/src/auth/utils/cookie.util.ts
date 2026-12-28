import { CookieOptions } from "express";

export const ACCESS_TOKEN_COOKIE = "access_token";
export const REFRESH_TOKEN_COOKIE = "refresh_token";
export const CSRF_TOKEN_COOKIE = "csrf_token";
export const OAUTH_STATE_COOKIE = "oauth_state";
export const OAUTH_LINK_INTENT_COOKIE = "oauth_link_intent";

export const ACCESS_TOKEN_MAX_AGE_MS = 15 * 60 * 1000; // 15 minutes
export const REFRESH_TOKEN_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const OAUTH_FLOW_MAX_AGE_MS = 10 * 60 * 1000; // 10 minutes
export const OAUTH_LINK_MAX_AGE_MS = 5 * 60 * 1000; // 5 minutes

export const REFRESH_COOKIE_PATH = "/api/auth/refresh";
export const OAUTH_COOKIE_PATH = "/api/auth/google";

function isProd(nodeEnv?: string): boolean {
  return (nodeEnv ?? process.env.NODE_ENV) === "production";
}

/**
 * Resolves cookie SameSite policy.
 * - Default ("lax"): recommended for same-site subdomains (app.<domain> & api.<domain>)
 *   and local development (localhost:3002 & localhost:3001).
 * - Optional "none": allowed ONLY in HTTPS production (always paired with Secure=true)
 *   for cross-site interim deployments (e.g. vercel.app <-> onrender.com). Note that
 *   Safari ITP and strict browser privacy settings still block third-party cookies.
 */
export function resolveSameSite(nodeEnv?: string): "lax" | "none" {
  const configured = (process.env.COOKIE_SAME_SITE || "lax")
    .trim()
    .toLowerCase();
  if (configured === "none" && isProd(nodeEnv)) {
    return "none";
  }
  return "lax";
}

export function accessTokenCookieOptions(nodeEnv?: string): CookieOptions {
  const sameSite = resolveSameSite(nodeEnv);
  return {
    httpOnly: true,
    secure: isProd(nodeEnv) || sameSite === "none",
    sameSite,
    path: "/",
    maxAge: ACCESS_TOKEN_MAX_AGE_MS,
  };
}

export function refreshTokenCookieOptions(nodeEnv?: string): CookieOptions {
  const sameSite = resolveSameSite(nodeEnv);
  return {
    httpOnly: true,
    secure: isProd(nodeEnv) || sameSite === "none",
    sameSite,
    path: REFRESH_COOKIE_PATH,
    maxAge: REFRESH_TOKEN_MAX_AGE_MS,
  };
}

export function clearAccessTokenCookieOptions(nodeEnv?: string): CookieOptions {
  const sameSite = resolveSameSite(nodeEnv);
  return {
    httpOnly: true,
    secure: isProd(nodeEnv) || sameSite === "none",
    sameSite,
    path: "/",
  };
}

export function clearRefreshTokenCookieOptions(
  nodeEnv?: string,
): CookieOptions {
  const sameSite = resolveSameSite(nodeEnv);
  return {
    httpOnly: true,
    secure: isProd(nodeEnv) || sameSite === "none",
    sameSite,
    path: REFRESH_COOKIE_PATH,
  };
}

/**
 * OAuth CSRF state cookie options.
 * ALWAYS uses SameSite=Lax (never SameSite=None) because both initiation
 * (GET /api/auth/google) and callback (GET /api/auth/google/callback) are
 * top-level safe GET navigations. SameSite=Lax is sent on cross-site OAuth
 * redirects by all browsers while avoiding third-party cookie blocking.
 */
export function oauthStateCookieOptions(
  nodeEnv?: string,
  maxAge = OAUTH_FLOW_MAX_AGE_MS,
): CookieOptions {
  return {
    httpOnly: true,
    secure: isProd(nodeEnv),
    sameSite: "lax",
    path: OAUTH_COOKIE_PATH,
    maxAge,
  };
}

export function clearOAuthStateCookieOptions(nodeEnv?: string): CookieOptions {
  return {
    httpOnly: true,
    secure: isProd(nodeEnv),
    sameSite: "lax",
    path: OAUTH_COOKIE_PATH,
  };
}

/**
 * OAuth account-linking intent cookie options.
 * Follows resolveSameSite() because POST /api/auth/google/link/prepare is
 * called via credentialed XHR/fetch from the frontend origin.
 */
export function oauthLinkIntentCookieOptions(
  nodeEnv?: string,
  maxAge = OAUTH_LINK_MAX_AGE_MS,
): CookieOptions {
  const sameSite = resolveSameSite(nodeEnv);
  return {
    httpOnly: true,
    secure: isProd(nodeEnv) || sameSite === "none",
    sameSite,
    path: OAUTH_COOKIE_PATH,
    maxAge,
  };
}

export function clearOAuthLinkIntentCookieOptions(
  nodeEnv?: string,
): CookieOptions {
  const sameSite = resolveSameSite(nodeEnv);
  return {
    httpOnly: true,
    secure: isProd(nodeEnv) || sameSite === "none",
    sameSite,
    path: OAUTH_COOKIE_PATH,
  };
}

export function clearOAuthCookieOptions(nodeEnv?: string): CookieOptions {
  return clearOAuthStateCookieOptions(nodeEnv);
}

/**
 * Double-submit CSRF cookie (paired with X-CSRF-Token header).
 * Not HttpOnly so same-site frontend may echo it when appropriate; also returned
 * in GET /api/auth/csrf JSON for cross-subdomain app.<domain> -> api.<domain>.
 */
export function csrfTokenCookieOptions(nodeEnv?: string): CookieOptions {
  const sameSite = resolveSameSite(nodeEnv);
  return {
    httpOnly: false,
    secure: isProd(nodeEnv) || sameSite === "none",
    sameSite,
    path: "/",
    maxAge: REFRESH_TOKEN_MAX_AGE_MS,
  };
}

export function clearCsrfTokenCookieOptions(nodeEnv?: string): CookieOptions {
  const sameSite = resolveSameSite(nodeEnv);
  return {
    httpOnly: false,
    secure: isProd(nodeEnv) || sameSite === "none",
    sameSite,
    path: "/",
  };
}
