import * as crypto from "crypto";
import { hashToken, generateOpaqueToken, safeEqual } from "./token.util";
import { OAUTH_FLOW_MAX_AGE_MS } from "./cookie.util";

export const MAX_OAUTH_STATE_ENTRIES = 5;

export interface OAuthStateEntry {
  /** SHA-256 hex digest of the raw OAuth state sent to Google. */
  h: string;
  /** Unix epoch timestamp (ms) when this state expires. */
  exp: number;
}

export type OAuthStateCookieStatus =
  | "empty"
  | "valid"
  | "invalid_signature"
  | "malformed";

export type OAuthStateValidationReason =
  | "ok"
  | "missing_query_state"
  | "missing_state_cookie"
  | "invalid_cookie_signature"
  | "malformed_state_cookie"
  | "state_expired"
  | "state_not_found_or_replayed";

export interface ParsedOAuthStateCookie {
  status: OAuthStateCookieStatus;
  entries: OAuthStateEntry[];
}

export interface IssuedOAuthState {
  state: string;
  cookieValue: string;
  activeCount: number;
  hadExistingValidCookie: boolean;
}

export interface ConsumedOAuthState {
  valid: boolean;
  reason: OAuthStateValidationReason;
  cookieStatus: OAuthStateCookieStatus;
  nextCookieValue: string | null;
  shouldClearCookie: boolean;
  remainingCount: number;
}

const HEX_SHA256_RE = /^[a-f0-9]{64}$/;

/**
 * Derives a domain-separated HMAC key for signing the HttpOnly oauth_state cookie.
 * Uses OAUTH_STATE_SECRET when provided, falling back to JWT_SECRET so no new
 * mandatory environment variable is required.
 */
export function deriveOAuthStateKey(secret: string): Buffer {
  return crypto
    .createHash("sha256")
    .update("meetora:oauth-state:v1:")
    .update(secret)
    .digest();
}

function signPayload(payloadB64: string, key: Buffer): string {
  return crypto
    .createHmac("sha256", key)
    .update(payloadB64)
    .digest("base64url");
}

function isValidEntry(value: unknown): value is OAuthStateEntry {
  if (!value || typeof value !== "object") {
    return false;
  }
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.h === "string" &&
    HEX_SHA256_RE.test(entry.h) &&
    typeof entry.exp === "number" &&
    Number.isFinite(entry.exp)
  );
}

/**
 * Verifies the HMAC signature and decodes entries from the oauth_state cookie.
 * Keeps expired entries in the returned list so callers can distinguish
 * `state_expired` from `state_not_found_or_replayed`.
 */
export function parseOAuthStateCookie(
  rawCookie: string | undefined,
  key: Buffer,
): ParsedOAuthStateCookie {
  if (!rawCookie || typeof rawCookie !== "string") {
    return { status: "empty", entries: [] };
  }

  const parts = rawCookie.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { status: "malformed", entries: [] };
  }

  const [payloadB64, providedSig] = parts;
  const expectedSig = signPayload(payloadB64, key);
  if (!safeEqual(providedSig, expectedSig)) {
    return { status: "invalid_signature", entries: [] };
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8"),
    );
    if (!Array.isArray(decoded) || !decoded.every(isValidEntry)) {
      return { status: "malformed", entries: [] };
    }
    return {
      status: "valid",
      entries: decoded.slice(-MAX_OAUTH_STATE_ENTRIES),
    };
  } catch {
    return { status: "malformed", entries: [] };
  }
}

export function serializeOAuthStateCookie(
  entries: OAuthStateEntry[],
  key: Buffer,
): string {
  const bounded = entries.slice(-MAX_OAUTH_STATE_ENTRIES);
  const payloadB64 = Buffer.from(JSON.stringify(bounded), "utf8").toString(
    "base64url",
  );
  const signature = signPayload(payloadB64, key);
  return `${payloadB64}.${signature}`;
}

/**
 * Generates a new cryptographically random OAuth CSRF state and appends its
 * SHA-256 hash + expiration to a bounded signed cookie (max 5 concurrent flows).
 */
export function issueOAuthState(
  existingCookie: string | undefined,
  key: Buffer,
  now = Date.now(),
  ttlMs = OAUTH_FLOW_MAX_AGE_MS,
): IssuedOAuthState {
  const parsed = parseOAuthStateCookie(existingCookie, key);
  const activeExisting =
    parsed.status === "valid"
      ? parsed.entries.filter((entry) => entry.exp > now)
      : [];

  const state = generateOpaqueToken(32);
  const nextEntries: OAuthStateEntry[] = [
    ...activeExisting.slice(-(MAX_OAUTH_STATE_ENTRIES - 1)),
    {
      h: hashToken(state),
      exp: now + ttlMs,
    },
  ];

  return {
    state,
    cookieValue: serializeOAuthStateCookie(nextEntries, key),
    activeCount: nextEntries.length,
    hadExistingValidCookie: parsed.status === "valid",
  };
}

/**
 * Validates and single-use consumes an OAuth state value from the callback.
 * Preserves unrelated valid concurrent entries so a bogus callback cannot DoS
 * another in-progress login tab in the same browser.
 */
export function consumeOAuthState(
  rawCookie: string | undefined,
  queryState: string,
  key: Buffer,
  now = Date.now(),
): ConsumedOAuthState {
  if (!queryState || typeof queryState !== "string") {
    const parsed = parseOAuthStateCookie(rawCookie, key);
    return {
      valid: false,
      reason: "missing_query_state",
      cookieStatus: parsed.status,
      nextCookieValue: null,
      shouldClearCookie:
        parsed.status === "invalid_signature" || parsed.status === "malformed",
      remainingCount:
        parsed.status === "valid"
          ? parsed.entries.filter((e) => e.exp > now).length
          : 0,
    };
  }

  const parsed = parseOAuthStateCookie(rawCookie, key);
  if (parsed.status === "empty") {
    return {
      valid: false,
      reason: "missing_state_cookie",
      cookieStatus: "empty",
      nextCookieValue: null,
      shouldClearCookie: false,
      remainingCount: 0,
    };
  }

  if (parsed.status === "invalid_signature") {
    return {
      valid: false,
      reason: "invalid_cookie_signature",
      cookieStatus: "invalid_signature",
      nextCookieValue: null,
      shouldClearCookie: true,
      remainingCount: 0,
    };
  }

  if (parsed.status === "malformed") {
    return {
      valid: false,
      reason: "malformed_state_cookie",
      cookieStatus: "malformed",
      nextCookieValue: null,
      shouldClearCookie: true,
      remainingCount: 0,
    };
  }

  const candidateHash = hashToken(queryState);
  let matchedIndex = -1;
  for (let i = 0; i < parsed.entries.length; i += 1) {
    if (safeEqual(candidateHash, parsed.entries[i].h)) {
      matchedIndex = i;
    }
  }

  if (matchedIndex === -1) {
    const activeEntries = parsed.entries.filter((entry) => entry.exp > now);
    return {
      valid: false,
      reason: "state_not_found_or_replayed",
      cookieStatus: "valid",
      nextCookieValue:
        activeEntries.length > 0 && activeEntries.length < parsed.entries.length
          ? serializeOAuthStateCookie(activeEntries, key)
          : null,
      shouldClearCookie: activeEntries.length === 0,
      remainingCount: activeEntries.length,
    };
  }

  const matchedEntry = parsed.entries[matchedIndex];
  const remainingValid = parsed.entries.filter(
    (entry, idx) => idx !== matchedIndex && entry.exp > now,
  );
  const nextCookieValue =
    remainingValid.length > 0
      ? serializeOAuthStateCookie(remainingValid, key)
      : null;

  if (matchedEntry.exp <= now) {
    return {
      valid: false,
      reason: "state_expired",
      cookieStatus: "valid",
      nextCookieValue,
      shouldClearCookie: remainingValid.length === 0,
      remainingCount: remainingValid.length,
    };
  }

  return {
    valid: true,
    reason: "ok",
    cookieStatus: "valid",
    nextCookieValue,
    shouldClearCookie: remainingValid.length === 0,
    remainingCount: remainingValid.length,
  };
}
