'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { PasswordInput } from '@/components/ui/password-input'
import { Button } from '@/components/ui/button'
import { InlineErrorBanner } from '@/components/ui/error-state'
import { extractApiError } from '@/lib/api/error'
import { useAuth } from '../hooks/use-auth'
import {
  resetPasswordSchema,
  type ResetPasswordFormValues,
} from '../schemas/auth-schemas'
import { AuthShell } from './auth-shell'
import { PasswordStrengthMeter } from './password-strength-meter'

export function ResetPasswordView() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get('token')?.trim() ?? ''

  const { resetPassword, resetPasswordMutation } = useAuth({ enabled: false })
  const [formError, setFormError] = React.useState<string | null>(null)
  const [done, setDone] = React.useState(false)

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    mode: 'onTouched',
    defaultValues: { newPassword: '', confirmPassword: '' },
  })

  const newPasswordValue = watch('newPassword')

  const onSubmit = async (values: ResetPasswordFormValues) => {
    if (!token) return
    setFormError(null)
    try {
      await resetPassword({
        token,
        newPassword: values.newPassword,
      })
      setDone(true)
      window.setTimeout(() => {
        router.push('/auth/sign-in?reset=success')
      }, 1500)
    } catch (error) {
      const parsed = extractApiError(
        error,
        'This reset link is invalid or has expired. Please request a new one.'
      )
      setFormError(parsed.message)
    }
  }

  if (!token) {
    return (
      <AuthShell
        eyebrow="Account recovery"
        title="Invalid reset link"
        description="This password reset link is missing a valid token."
      >
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="inline-flex size-14 items-center justify-center rounded-2xl border border-danger/25 bg-danger-soft text-danger">
            <AlertTriangle className="size-7" aria-hidden="true" />
          </span>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Request a fresh password reset email and open the link directly from
            your inbox.
          </p>
          <Button variant="primary" className="w-full" asChild>
            <Link href="/auth/forgot-password">Request new reset link</Link>
          </Button>
        </div>
      </AuthShell>
    )
  }

  if (done) {
    return (
      <AuthShell
        eyebrow="Password updated"
        title="You're all set"
        description="All previous sessions were signed out for your security."
      >
        <div className="flex flex-col items-center gap-4 text-center">
          <span className="inline-flex size-14 items-center justify-center rounded-2xl border border-success/25 bg-success-soft text-success">
            <CheckCircle2 className="size-7" aria-hidden="true" />
          </span>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Redirecting you to sign in with your new password...
          </p>
          <Button variant="primary" className="w-full" asChild>
            <Link href="/auth/sign-in?reset=success">Go to sign in</Link>
          </Button>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      eyebrow="Account recovery"
      title="Set a new password"
      description="Choose a strong password to secure your Meetora account."
      footer={
        <Link
          href="/auth/sign-in"
          className="text-sm font-medium text-primary hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
        {formError ? <InlineErrorBanner message={formError} /> : null}

        <div>
          <PasswordInput
            label="New password"
            autoComplete="new-password"
            placeholder="Create a strong password"
            required
            error={errors.newPassword?.message}
            {...register('newPassword')}
          />
          <PasswordStrengthMeter password={newPasswordValue} />
        </div>

        <PasswordInput
          label="Confirm new password"
          autoComplete="new-password"
          placeholder="Re-enter your new password"
          required
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full"
          isLoading={resetPasswordMutation.isPending}
          loadingText="Updating password..."
        >
          Update password
        </Button>
      </form>
    </AuthShell>
  )
}
