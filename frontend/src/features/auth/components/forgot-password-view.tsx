'use client'

import * as React from 'react'
import Link from 'next/link'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, Mail, MailCheck } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { InlineErrorBanner } from '@/components/ui/error-state'
import { extractApiError } from '@/lib/api/error'
import { useAuth, useAuthCapabilities } from '../hooks/use-auth'
import {
  forgotPasswordSchema,
  type ForgotPasswordFormValues,
} from '../schemas/auth-schemas'
import { AuthShell } from './auth-shell'

export function ForgotPasswordView() {
  const { forgotPassword, forgotPasswordMutation } = useAuth({ enabled: false })
  const { emailDeliveryConfigured, capabilitiesLoaded } = useAuthCapabilities()
  const [formError, setFormError] = React.useState<string | null>(null)
  const [submittedEmail, setSubmittedEmail] = React.useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  })

  const onSubmit = async (values: ForgotPasswordFormValues) => {
    setFormError(null)
    const normalizedEmail = values.email.trim().toLowerCase()
    try {
      await forgotPassword({ email: normalizedEmail })
      setSubmittedEmail(normalizedEmail)
    } catch (error) {
      const parsed = extractApiError(error, 'Could not send reset instructions.')
      setFormError(parsed.message)
    }
  }

  return (
    <AuthShell
      eyebrow="Account recovery"
      title="Forgot your password?"
      description="Enter your email address and we will send password reset instructions."
      footer={
        <Link
          href="/auth/sign-in"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to sign in
        </Link>
      }
    >
      {capabilitiesLoaded && !emailDeliveryConfigured ? (
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="inline-flex size-14 items-center justify-center rounded-2xl border border-warning/30 bg-warning-soft text-warning">
            <MailCheck className="size-7" aria-hidden="true" />
          </span>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Password reset emails are currently unavailable because email
            delivery is not configured on this server. Your existing password
            has not been changed.
          </p>
          <Button variant="secondary" className="w-full" asChild>
            <Link href="/auth/sign-in">Return to sign in</Link>
          </Button>
        </div>
      ) : submittedEmail ? (
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="inline-flex size-14 items-center justify-center rounded-2xl border border-info/25 bg-info-soft text-info">
            <MailCheck className="size-7" aria-hidden="true" />
          </span>
          <p className="text-sm leading-relaxed text-ink-secondary">
            If an account exists for{' '}
            <strong className="font-semibold text-ink-primary">
              {submittedEmail}
            </strong>
            , we have sent password reset instructions. The link expires in 1
            hour.
          </p>
          <Button variant="secondary" className="w-full" asChild>
            <Link href="/auth/sign-in">Return to sign in</Link>
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
          {formError ? <InlineErrorBanner message={formError} /> : null}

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
            isLoading={forgotPasswordMutation.isPending}
            loadingText="Sending instructions..."
          >
            Send reset link
          </Button>
        </form>
      )}
    </AuthShell>
  )
}
