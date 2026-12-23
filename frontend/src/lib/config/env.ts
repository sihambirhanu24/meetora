/**
 * Validated public runtime environment helpers.
 * Prevents `undefined/auth/...` URLs when NEXT_PUBLIC_API_URL is unset locally.
 */
export function getApiBaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_API_URL?.trim() || 'http://localhost:3001/api'
  return raw.replace(/\/+$/, '')
}

export function getGoogleOAuthStartUrl(): string {
  return `${getApiBaseUrl()}/auth/google`
}

/**
 * Resolves the public frontend origin for shareable meeting URLs.
 * Prefers `window.location.origin` in the browser, then `NEXT_PUBLIC_APP_URL` for SSR.
 */
export function getPublicAppUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim()
  if (configured) return configured.replace(/\/+$/, '')
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '')
  }
  return ''
}
