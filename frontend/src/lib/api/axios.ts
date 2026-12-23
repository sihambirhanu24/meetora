import axios, { type InternalAxiosRequestConfig } from 'axios'
import { getApiBaseUrl } from '@/lib/config/env'

const CSRF_COOKIE_NAME = 'csrf_token'
const MUTATING_METHODS = new Set(['post', 'put', 'patch', 'delete'])

// Endpoints that must NEVER trigger automatic token refresh / sign-in redirects
const AUTH_NO_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/logout-all',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/verify-email',
  '/auth/resend-verification',
  '/auth/csrf',
]

// Unauthenticated mutating entry endpoints exempt from X-CSRF-Token double-submit
const CSRF_EXEMPT_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/verify-email',
  '/auth/resend-verification',
]

// Public routes where a 401 should NOT trigger a forced redirect to /auth/sign-in
const PUBLIC_PAGE_PREFIXES = [
  '/auth/',
  '/terms',
  '/privacy',
  '/meetings/join/',
]

function isPublicPathname(pathname: string): boolean {
  if (pathname === '/') return true
  return PUBLIC_PAGE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix)
  )
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null
  const prefix = `${name}=`
  const parts = document.cookie.split(';')
  for (const part of parts) {
    const trimmed = part.trim()
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length))
    }
  }
  return null
}

// In-memory CSRF token cache so cross-subdomain production setups
// (app.<domain> <-> api.<domain>, where document.cookie cannot see api.<domain>
// host-only cookies) always attach a valid X-CSRF-Token header.
let memoryCsrfToken: string | null = null
let csrfFetchPromise: Promise<string | null> | null = null

export function setCsrfToken(token: string | null) {
  memoryCsrfToken = token
}

function isCsrfExempt(url?: string): boolean {
  if (!url) return false
  return CSRF_EXEMPT_PATHS.some((path) => url.includes(path))
}

let onAuthFailureCallback: (() => void) | null = null

/**
 * Registers a cleanup handler (e.g. queryClient.clear()) invoked when
 * refresh fails permanently.
 */
export function setAuthFailureHandler(handler: (() => void) | null) {
  onAuthFailureCallback = handler
}

function redirectToSignInWithReturnUrl() {
  if (typeof window === 'undefined') return
  const { pathname, search } = window.location
  if (isPublicPathname(pathname)) return
  const returnUrl = encodeURIComponent(`${pathname}${search}`)
  window.location.href = `/auth/sign-in?expired=true&returnUrl=${returnUrl}`
}

const apiClient = axios.create({
  baseURL: getApiBaseUrl(),
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
})

async function ensureCsrfToken(): Promise<string | null> {
  if (memoryCsrfToken) return memoryCsrfToken
  const cookieToken = readCookie(CSRF_COOKIE_NAME)
  if (cookieToken) {
    memoryCsrfToken = cookieToken
    return cookieToken
  }
  if (typeof window === 'undefined') return null

  if (!csrfFetchPromise) {
    csrfFetchPromise = axios
      .get<{ csrfToken?: string }>(`${getApiBaseUrl()}/auth/csrf`, {
        withCredentials: true,
      })
      .then((res) => {
        const token =
          typeof res.data?.csrfToken === 'string' ? res.data.csrfToken : null
        if (token) {
          memoryCsrfToken = token
        }
        return token
      })
      .catch(() => null)
      .finally(() => {
        csrfFetchPromise = null
      })
  }
  return csrfFetchPromise
}

// Request interceptor: attach double-submit X-CSRF-Token header on mutations
apiClient.interceptors.request.use(async (config) => {
  const method = config.method?.toLowerCase() ?? ''
  if (MUTATING_METHODS.has(method) && !isCsrfExempt(config.url)) {
    const csrfToken = await ensureCsrfToken()
    if (csrfToken && config.headers) {
      config.headers['X-CSRF-Token'] = csrfToken
    }
  }
  return config
})

// Single-flight refresh queue
interface QueueEntry {
  resolve: () => void
  reject: (err: unknown) => void
}

let isRefreshing = false
let failedQueue: QueueEntry[] = []

function processQueue(error: unknown) {
  for (const entry of failedQueue) {
    if (error) {
      entry.reject(error)
    } else {
      entry.resolve()
    }
  }
  failedQueue = []
}

function shouldSkipRefresh(url?: string): boolean {
  if (!url) return false
  return AUTH_NO_REFRESH_PATHS.some((path) => url.includes(path))
}

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean
}

// Response interceptor: capture rotated CSRF tokens + atomic single-flight refresh
apiClient.interceptors.response.use(
  (response) => {
    const data = response?.data as { csrfToken?: unknown } | undefined
    if (data && typeof data.csrfToken === 'string' && data.csrfToken.length > 0) {
      memoryCsrfToken = data.csrfToken
    }
    const reqUrl = response?.config?.url ?? ''
    if (reqUrl.includes('/auth/logout')) {
      memoryCsrfToken = null
    }
    return response
  },
  async (error) => {
    const originalRequest = error?.config as RetryableRequestConfig | undefined

    if (
      error?.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry
    ) {
      if (shouldSkipRefresh(originalRequest.url)) {
        return Promise.reject(error)
      }

      if (isRefreshing) {
        return new Promise<void>((resolve, reject) => {
          failedQueue.push({ resolve, reject })
        }).then(() => {
          originalRequest._retry = true
          return apiClient(originalRequest)
        })
      }

      originalRequest._retry = true
      isRefreshing = true

      try {
        await apiClient.post('/auth/refresh')
        isRefreshing = false
        processQueue(null)
        return apiClient(originalRequest)
      } catch (refreshError) {
        isRefreshing = false
        memoryCsrfToken = null
        processQueue(refreshError)
        onAuthFailureCallback?.()
        redirectToSignInWithReturnUrl()
        return Promise.reject(refreshError)
      }
    }

    return Promise.reject(error)
  }
)

export default apiClient
