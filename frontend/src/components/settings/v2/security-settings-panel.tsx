'use client'

import * as React from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Link2,
  Loader2,
  LogOut,
  MailCheck,
  Monitor,
  ShieldAlert,
  Smartphone,
  Trash2,
  Unlink,
} from 'lucide-react'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  ConfirmDialog,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorState, InlineErrorBanner } from '@/components/ui/error-state'
import { toast } from '@/components/ui/toaster'
import { PasswordStrengthMeter } from '@/features/auth/components/password-strength-meter'
import { authApi } from '@/features/auth/api/auth-api'
import {
  AUTH_QUERY_KEY,
  useAuthCapabilities,
} from '@/features/auth/hooks/use-auth'
import { getSafeOAuthErrorMessage } from '@/features/auth/schemas/auth-schemas'
import type { SessionItem, User } from '@/features/auth/types'
import { profileApi } from '@/features/profile/api/profile-api'
import { extractApiError } from '@/lib/api/error'
import { getGoogleOAuthStartUrl } from '@/lib/config/env'
import {
  PASSWORD_REQUIREMENTS,
  validatePasswordStrength,
} from '@/lib/validation/password'

const SESSIONS_QUERY_KEY = ['auth-sessions'] as const

function parseDeviceLabel(deviceInfo?: string | null): {
  label: string
  isMobile: boolean
} {
  if (!deviceInfo) return { label: 'Unknown device', isMobile: false }
  const ua = deviceInfo.toLowerCase()
  const isMobile = /iphone|ipad|android|mobile/.test(ua)

  let browser = 'Browser'
  if (ua.includes('edg/')) browser = 'Edge'
  else if (ua.includes('chrome/') && !ua.includes('edg/')) browser = 'Chrome'
  else if (ua.includes('firefox/')) browser = 'Firefox'
  else if (ua.includes('safari/') && !ua.includes('chrome/')) browser = 'Safari'

  let os = ''
  if (ua.includes('mac os x') || ua.includes('macintosh')) os = 'macOS'
  else if (ua.includes('windows')) os = 'Windows'
  else if (ua.includes('iphone')) os = 'iPhone'
  else if (ua.includes('ipad')) os = 'iPad'
  else if (ua.includes('android')) os = 'Android'
  else if (ua.includes('linux')) os = 'Linux'

  return {
    label: os ? `${browser} on ${os}` : browser,
    isMobile,
  }
}

function formatDateTime(value?: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export interface SecuritySettingsPanelProps {
  user: User
}

export function SecuritySettingsPanel({ user }: SecuritySettingsPanelProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()

  // Google OAuth redirect feedback (allowlisted only — never render raw query strings)
  const googleLinkedParam = searchParams.get('google') === 'linked'
  const oauthErrorMessage = getSafeOAuthErrorMessage(searchParams.get('error'))

  const hasPassword = user.hasPassword !== false
  const isGoogleLinked = Boolean(user.googleLinked)
  const { emailDeliveryConfigured, capabilitiesLoaded } = useAuthCapabilities()

  // --- Email Verification (6-digit OTP code) ---
  const [sendingCode, setSendingCode] = React.useState(false)
  const [codeSent, setCodeSent] = React.useState(false)
  const [verificationCode, setVerificationCode] = React.useState('')
  const [verifyingCode, setVerifyingCode] = React.useState(false)
  const [codeError, setCodeError] = React.useState<string | null>(null)
  const [resendCooldown, setResendCooldown] = React.useState(0)

  React.useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = window.setTimeout(() => setResendCooldown((c) => c - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [resendCooldown])

  const handleSendVerificationCode = async () => {
    if (sendingCode || resendCooldown > 0) return
    setCodeError(null)
    setSendingCode(true)
    try {
      const res = await authApi.sendVerificationCode()
      if (res.alreadyVerified) {
        queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY })
        toast.success('Your email is already verified.')
        return
      }
      setCodeSent(true)
      setVerificationCode('')
      setResendCooldown(60)
      toast.success(
        `Verification code sent to ${user.email}. Check your inbox.`
      )
    } catch (err) {
      const msg = extractApiError(
        err,
        'Could not send verification code'
      ).message
      setCodeError(msg)
      toast.error(msg)
    } finally {
      setSendingCode(false)
    }
  }

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault()
    if (verifyingCode) return
    const trimmed = verificationCode.trim()
    if (!/^\d{6}$/.test(trimmed)) {
      setCodeError('Enter the 6-digit code sent to your email.')
      return
    }
    setCodeError(null)
    setVerifyingCode(true)
    try {
      const res = await authApi.verifyEmailCode(trimmed)
      if (res.user) {
        queryClient.setQueryData(AUTH_QUERY_KEY, res.user)
      }
      queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY })
      setCodeSent(false)
      setVerificationCode('')
      toast.success('Email verified! All features are now unlocked.')
    } catch (err) {
      setCodeError(
        extractApiError(err, 'Invalid or expired verification code').message
      )
    } finally {
      setVerifyingCode(false)
    }
  }

  // --- Change Password ---
  const [currentPassword, setCurrentPassword] = React.useState('')
  const [newPassword, setNewPassword] = React.useState('')
  const [confirmPassword, setConfirmPassword] = React.useState('')
  const [passwordError, setPasswordError] = React.useState<string | null>(null)
  const [changingPassword, setChangingPassword] = React.useState(false)

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setPasswordError(null)

    if (!currentPassword) {
      setPasswordError('Enter your current password.')
      return
    }
    if (!validatePasswordStrength(newPassword)) {
      setPasswordError(PASSWORD_REQUIREMENTS.description)
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.')
      return
    }
    if (newPassword === currentPassword) {
      setPasswordError('New password must be different from your current password.')
      return
    }

    setChangingPassword(true)
    try {
      await authApi.changePassword({ currentPassword, newPassword })
      queryClient.clear()
      toast.success('Password changed. Please sign in again.')
      router.replace('/auth/sign-in')
    } catch (err) {
      setPasswordError(
        extractApiError(err, 'Could not change password').message
      )
    } finally {
      setChangingPassword(false)
    }
  }

  // --- Google Account Linking (D8) ---
  const [linkDialogMode, setLinkDialogMode] = React.useState<
    'connect' | 'disconnect' | null
  >(null)
  const [linkPassword, setLinkPassword] = React.useState('')
  const [linkError, setLinkError] = React.useState<string | null>(null)
  const [linkSubmitting, setLinkSubmitting] = React.useState(false)

  const closeLinkDialog = (open: boolean) => {
    if (!open && !linkSubmitting) {
      setLinkDialogMode(null)
      setLinkPassword('')
      setLinkError(null)
    }
  }

  const handleGoogleLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLinkError(null)
    if (!linkPassword) {
      setLinkError('Enter your current password to continue.')
      return
    }

    setLinkSubmitting(true)
    try {
      if (linkDialogMode === 'connect') {
        await authApi.prepareGoogleLink(linkPassword)
        window.location.assign(getGoogleOAuthStartUrl())
        return
      }
      if (linkDialogMode === 'disconnect') {
        await authApi.unlinkGoogle(linkPassword)
        await queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY })
        setLinkDialogMode(null)
        setLinkPassword('')
        toast.success('Google account disconnected')
      }
    } catch (err) {
      setLinkError(
        extractApiError(
          err,
          linkDialogMode === 'connect'
            ? 'Could not start Google account linking'
            : 'Could not disconnect Google account'
        ).message
      )
    } finally {
      setLinkSubmitting(false)
    }
  }

  // --- Active Sessions ---
  const {
    data: sessions,
    isLoading: sessionsLoading,
    error: sessionsError,
    refetch: refetchSessions,
  } = useQuery({
    queryKey: SESSIONS_QUERY_KEY,
    queryFn: authApi.getSessions,
  })

  const [sessionToRevoke, setSessionToRevoke] =
    React.useState<SessionItem | null>(null)
  const [revokingSession, setRevokingSession] = React.useState(false)
  const [confirmLogoutAll, setConfirmLogoutAll] = React.useState(false)
  const [loggingOutAll, setLoggingOutAll] = React.useState(false)

  const handleRevokeSession = async () => {
    if (!sessionToRevoke) return
    setRevokingSession(true)
    try {
      const wasCurrent = Boolean(sessionToRevoke.isCurrent)
      await authApi.revokeSession(sessionToRevoke.id)
      setSessionToRevoke(null)
      if (wasCurrent) {
        queryClient.clear()
        toast.success('Session revoked. Please sign in again.')
        router.replace('/auth/sign-in')
        return
      }
      await queryClient.invalidateQueries({ queryKey: SESSIONS_QUERY_KEY })
      toast.success('Session revoked')
    } catch (err) {
      toast.error(extractApiError(err, 'Could not revoke session').message)
    } finally {
      setRevokingSession(false)
    }
  }

  const handleLogoutAll = async () => {
    setLoggingOutAll(true)
    try {
      await authApi.logoutAll()
    } catch {
      // Even if request fails transiently, clear local state only on actual success
      setLoggingOutAll(false)
      setConfirmLogoutAll(false)
      toast.error('Could not sign out of all devices. Please try again.')
      return
    }
    queryClient.clear()
    toast.success('Signed out of all devices')
    router.replace('/auth/sign-in')
  }

  // --- Delete Account ---
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false)
  const [deletePassword, setDeletePassword] = React.useState('')
  const [deleteConfirmText, setDeleteConfirmText] = React.useState('')
  const [deleteError, setDeleteError] = React.useState<string | null>(null)
  const [deletingAccount, setDeletingAccount] = React.useState(false)

  const closeDeleteDialog = (open: boolean) => {
    if (!open && !deletingAccount) {
      setDeleteDialogOpen(false)
      setDeletePassword('')
      setDeleteConfirmText('')
      setDeleteError(null)
    }
  }

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault()
    setDeleteError(null)

    if (hasPassword && !deletePassword) {
      setDeleteError('Enter your current password to delete your account.')
      return
    }
    if (!hasPassword && deleteConfirmText !== 'DELETE') {
      setDeleteError('Type DELETE in all caps to confirm account deletion.')
      return
    }

    setDeletingAccount(true)
    try {
      await profileApi.deleteAccount(
        hasPassword
          ? { currentPassword: deletePassword }
          : { confirmation: deleteConfirmText }
      )
      queryClient.clear()
      toast.success('Your account has been permanently deleted')
      router.replace('/auth/sign-in')
    } catch (err) {
      setDeleteError(
        extractApiError(err, 'Could not delete account').message
      )
      setDeletingAccount(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* OAuth link feedback banners */}
      {googleLinkedParam ? (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-success/25 bg-success-soft px-4 py-3 text-sm text-success-foreground"
        >
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          <span>Your Google account is now connected to Meetora.</span>
        </div>
      ) : null}
      {oauthErrorMessage ? (
        <InlineErrorBanner message={oauthErrorMessage} />
      ) : null}

      {/* Email Verification */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MailCheck className="size-4 text-primary" aria-hidden="true" />
            Email Verification
          </CardTitle>
          <CardDescription>
            Verified email addresses unlock workspace creation, member
            invitations, and scheduling features.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-sm font-medium text-ink-primary">
                {user.email}
              </span>
              {user.emailVerified ? (
                <Badge variant="success" dot>
                  Verified
                </Badge>
              ) : (
                <Badge variant="warning" dot>
                  Unverified
                </Badge>
              )}
            </div>
            {!user.emailVerified && emailDeliveryConfigured ? (
              <Button
                type="button"
                variant={codeSent ? 'secondary' : 'primary'}
                size="sm"
                isLoading={sendingCode}
                disabled={resendCooldown > 0}
                onClick={handleSendVerificationCode}
              >
                {resendCooldown > 0
                  ? `Resend code in ${resendCooldown}s`
                  : codeSent
                    ? 'Resend code'
                    : 'Verify email'}
              </Button>
            ) : null}
          </div>
          {!user.emailVerified && emailDeliveryConfigured && codeSent ? (
            <form
              onSubmit={handleVerifyCode}
              noValidate
              className="mt-4 flex flex-col gap-3 rounded-xl border border-subtle bg-surface-muted/40 p-4"
            >
              <p className="text-xs text-ink-secondary">
                Enter the 6-digit verification code we sent to{' '}
                <span className="font-medium text-ink-primary">
                  {user.email}
                </span>
                . It expires in 10 minutes.
              </p>
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <Input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  aria-label="6-digit verification code"
                  placeholder="000000"
                  value={verificationCode}
                  onChange={(e) => {
                    const digitsOnly = e.target.value
                      .replace(/\D/g, '')
                      .slice(0, 6)
                    setVerificationCode(digitsOnly)
                    if (codeError) setCodeError(null)
                  }}
                  className="max-w-[180px] text-center font-mono text-base tracking-[0.35em]"
                  autoFocus
                />
                <Button
                  type="submit"
                  size="sm"
                  isLoading={verifyingCode}
                  disabled={verificationCode.length !== 6}
                >
                  Confirm code
                </Button>
              </div>
              {codeError ? (
                <InlineErrorBanner message={codeError} />
              ) : null}
            </form>
          ) : null}
          {!user.emailVerified && emailDeliveryConfigured && !codeSent && codeError ? (
            <div className="mt-3">
              <InlineErrorBanner message={codeError} />
            </div>
          ) : null}
          {!user.emailVerified && capabilitiesLoaded && !emailDeliveryConfigured ? (
            <div
              role="status"
              className="mt-3 flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning-soft px-3.5 py-2.5 text-xs leading-relaxed text-warning-foreground"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
              <div className="space-y-1">
                <p>
                  Email delivery is not configured on this server yet, so
                  verification codes cannot be sent to your inbox. Configure
                  SMTP (<code className="font-mono">EMAIL_PROVIDER=smtp</code>)
                  to enable the <strong>Verify email</strong> code button.
                </p>
                {!isGoogleLinked ? (
                  <p className="text-warning-foreground/90">
                    New accounts created via Google Sign-In are verified
                    automatically through Google. You can also connect a Google
                    account with the same verified email in{' '}
                    <span className="font-medium">Google Account</span> below to
                    verify this account without replacing your password.
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Change Password */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="size-4 text-primary" aria-hidden="true" />
            Password
          </CardTitle>
          <CardDescription>
            {hasPassword
              ? 'Use a strong, unique password. Changing your password signs out all active sessions.'
              : 'This account uses Google Sign-In and does not have a local password.'}
          </CardDescription>
        </CardHeader>
        {hasPassword ? (
          <form onSubmit={handleChangePassword} noValidate>
            <CardContent className="flex flex-col gap-4">
              {passwordError ? (
                <InlineErrorBanner message={passwordError} />
              ) : null}
              <PasswordInput
                label="Current password"
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value)
                  if (passwordError) setPasswordError(null)
                }}
                autoComplete="current-password"
                className="max-w-md"
              />
              <div className="max-w-md">
                <PasswordInput
                  label="New password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value)
                    if (passwordError) setPasswordError(null)
                  }}
                  autoComplete="new-password"
                />
                <PasswordStrengthMeter password={newPassword} />
              </div>
              <PasswordInput
                label="Confirm new password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value)
                  if (passwordError) setPasswordError(null)
                }}
                autoComplete="new-password"
                className="max-w-md"
              />
              {user.passwordChangedAt ? (
                <p className="text-xs text-ink-muted">
                  Last changed: {formatDateTime(user.passwordChangedAt)}
                </p>
              ) : null}
            </CardContent>
            <CardFooter className="flex items-center justify-between gap-3 border-t border-subtle bg-surface-muted/40 py-3.5">
              <span className="text-xs text-ink-muted">
                All devices will need to sign back in after updating.
              </span>
              <Button
                type="submit"
                size="sm"
                isLoading={changingPassword}
                disabled={!currentPassword || !newPassword || !confirmPassword}
              >
                Update password
              </Button>
            </CardFooter>
          </form>
        ) : (
          <CardContent>
            <p className="text-xs text-ink-secondary">
              You sign in securely through your linked Google account
              {user.googleEmail ? ` (${user.googleEmail})` : ''}.
            </p>
          </CardContent>
        )}
      </Card>

      {/* Google Account Linking */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Link2 className="size-4 text-primary" aria-hidden="true" />
            Google Account
          </CardTitle>
          <CardDescription>
            Explicitly link or unlink Google Sign-In. Reauthentication is
            required to protect your account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-ink-primary">
                  {isGoogleLinked ? 'Connected' : 'Not connected'}
                </span>
                <Badge variant={isGoogleLinked ? 'success' : 'default'} dot>
                  {isGoogleLinked ? 'Linked' : 'Unlinked'}
                </Badge>
              </div>
              {isGoogleLinked ? (
                <p className="mt-1 text-xs text-ink-secondary">
                  {user.googleEmail || 'Google account linked'}
                  {user.googleLinkedAt
                    ? ` · Linked ${formatDateTime(user.googleLinkedAt)}`
                    : ''}
                </p>
              ) : (
                <p className="mt-1 text-xs text-ink-secondary">
                  Connect Google so you can sign in with one click using your
                  verified Google email.
                </p>
              )}
              {isGoogleLinked && !hasPassword ? (
                <p className="mt-1.5 text-xs text-warning-foreground">
                  Cannot disconnect Google while your account has no password
                  set, to prevent losing access.
                </p>
              ) : null}
            </div>

            {isGoogleLinked ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!hasPassword}
                onClick={() => setLinkDialogMode('disconnect')}
              >
                <Unlink className="size-4" aria-hidden="true" />
                Disconnect Google
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setLinkDialogMode('connect')}
              >
                <Link2 className="size-4" aria-hidden="true" />
                Connect Google
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Active Sessions */}
      <Card>
        <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Monitor className="size-4 text-primary" aria-hidden="true" />
              Active Sessions
            </CardTitle>
            <CardDescription>
              Devices currently signed into your Meetora account.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setConfirmLogoutAll(true)}
            disabled={!sessions || sessions.length === 0}
          >
            <LogOut className="size-3.5" aria-hidden="true" />
            Sign out all devices
          </Button>
        </CardHeader>
        <CardContent>
          {sessionsLoading ? (
            <div className="flex flex-col gap-3">
              {[1, 2].map((i) => (
                <Skeleton key={i} className="h-16 w-full rounded-xl" />
              ))}
            </div>
          ) : sessionsError ? (
            <ErrorState
              title="Could not load active sessions"
              description="Please try again to inspect your signed-in devices."
              onRetry={() => refetchSessions()}
            />
          ) : !sessions || sessions.length === 0 ? (
            <p className="text-xs text-ink-secondary">
              No active sessions found.
            </p>
          ) : (
            <ul className="divide-y divide-subtle rounded-xl border border-subtle">
              {sessions.map((session) => {
                const { label, isMobile } = parseDeviceLabel(session.deviceInfo)
                const Icon = isMobile ? Smartphone : Monitor
                return (
                  <li
                    key={session.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-ink-secondary">
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-ink-primary">
                            {label}
                          </span>
                          {session.isCurrent ? (
                            <Badge variant="primary" dot>
                              Current device
                            </Badge>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs text-ink-secondary">
                          {session.ipAddress
                            ? `IP ${session.ipAddress} · `
                            : ''}
                          Last active{' '}
                          {formatDateTime(
                            session.lastUsedAt || session.createdAt
                          )}
                        </p>
                        <p className="text-[11px] text-ink-muted">
                          Signed in {formatDateTime(session.createdAt)} ·
                          Expires {formatDateTime(session.expiresAt)}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="self-start text-danger-foreground hover:bg-danger-soft hover:text-danger-foreground sm:self-center"
                      onClick={() => setSessionToRevoke(session)}
                    >
                      Revoke
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Danger Zone — Delete Account */}
      <Card className="border-danger/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-danger-foreground">
            <ShieldAlert className="size-4" aria-hidden="true" />
            Danger Zone
          </CardTitle>
          <CardDescription>
            Permanently delete your Meetora account and revoke all active
            sessions. You must transfer or delete any shared workspaces you own
            first.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-ink-secondary">
              This action is irreversible and removes your profile and personal
              data.
            </p>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => setDeleteDialogOpen(true)}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Delete account
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Google Link / Unlink Reauth Dialog */}
      <Dialog open={linkDialogMode !== null} onOpenChange={closeLinkDialog}>
        <DialogContent size="sm">
          <form onSubmit={handleGoogleLinkSubmit} noValidate>
            <DialogHeader>
              <DialogTitle>
                {linkDialogMode === 'connect'
                  ? 'Confirm password to connect Google'
                  : 'Confirm password to disconnect Google'}
              </DialogTitle>
              <DialogDescription>
                {linkDialogMode === 'connect'
                  ? 'Enter your Meetora password before continuing to Google to link your account.'
                  : 'Enter your Meetora password to remove Google Sign-In from your account.'}
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-3">
              {linkError ? <InlineErrorBanner message={linkError} /> : null}
              <PasswordInput
                label="Current password"
                value={linkPassword}
                onChange={(e) => {
                  setLinkPassword(e.target.value)
                  if (linkError) setLinkError(null)
                }}
                autoComplete="current-password"
                autoFocus
              />
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                disabled={linkSubmitting}
                onClick={() => closeLinkDialog(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant={linkDialogMode === 'disconnect' ? 'destructive' : 'primary'}
                isLoading={linkSubmitting}
              >
                {linkDialogMode === 'connect'
                  ? 'Continue to Google'
                  : 'Disconnect'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Revoke Single Session */}
      <ConfirmDialog
        open={Boolean(sessionToRevoke)}
        onOpenChange={(open) => !open && setSessionToRevoke(null)}
        title={
          sessionToRevoke?.isCurrent
            ? 'Revoke your current session?'
            : 'Revoke this session?'
        }
        description={
          sessionToRevoke?.isCurrent
            ? 'You will be signed out of this browser immediately and redirected to sign in.'
            : 'That device will be signed out and will need to authenticate again.'
        }
        confirmLabel="Revoke session"
        variant="destructive"
        isLoading={revokingSession}
        onConfirm={handleRevokeSession}
      />

      {/* Sign Out All Devices */}
      <ConfirmDialog
        open={confirmLogoutAll}
        onOpenChange={setConfirmLogoutAll}
        title="Sign out of all devices?"
        description="Every active session — including this browser — will be revoked immediately."
        confirmLabel="Sign out all"
        variant="destructive"
        isLoading={loggingOutAll}
        onConfirm={handleLogoutAll}
      />

      {/* Delete Account Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={closeDeleteDialog}>
        <DialogContent size="sm">
          <form onSubmit={handleDeleteAccount} noValidate>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-danger-foreground">
                <AlertTriangle className="size-4" aria-hidden="true" />
                Delete your account?
              </DialogTitle>
              <DialogDescription>
                This permanently deletes your Meetora account and cannot be
                undone. Shared workspaces you own must be transferred or deleted
                first.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-3">
              {deleteError ? <InlineErrorBanner message={deleteError} /> : null}
              {hasPassword ? (
                <PasswordInput
                  label="Enter your current password"
                  value={deletePassword}
                  onChange={(e) => {
                    setDeletePassword(e.target.value)
                    if (deleteError) setDeleteError(null)
                  }}
                  autoComplete="current-password"
                  autoFocus
                />
              ) : (
                <Input
                  label='Type "DELETE" to confirm'
                  value={deleteConfirmText}
                  onChange={(e) => {
                    setDeleteConfirmText(e.target.value)
                    if (deleteError) setDeleteError(null)
                  }}
                  placeholder="DELETE"
                  autoFocus
                />
              )}
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                disabled={deletingAccount}
                onClick={() => closeDeleteDialog(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={
                  deletingAccount ||
                  (hasPassword ? !deletePassword : deleteConfirmText !== 'DELETE')
                }
              >
                {deletingAccount ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Deleting...
                  </>
                ) : (
                  'Permanently delete'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
