/**
 * Escapes untrusted text for safe insertion into HTML contexts (e.g., email templates).
 */
export function escapeHtml(input: unknown): string {
  const str = String(input ?? "");
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Validates and normalizes an external URL strictly to http: or https:.
 * Returns null if the protocol is disallowed (e.g., javascript:, data:, vbscript:)
 * or the URL is malformed.
 */
export function sanitizeExternalUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Explicitly block dangerous schemes even before URL parsing
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return null;
  }

  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Strips query strings from URLs before logging or echoing paths in errors
 * so tokens, search queries, and OAuth codes/states are never leaked to logs.
 */
export function stripQueryString(url?: string): string {
  if (!url || typeof url !== "string") return "";
  const idx = url.indexOf("?");
  return idx === -1 ? url : url.slice(0, idx);
}
