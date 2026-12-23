'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { ErrorState } from '@/components/ui/error-state'
import { BrandLogo } from '@/components/layout/brand-logo'

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    // Log minimal non-sensitive metadata only
    console.error('Route error boundary triggered:', error.digest || error.name)
  }, [error])

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12">
      <div className="mb-8">
        <BrandLogo size="lg" />
      </div>
      <div className="w-full max-w-lg">
        <ErrorState
          title="We hit an unexpected issue"
          description="This view encountered an error while rendering. You can try again or return to your dashboard."
          errorCode={error.digest}
          onRetry={reset}
          action={
            <Button variant="primary" size="sm" asChild>
              <Link href="/dashboard">Go to Dashboard</Link>
            </Button>
          }
        />
      </div>
    </div>
  )
}
