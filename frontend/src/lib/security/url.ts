/**
 * Validates that a navigation or returnUrl target is a strictly relative
 * internal path (blocks open redirects such as //evil.com or javascript:).
 */
export function isSafeInternalPath(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false
  return url.startsWith('/') && !url.startsWith('//') && !url.includes('\\')
}

/**
 * Returns the validated internal path or a safe fallback path.
 */
export function safeInternalPath(
  url?: string | null,
  fallback = '/dashboard'
): string {
  return isSafeInternalPath(url) ? (url as string) : fallback
}

/**
 * Validates that an external link strictly uses http: or https:.
 */
export function isSafeExternalUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}
