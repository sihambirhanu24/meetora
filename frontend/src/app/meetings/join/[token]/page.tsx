'use client'

import * as React from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { Calendar, Clock, Video, AlertTriangle, Loader2 } from 'lucide-react'
import { BrandLogo } from '@/components/layout/brand-logo'
import { MeetingStatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { meetingsApi } from '@/features/meetings/api/meetings-api'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { extractApiError } from '@/lib/api/error'
import type { Meeting } from '@/features/meetings/types'

export default function JoinMeetingByShareLinkPage() {
  const params = useParams()
  const router = useRouter()
  const token = String(params?.token ?? '').trim()
  const { user, isLoading: authLoading } = useAuth({ enabled: true })

  const [meeting, setMeeting] = React.useState<Meeting | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (authLoading) return
    if (!token) {
      setErrorMessage('Invalid meeting invitation link.')
      setIsLoading(false)
      return
    }
    if (!user) {
      setIsLoading(false)
      return
    }

    let active = true
    setIsLoading(true)
    setErrorMessage(null)

    meetingsApi
      .validateShareToken(token)
      .then((data) => {
        if (!active) return
        setMeeting(data)
      })
      .catch((err) => {
        if (!active) return
        setErrorMessage(
          extractApiError(
            err,
            'This meeting link is invalid, expired, or requires authorization.'
          ).message
        )
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [token, user, authLoading])

  const handleJoin = () => {
    if (!meeting) return
    const target = `/meetings/${meeting.id}`
    if (!user && !authLoading) {
      router.push(`/auth/sign-in?returnUrl=${encodeURIComponent(target)}`)
      return
    }
    router.push(target)
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12">
      <div className="mb-8">
        <BrandLogo />
      </div>

      <Card className="w-full max-w-md shadow-lg">
        {isLoading || authLoading ? (
          <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
            <Loader2 className="size-8 animate-spin text-primary" aria-hidden="true" />
            <p className="text-sm text-ink-secondary">
              Checking meeting invitation link...
            </p>
          </CardContent>
        ) : !user ? (
          <>
            <CardHeader className="items-center text-center">
              <span className="mb-2 inline-flex size-12 items-center justify-center rounded-2xl border border-primary/25 bg-accent-soft text-primary">
                <Video className="size-6" aria-hidden="true" />
              </span>
              <CardTitle>Sign in to join meeting</CardTitle>
              <CardDescription>
                Sign in with your Meetora account to verify this invitation and
                enter the meeting lobby.
              </CardDescription>
            </CardHeader>
            <CardFooter className="flex flex-col gap-2.5">
              <Button asChild size="lg" className="w-full">
                <Link
                  href={`/auth/sign-in?returnUrl=${encodeURIComponent(`/meetings/join/${token}`)}`}
                >
                  Sign in to continue
                </Link>
              </Button>
              <Button asChild variant="secondary" className="w-full">
                <Link
                  href={`/auth/sign-up?returnUrl=${encodeURIComponent(`/meetings/join/${token}`)}`}
                >
                  Create an account
                </Link>
              </Button>
            </CardFooter>
          </>
        ) : errorMessage || !meeting ? (
          <>
            <CardHeader className="items-center text-center">
              <span className="mb-2 inline-flex size-12 items-center justify-center rounded-2xl border border-danger/25 bg-danger-soft text-danger">
                <AlertTriangle className="size-6" aria-hidden="true" />
              </span>
              <CardTitle>Meeting link unavailable</CardTitle>
              <CardDescription>
                {errorMessage || 'We could not locate this meeting.'}
              </CardDescription>
            </CardHeader>
            <CardFooter className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <Button asChild variant="secondary" className="w-full sm:w-auto">
                <Link href="/auth/sign-in">Sign in</Link>
              </Button>
              <Button asChild className="w-full sm:w-auto">
                <Link href="/">Return home</Link>
              </Button>
            </CardFooter>
          </>
        ) : (
          <>
            <CardHeader>
              <div className="mb-2 flex items-center justify-between gap-2">
                <MeetingStatusBadge status={meeting.status} />
                {meeting.host ? (
                  <span className="truncate text-xs text-ink-muted">
                    Hosted by {meeting.host.firstName} {meeting.host.lastName}
                  </span>
                ) : null}
              </div>
              <CardTitle>{meeting.title}</CardTitle>
              {meeting.description ? (
                <CardDescription>{meeting.description}</CardDescription>
              ) : null}
            </CardHeader>
            <CardContent className="flex flex-col gap-2.5 text-sm text-ink-secondary">
              {meeting.startTime ? (
                <div className="flex items-center gap-2">
                  <Calendar className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
                  <span>{new Date(meeting.startTime).toLocaleDateString()}</span>
                </div>
              ) : null}
              {meeting.startTime && meeting.endTime ? (
                <div className="flex items-center gap-2">
                  <Clock className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
                  <span>
                    {new Date(meeting.startTime).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    –{' '}
                    {new Date(meeting.endTime).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ) : null}
            </CardContent>
            <CardFooter className="flex flex-col gap-2.5">
              {meeting.status === 'cancelled' || meeting.status === 'completed' ? (
                <p className="w-full rounded-lg bg-surface-muted px-3 py-2 text-center text-xs text-ink-secondary">
                  This meeting has {meeting.status}.
                </p>
              ) : (
                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  onClick={handleJoin}
                  disabled={authLoading}
                >
                  <Video className="size-4" aria-hidden="true" />
                  {user ? 'Join meeting' : 'Sign in to join meeting'}
                </Button>
              )}
              <Button asChild variant="ghost" size="sm" className="w-full">
                <Link href={user ? '/meetings' : '/'}>
                  {user ? 'Go to Meetings' : 'Back to Meetora'}
                </Link>
              </Button>
            </CardFooter>
          </>
        )}
      </Card>
    </div>
  )
}
