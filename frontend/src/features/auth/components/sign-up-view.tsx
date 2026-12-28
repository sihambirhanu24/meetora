'use client'

import * as React from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertTriangle, CheckCircle2, Mail, User as UserIcon } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { Button } from '@/components/ui/button'
import { InlineErrorBanner } from '@/components/ui/error-state'
import { toast } from '@/components/ui/toaster'
import { extractApiError } from '@/lib/api/error'
import { useAuth } from '../hooks/use-auth'
import { signUpSchema, type SignUpFormValues } from '../schemas/auth-schemas'
import { AuthShell } from './auth-shell'
import { GoogleAuthButton } from './google-auth-button'
import { PasswordStrengthMeter } from './password-strength-meter'

const RESEND_COOLDOWN_SECONDS = 60

export function SignUpView() {
  const searchParams = useSearchParams()
  const returnUrl = searchParams.get('returnUrl')
  const {
    register: registerUser,
    registerMutation,
    resendVerification,
    resendVerificationMutation,
  } = useAuth({ enabled: false })

  const [formError, setFormError] = React.useState<string | null>(null)
  const [registeredEmail, setRegisteredEmail] = React.useState<string | null>(null)
  const [verificationEmailSent, setVerificationEmailSent] = React.useState(true)
  const [emailProviderConfigured, setEmailProviderConfigured] = React.useState(true)
  const [cooldown, setCooldown] = React.useState(0)

  React.useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors },
  } = useForm<SignUpFormValues>({
    resolver: zodResolver(signUpSchema),
    mode: 'onTouched',
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      password: '',
      confirmPassword: '',
      acceptTerms: false,
    },
  })

  const passwordValue = watch('password')

  const onSubmit = async (values: SignUpFormValues) => {
    setFormError(null)
    const normalizedEmail = values.email.trim().toLowerCase()

    try {
      const result = await registerUser({
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        email: normalizedEmail,
        password: values.password,
      })
      setVerificationEmailSent(result?.emailSent !== false)
      setEmailProviderConfigured(result?.emailProviderConfigured !== false)
      setRegisteredEmail(normalizedEmail)
      setCooldown(result?.emailSent === false ? 0 : RESEND_COOLDOWN_SECONDS)
    } catch (error) {
      const parsed = extractApiError(error, 'Could not create your account.')
      if (parsed.status === 409) {
        setError('email', {
          message: 'An account with this email already exists.',
        })
      } else {
        for (const [field, msg] of Object.entries(parsed.fieldErrors)) {
          if (
            field === 'firstName' ||
            field === 'lastName' ||
            field === 'email' ||
            field === 'password'
          ) {
            setError(field, { message: msg })
          }
        }
      }
      setFormError(parsed.message)
    }
  }

  const handleResend = async () => {
    if (!registeredEmail || cooldown > 0 || resendVerificationMutation.isPending) {
      return
    }
    try {
      const res = await resendVerification({ email: registeredEmail })
      toast.success(res.message || 'Verification email sent')
      setCooldown(RESEND_COOLDOWN_SECONDS)
    } catch (error) {
      const parsed = extractApiError(error)
      toast.error(parsed.message)
    }
  }

  if (registeredEmail) {
    return (
      <AuthShell
        eyebrow={verificationEmailSent ? 'Almost there' : 'Account created'}
        title={
          verificationEmailSent
            ? 'Check your email'
            : 'Verification email not sent'
        }
        description={
          verificationEmailSent
            ? 'We sent a verification link to finish activating your account.'
            : 'Your account is ready, but email delivery failed right now.'
        }
      >
        <div className="flex flex-col items-center gap-4 text-center">
          <span
            className={
              verificationEmailSent
                ? 'inline-flex size-14 items-center justify-center rounded-2xl border border-success/25 bg-success-soft text-success'
                : 'inline-flex size-14 items-center justify-center rounded-2xl border border-warning/30 bg-warning-soft text-warning-foreground'
            }
          >
            {verificationEmailSent ? (
              <CheckCircle2 className="size-7" aria-hidden="true" />
            ) : (
              <AlertTriangle className="size-7" aria-hidden="true" />
            )}
          </span>

          <p className="text-sm leading-relaxed text-ink-secondary">
            {verificationEmailSent ? (
              <>
                A verification link was sent to{' '}
                <strong className="font-semibold text-ink-primary">
                  {registeredEmail}
                </strong>
                . Click the link inside to unlock meetings, workspaces, and
                invitations.
              </>
            ) : !emailProviderConfigured ? (
              <>
                We created your account for{' '}
                <strong className="font-semibold text-ink-primary">
                  {registeredEmail}
                </strong>
                . Email verification delivery is currently unavailable on this
                server, so your account remains unverified until email delivery
                is configured.
              </>
            ) : (
              <>
                We created your account for{' '}
                <strong className="font-semibold text-ink-primary">
                  {registeredEmail}
                </strong>
                , but could not send the verification email yet. You can sign in
                now and resend the verification email later.
              </>
            )}
          </p>

          <div className="mt-2 flex w-full flex-col gap-2.5">
            <Button variant="primary" size="lg" className="w-full" asChild>
              <Link
                href={
                  returnUrl
                    ? `/auth/sign-in?returnUrl=${encodeURIComponent(returnUrl)}`
                    : '/auth/sign-in'
                }
              >
                Continue to Sign in
              </Link>
            </Button>

            {emailProviderConfigured ? (
              <Button
                variant="secondary"
                size="md"
                className="w-full"
                onClick={handleResend}
                isLoading={resendVerificationMutation.isPending}
                disabled={cooldown > 0}
              >
                {cooldown > 0
                  ? `Resend verification email in ${cooldown}s`
                  : 'Resend verification email'}
              </Button>
            ) : null}
          </div>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      eyebrow="Get started"
      title="Create your account"
      description="Start running calmer meetings and team workspaces with Meetora."
      footer={
        <>
          Already have an account?{' '}
          <Link
            href={
              returnUrl
                ? `/auth/sign-in?returnUrl=${encodeURIComponent(returnUrl)}`
                : '/auth/sign-in'
            }
            className="font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded"
          >
            Sign in
          </Link>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {formError ? <InlineErrorBanner message={formError} /> : null}

        <GoogleAuthButton label="Sign up with Google" />

        <div className="relative my-1 flex items-center">
          <div className="flex-1 border-t border-subtle" />
          <span className="px-3 text-xs font-medium text-ink-muted">
            or register with email
          </span>
          <div className="flex-1 border-t border-subtle" />
        </div>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="First name"
              autoComplete="given-name"
              placeholder="Ada"
              leftIcon={<UserIcon />}
              required
              error={errors.firstName?.message}
              {...register('firstName')}
            />
            <Input
              label="Last name"
              autoComplete="family-name"
              placeholder="Lovelace"
              required
              error={errors.lastName?.message}
              {...register('lastName')}
            />
          </div>

          <Input
            label="Work email"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            leftIcon={<Mail />}
            required
            error={errors.email?.message}
            {...register('email')}
          />

          <div>
            <PasswordInput
              label="Password"
              autoComplete="new-password"
              placeholder="Create a strong password"
              required
              error={errors.password?.message}
              {...register('password')}
            />
            <PasswordStrengthMeter password={passwordValue} />
          </div>

          <PasswordInput
            label="Confirm password"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            required
            error={errors.confirmPassword?.message}
            {...register('confirmPassword')}
          />

          <div className="flex flex-col gap-1.5">
            <label className="flex items-start gap-2.5 text-xs leading-relaxed text-ink-secondary cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5 size-4 rounded border-strong text-primary focus:ring-2 focus:ring-ring/40"
                {...register('acceptTerms')}
              />
              <span>
                I agree to the{' '}
                <Link
                  href="/terms"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-primary hover:underline"
                >
                  Terms of Service
                </Link>{' '}
                and{' '}
                <Link
                  href="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-primary hover:underline"
                >
                  Privacy Policy
                </Link>
                .
              </span>
            </label>
            {errors.acceptTerms ? (
              <p role="alert" className="text-xs font-medium text-danger-foreground">
                {errors.acceptTerms.message}
              </p>
            ) : null}
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="mt-1 w-full"
            isLoading={registerMutation.isPending}
            loadingText="Creating account..."
          >
            Create account
          </Button>
        </form>
      </div>
    </AuthShell>
  )
}
