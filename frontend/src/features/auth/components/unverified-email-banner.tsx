'use client'

import * as React from 'react'
import { MailWarning } from 'lucide-react'
import { AccountStatus } from '@/types/account-status'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toaster'
import { extractApiError } from '@/lib/api/error'
import { authApi } from '../api/auth-api'
import { useAuthCapabilities } from '../hooks/use-auth'

const COOLDOWN_SECONDS = 60

/**
 * Persistent soft-verification banner (Decision D5) shown to UNVERIFIED users.
 * Hides the resend action automatically when email delivery is disabled on the server.
 */
export function UnverifiedEmailBanner({
  email,
  accountStatus,
}: {
  email?: string | null
  accountStatus?: AccountStatus | string | null
}) {
  const { emailDeliveryConfigured, capabilitiesLoaded } = useAuthCapabilities()
  const [sending, setSending] = React.useState(false)
  const [cooldown, setCooldown] = React.useState(0)

  React.useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  if (accountStatus !== AccountStatus.UNVERIFIED || !email) {
    return null
  }

  const handleResend = async () => {
    if (sending || cooldown > 0 || !emailDeliveryConfigured) return
    setSending(true)
    try {
      const res = await authApi.resendVerification({ email })
      toast.success(res.message || 'Verification email sent')
      setCooldown(COOLDOWN_SECONDS)
    } catch (error) {
      const parsed = extractApiError(error)
      toast.error(parsed.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning-foreground"
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <MailWarning className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
        <p className="leading-snug">
          {!capabilitiesLoaded || emailDeliveryConfigured ? (
            <>
              Please verify <strong className="font-semibold">{email}</strong> to
              create meetings, workspaces, invitations, and new conversations.
            </>
          ) : (
            <>
              <strong className="font-semibold">{email}</strong> is unverified.
              Email verification delivery is currently unavailable on this server,
              so creating meetings, workspaces, invitations, and new conversations
              remains restricted until an email provider is configured.
            </>
          )}
        </p>
      </div>
      {emailDeliveryConfigured ? (
        <Button
          variant="secondary"
          size="sm"
          onClick={handleResend}
          isLoading={sending}
          disabled={cooldown > 0}
        >
          {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend email'}
        </Button>
      ) : null}
    </div>
  )
}
