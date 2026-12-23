'use client'

import * as React from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2, Info, Mail } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { Button } from '@/components/ui/button'
import { InlineErrorBanner } from '@/components/ui/error-state'
import { extractApiError } from '@/lib/api/error'
import { useAuth } from '../hooks/use-auth'
import {
  getSafeOAuthErrorMessage,
  signInSchema,
  type SignInFormValues,
} from '../schemas/auth-schemas'
import { AuthShell } from './auth-shell'
import { GoogleAuthButton } from './google-auth-button'

export function SignInView() {
  const searchParams = useSearchParams()
  const { login, loginMutation } = useAuth({ enabled: false })
  const [formError, setFormError] = React.useState<string | null>(null)

  const returnUrl = searchParams.get('returnUrl')
  const oauthError = getSafeOAuthErrorMessage(searchParams.get('error'))
  const resetSuccess = searchParams.get('reset') === 'success'
  const verifiedSuccess = searchParams.get('verified') === 'true'
  const sessionExpired = searchParams.get('expired') === 'true'

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<SignInFormValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  })

  const onSubmit = async (values: SignInFormValues) => {
    setFormError(null)
    try {
      await login(
        {
          email: values.email.trim().toLowerCase(),
          password: values.password,
        },
        returnUrl
      )
    } catch (error) {
      const parsed = extractApiError(error, 'Invalid email or password')
      for (const [field, msg] of Object.entries(parsed.fieldErrors)) {
        if (field === 'email' || field === 'password') {
          setError(field, { message: msg })
        }
      }
      setFormError(parsed.message)
    }
  }

  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Sign in to Meetora"
      description="Pick up where your team left off."
      footer={
        <>
          New to Meetora?{' '}
          <Link
            href={
              returnUrl
                ? `/auth/sign-up?returnUrl=${encodeURIComponent(returnUrl)}`
                : '/auth/sign-up'
            }
            className="font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded"
          >
            Create an account
          </Link>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {resetSuccess ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-success/25 bg-success-soft px-4 py-3 text-sm text-success-foreground"
          >
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
            <span>Password updated. Sign in with your new password.</span>
          </div>
        ) : null}

        {verifiedSuccess ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-success/25 bg-success-soft px-4 py-3 text-sm text-success-foreground"
          >
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
            <span>Email verified! Sign in to access your workspace.</span>
          </div>
        ) : null}

        {sessionExpired ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-info/25 bg-info-soft px-4 py-3 text-sm text-info-foreground"
          >
            <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
            <span>Your session expired. Please sign in again to continue.</span>
          </div>
        ) : null}

        {oauthError ? <InlineErrorBanner message={oauthError} /> : null}
        {formError ? <InlineErrorBanner message={formError} /> : null}

        <GoogleAuthButton label="Sign in with Google" />

        <div className="relative my-1 flex items-center">
          <div className="flex-1 border-t border-subtle" />
          <span className="px-3 text-xs font-medium text-ink-muted">
            or continue with email
          </span>
          <div className="flex-1 border-t border-subtle" />
        </div>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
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

          <div className="flex flex-col gap-1.5">
            <PasswordInput
              label="Password"
              autoComplete="current-password"
              placeholder="Enter your password"
              required
              error={errors.password?.message}
              {...register('password')}
            />
            <div className="flex justify-end">
              <Link
                href="/auth/forgot-password"
                className="text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded"
              >
                Forgot password?
              </Link>
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="mt-1 w-full"
            isLoading={loginMutation.isPending}
            loadingText="Signing in..."
          >
            Sign in
          </Button>
        </form>
      </div>
    </AuthShell>
  )
}
