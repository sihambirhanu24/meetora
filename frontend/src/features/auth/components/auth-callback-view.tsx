'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { safeInternalPath } from '@/lib/security/url'
import { authApi } from '../api/auth-api'
import { AUTH_QUERY_KEY } from '../hooks/use-auth'
import { getSafeOAuthErrorMessage } from '../schemas/auth-schemas'
import { AuthShell } from './auth-shell'

/**
 * Handles post-OAuth callback confirmation at `/auth/callback`.
 * Never reads or stores tokens in URL fragments or localStorage — verifies the
 * real HTTP-only cookie session against GET /api/auth/me.
 */
export function AuthCallbackView() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const ranRef = React.useRef(false)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (ranRef.current) return
    ranRef.current = true

    const errorCode = searchParams.get('error')
    if (errorCode) {
      setErrorMessage(
        getSafeOAuthErrorMessage(errorCode) ??
          'Authentication could not be completed.'
      )
      return
    }

    const googleStatus = searchParams.get('google')
    if (googleStatus === 'linked') {
      router.replace('/settings?tab=security&google=linked')
      return
    }

    const target = safeInternalPath(searchParams.get('returnUrl'), '/dashboard')

    authApi
      .getCurrentUser()
      .then((user) => {
        queryClient.setQueryData(AUTH_QUERY_KEY, user)
        router.replace(target)
      })
      .catch(() => {
        setErrorMessage(
          'Your session could not be verified after sign-in. Please sign in again.'
        )
      })
  }, [searchParams, router, queryClient])

  if (errorMessage) {
    return (
      <AuthShell
        eyebrow="Sign-in issue"
        title="Could not complete sign-in"
        description="Please try again or use your email and password."
      >
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="inline-flex size-14 items-center justify-center rounded-2xl border border-danger/25 bg-danger-soft text-danger">
            <AlertTriangle className="size-7" aria-hidden="true" />
          </span>
          <p className="text-sm leading-relaxed text-ink-secondary">
            {errorMessage}
          </p>
          <div className="mt-1 flex w-full flex-col gap-2.5">
            <Button variant="primary" size="lg" className="w-full" asChild>
              <Link href="/auth/sign-in">Back to sign in</Link>
            </Button>
            <Button variant="secondary" className="w-full" asChild>
              <Link href="/">Return home</Link>
            </Button>
          </div>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      eyebrow="Completing sign-in"
      title="Verifying your session"
      description="Just a moment while we prepare your Meetora workspace."
    >
      <div className="flex flex-col items-center gap-4 py-6 text-center">
        <Loader2
          className="size-10 animate-spin text-primary"
          aria-hidden="true"
        />
        <p className="text-sm text-ink-secondary">Signing you in securely...</p>
      </div>
    </AuthShell>
  )
}
