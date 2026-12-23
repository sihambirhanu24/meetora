'use client'

import { useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { useAuth } from '@/features/auth/hooks/use-auth'

interface ProtectedRouteProps {
  children: React.ReactNode
  /**
   * Page to redirect to when not authenticated
   * @default '/auth/sign-in'
   */
  redirectTo?: string
  /**
   * Whether to include the current URL as a returnUrl param
   * @default true
   */
  includeReturnUrl?: boolean
  /**
   * Custom loading component
   */
  loadingComponent?: React.ReactNode
}

/**
 * ProtectedRoute Component
 * 
 * Wraps page content to enforce authentication. Redirects unauthenticated users
 * to sign-in with optional returnUrl for seamless post-auth navigation.
 * 
 * @example
 * ```tsx
 * export default function DashboardPage() {
 *   return (
 *     <ProtectedRoute>
 *       <div>Protected content</div>
 *     </ProtectedRoute>
 *   )
 * }
 * ```
 */
export function ProtectedRoute({
  children,
  redirectTo = '/auth/sign-in',
  includeReturnUrl = true,
  loadingComponent,
}: ProtectedRouteProps) {
  const { isLoading, isAuthenticated } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      let redirectUrl = redirectTo

      if (includeReturnUrl && pathname) {
        // Build returnUrl with current path and search params
        const currentUrl = window.location.pathname + window.location.search
        const encodedReturnUrl = encodeURIComponent(currentUrl)
        const separator = redirectTo.includes('?') ? '&' : '?'
        redirectUrl = `${redirectTo}${separator}returnUrl=${encodedReturnUrl}`
      }

      router.replace(redirectUrl)
    }
  }, [isLoading, isAuthenticated, router, pathname, redirectTo, includeReturnUrl])

  // Show loading state while checking authentication
  if (isLoading) {
    if (loadingComponent) {
      return <>{loadingComponent}</>
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center space-y-4">
          <div className="mx-auto w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center">
            <svg
              className="animate-spin w-8 h-8 text-blue-600"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
          </div>
          <p className="text-sm text-[#64748B]">Loading...</p>
        </div>
      </div>
    )
  }

  // Don't render protected content if not authenticated
  if (!isAuthenticated) {
    return null
  }

  // User is authenticated, render protected content
  return <>{children}</>
}
