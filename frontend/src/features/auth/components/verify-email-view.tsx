'use client'

import * as React from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle, CheckCircle2, Loader2, Mail } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { InlineErrorBanner } from '@/components/ui/error-state'
import { toast } from '@/components/ui/toaster'
import { extractApiError } from '@/lib/api/error'
import { useAuth, useAuthCapabilities } from '../hooks/use-auth'
import {
  resendVerificationSchema,
  type ResendVerificationFormValues,
} from '../schemas/auth-schemas'
import { AuthShell } from './auth-shell'

type VerificationState = 'verifying' | 'success' | 'error' | 'missing'

export function VerifyEmailView() {
  const searchParams = useSearchParams()
  const token = searchParams.get('token')?.trim() ?? ''
  const { verifyEmail, resendVerification, resendVerificationMutation } =
    useAuth({ enabled: false })
  const { emailDeliveryConfigured, capabilitiesLoaded } = useAuthCapabilities()

  // Ref guard prevents React Strict Mode / re-renders from firing duplicate POST requests
  const attemptedRef = React.useRef<string | null>(null)
  const [state, setState] = React.useState<VerificationState>(
    token ? 'verifying' : 'missing'
  )
  const [errorMessage, setErrorMessage] = React.useState<string>('')
  const [resendMessage, setResendMessage] = React.useState<string | null>(null)
  const [resendError, setResendError] = React.useState<string | null>(null)
  const [cooldown, setCooldown] = React.useState(0)

  React.useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  React.useEffect(() => {
    if (!token) {
      setState('missing')
      return
    }
    if (attemptedRef.current === token) return
    attemptedRef.current = token

    let active = true
    setState('verifying')

    verifyEmail({ token })
      .then(() => {
        if (active) setState('success')
      })
      .catch((error) => {
        if (!active) return
        const parsed = extractApiError(
          error,
          'This verification link is invalid or has expired.'
        )
        setErrorMessage(parsed.message)
        setState('error')
      })

    return () => {
      active = false
    }
  }, [token, verifyEmail])

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResendVerificationFormValues>({
    resolver: zodResolver(resendVerificationSchema),
    defaultValues: { email: '' },
  })

  const onResend = async (values: ResendVerificationFormValues) => {
    setResendError(null)
    setResendMessage(null)
    try {
      const res = await resendVerification({
        email: values.email.trim().toLowerCase(),
      })
      setResendMessage(
        res.message ||
          'If an unverified account exists for this email, a new link has been sent.'
      )
      setCooldown(60)
      toast.success('Verification email requested')
    } catch (error) {
      const parsed = extractApiError(error)
      setResendError(parsed.message)
    }
  }

  if (state === 'verifying') {
    return (
      <AuthShell
        eyebrow="Email verification"
        title="Verifying your email"
        description="Please wait a moment while we confirm your verification token."
      >
        <div className="flex flex-col items-center gap-4 py-6 text-center">
          <Loader2
            className="size-10 animate-spin text-primary"
            aria-hidden="true"
          />
          <p className="text-sm text-ink-secondary">Checking your link...</p>
        </div>
      </AuthShell>
    )
  }

  if (state === 'success') {
    return (
      <AuthShell
        eyebrow="Email verified"
        title="Your email is verified"
        description="Full access to meetings, workspaces, and invitations is now active."
      >
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="inline-flex size-14 items-center justify-center rounded-2xl border border-success/25 bg-success-soft text-success">
            <CheckCircle2 className="size-7" aria-hidden="true" />
          </span>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Thank you for confirming your email address.
          </p>
          <div className="mt-1 flex w-full flex-col gap-2.5">
            <Button variant="primary" size="lg" className="w-full" asChild>
              <Link href="/dashboard">Go to Dashboard</Link>
            </Button>
            <Button variant="secondary" className="w-full" asChild>
              <Link href="/auth/sign-in?verified=true">Sign in</Link>
            </Button>
          </div>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      eyebrow="Email verification"
      title={state === 'missing' ? 'Request a verification link' : 'Link expired or invalid'}
      description={
        state === 'missing'
          ? 'Enter your email address below to receive a fresh verification link.'
          : errorMessage || 'This verification link could not be validated.'
      }
      footer={
        <Link
          href="/auth/sign-in"
          className="text-sm font-medium text-primary hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          Back to sign in
        </Link>
      }
    >
      <div className="flex flex-col gap-4">
        {state === 'error' ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-xs leading-relaxed text-warning-foreground">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
            <span>
              Verification links expire after 24 hours and can only be used once.
              Request a new one below.
            </span>
          </div>
        ) : null}

        {resendMessage ? (
          <div
            role="status"
            className="rounded-xl border border-success/25 bg-success-soft px-4 py-3 text-xs leading-relaxed text-success-foreground"
          >
            {resendMessage}
          </div>
        ) : null}

        {resendError ? <InlineErrorBanner message={resendError} /> : null}

        {capabilitiesLoaded && !emailDeliveryConfigured ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-xs leading-relaxed text-warning-foreground"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
            <span>
              Email delivery is currently unavailable on this server, so new
              verification links cannot be emailed right now. Please sign in to
              your account or try again once an email provider is configured.
            </span>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onResend)} noValidate className="flex flex-col gap-4">
            <Input
              label="Email address"
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              leftIcon={<Mail />}
              required
              error={errors.email?.message}
              {...register('email')}
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full"
              isLoading={resendVerificationMutation.isPending}
              disabled={cooldown > 0 || !emailDeliveryConfigured}
            >
              {cooldown > 0
                ? `Resend link in ${cooldown}s`
                : 'Send new verification link'}
            </Button>
          </form>
        )}
      </div>
    </AuthShell>
  )
}
