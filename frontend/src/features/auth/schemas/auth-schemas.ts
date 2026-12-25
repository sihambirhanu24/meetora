import { z } from 'zod'
import { PASSWORD_REQUIREMENTS } from '@/lib/validation/password'

const emailSchema = z
  .string()
  .trim()
  .min(1, 'Email is required')
  .email('Enter a valid email address')

const strongPasswordSchema = z
  .string()
  .min(
    PASSWORD_REQUIREMENTS.minLength,
    `Password must be at least ${PASSWORD_REQUIREMENTS.minLength} characters`
  )
  .max(
    PASSWORD_REQUIREMENTS.maxLength,
    `Password must not exceed ${PASSWORD_REQUIREMENTS.maxLength} characters`
  )
  .regex(PASSWORD_REQUIREMENTS.pattern, PASSWORD_REQUIREMENTS.description)

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
})

export type SignInFormValues = z.infer<typeof signInSchema>

export const signUpSchema = z
  .object({
    firstName: z
      .string()
      .trim()
      .min(1, 'First name is required')
      .max(50, 'First name must be 50 characters or fewer'),
    lastName: z
      .string()
      .trim()
      .min(1, 'Last name is required')
      .max(50, 'Last name must be 50 characters or fewer'),
    email: emailSchema,
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
    acceptTerms: z.boolean().refine((val) => val === true, {
      message: 'Please accept the Terms of Service and Privacy Policy',
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

export type SignUpFormValues = z.infer<typeof signUpSchema>

export const forgotPasswordSchema = z.object({
  email: emailSchema,
})

export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>

export const resetPasswordSchema = z
  .object({
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>

export const resendVerificationSchema = z.object({
  email: emailSchema,
})

export type ResendVerificationFormValues = z.infer<
  typeof resendVerificationSchema
>

/**
 * Safe allowlist mapping backend OAuth/redirect ?error= codes to clear copy.
 * Never renders arbitrary raw query strings into the DOM.
 */
export const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  oauth_state_invalid:
    'Your Google sign-in session expired or could not be verified. Please try again.',
  account_exists_link_required:
    'An account with this email already exists. Sign in with your password, then connect Google in Settings.',
  google_already_linked:
    'That Google account is already linked to another Meetora account.',
  google_email_unverified:
    'Your Google email address is not verified. Verify it with Google and try again.',
  account_inactive:
    'This account is currently suspended or disabled. Please contact support.',
  oauth_link_expired:
    'Your Google linking request expired. Please confirm your password in Settings and try again.',
  oauth_link_invalid:
    'Could not complete Google account linking. Please try again.',
  oauth_cancelled:
    'Google sign-in was cancelled. You can try again anytime or sign in with email.',
  oauth_failed:
    'Google sign-in could not be completed. Please try again or sign in with email.',
}

export function getSafeOAuthErrorMessage(code?: string | null): string | null {
  if (!code) return null
  return OAUTH_ERROR_MESSAGES[code] ?? OAUTH_ERROR_MESSAGES.oauth_failed
}
