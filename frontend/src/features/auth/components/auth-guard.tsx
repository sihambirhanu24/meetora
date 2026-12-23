'use client'

import * as React from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '../hooks/use-auth'
import { SkeletonCard, SkeletonPageHeader } from '@/components/ui/skeleton'

/**
 * Cross-domain-safe client route guard for protected application screens.
 * Validates the HTTP-only session against the real backend `/api/auth/me` endpoint
 * (works identically on localhost and `app.<domain>` ↔ `api.<domain>` production).
 */
export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { user, isLoading } = useAuth({ enabled: true })

  React.useEffect(() => {
    if (!isLoading && !user) {
      const query = searchParams.toString()
      const current = query ? `${pathname}?${query}` : pathname
      router.replace(`/auth/sign-in?returnUrl=${encodeURIComponent(current)}`)
    }
  }, [isLoading, user, pathname, searchParams, router])

  if (isLoading || !user) {
    return (
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
        <SkeletonPageHeader />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
    )
  }

  return <>{children}</>
}
