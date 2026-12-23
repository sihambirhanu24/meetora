'use client'

import { useCallback, useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { Loader2, ShieldAlert } from 'lucide-react'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { useMeeting } from '@/features/meetings/hooks/use-meetings'
import { meetingsApi } from '@/features/meetings/api/meetings-api'
import type { MeetingRoomPermissions } from '@/features/meetings/types'
import { extractApiError } from '@/lib/api/error'
import { Button } from '@/components/ui/button'
import { ErrorState } from '@/components/ui/error-state'
import { BrandLogo } from '@/components/layout/brand-logo'
import { EnhancedPreJoinScreen } from '@/components/meetings/EnhancedPreJoinScreen'
import { MeetingEndedView } from '@/components/meetings/room/meeting-ended-view'
import type { MeetingExitReason } from '@/components/meetings/room/types'
import type { LocalRecordingFile } from '@/components/meetings/room/use-local-recording'

// Code-split LiveKit room bundle so pre-join lobby renders without loading LiveKit upfront
const LiveMeetingRoom = dynamic(
  () =>
    import('@/components/meetings/room/live-meeting-room').then(
      (mod) => mod.LiveMeetingRoom
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-[#0A1931] text-[#F6FAFD]">
        <Loader2 className="size-8 animate-spin text-[#B3CFE5]" aria-hidden="true" />
        <p className="text-sm text-[#B3CFE5]">Loading meeting room...</p>
      </div>
    ),
  }
)

interface PreJoinConfig {
  audioEnabled: boolean
  videoEnabled: boolean
  displayName: string
  selectedAudioDevice?: string
  selectedVideoDevice?: string
}

export default function MeetingRoomPage() {
  const params = useParams()
  const router = useRouter()
  const { user, isLoading: authLoading } = useAuth()

  const meetingId = params.id as string
  const isPersonalRoom = meetingId.startsWith('personal-')

  const [actualMeetingId, setActualMeetingId] = useState<string | null>(
    isPersonalRoom ? null : meetingId
  )
  const [isJoiningPersonalRoom, setIsJoiningPersonalRoom] = useState(isPersonalRoom)
  const [personalRoomError, setPersonalRoomError] = useState<string | null>(null)

  const [showPreJoin, setShowPreJoin] = useState(true)
  const [userConfig, setUserConfig] = useState<PreJoinConfig | null>(null)

  const [livekitToken, setLivekitToken] = useState<string>('')
  const [livekitUrl, setLivekitUrl] = useState<string>('')
  const [initialPermissions, setInitialPermissions] =
    useState<MeetingRoomPermissions | undefined>(undefined)
  const [tokenError, setTokenError] = useState<string | null>(null)
  const [tokenErrorStatus, setTokenErrorStatus] = useState<number | undefined>(
    undefined
  )
  const [isFetchingToken, setIsFetchingToken] = useState(false)

  const [exitState, setExitState] = useState<{
    reason: MeetingExitReason
    durationSeconds: number
  } | null>(null)
  const [localRecording, setLocalRecording] =
    useState<LocalRecordingFile | null>(null)

  const {
    data: meeting,
    isLoading: meetingLoading,
    error: meetingError,
  } = useMeeting(actualMeetingId || '', { enabled: Boolean(user) })

  // Redirect unauthenticated users safely to sign-in with returnUrl
  useEffect(() => {
    if (!authLoading && !user) {
      router.replace(`/auth/sign-in?returnUrl=${encodeURIComponent(`/meetings/${meetingId}`)}`)
    }
  }, [authLoading, user, meetingId, router])

  // Join personal room via HttpOnly-cookie authenticated apiClient (no document.cookie reads)
  useEffect(() => {
    if (!isPersonalRoom || !isJoiningPersonalRoom || !user) return

    let active = true
    meetingsApi
      .joinPersonalRoom(meetingId)
      .then((joined) => {
        if (!active) return
        setActualMeetingId(joined.id)
        setIsJoiningPersonalRoom(false)
      })
      .catch((err) => {
        if (!active) return
        const parsed = extractApiError(err, 'Failed to join personal room')
        setPersonalRoomError(parsed.message)
        setIsJoiningPersonalRoom(false)
      })

    return () => {
      active = false
    }
  }, [isPersonalRoom, isJoiningPersonalRoom, meetingId, user])

  // Mint scoped LiveKit token via HttpOnly-cookie authenticated apiClient
  const fetchLivekitToken = useCallback(async (): Promise<string | null> => {
    if (!actualMeetingId) return null
    setIsFetchingToken(true)
    setTokenError(null)
    setTokenErrorStatus(undefined)
    try {
      const data = await meetingsApi.getLivekitToken(actualMeetingId)
      setLivekitToken(data.token)
      setLivekitUrl(data.livekitUrl)
      if (data.permissions) {
        setInitialPermissions(data.permissions)
      }
      return data.token
    } catch (err) {
      const parsed = extractApiError(err, 'Failed to connect to meeting room')
      setTokenError(parsed.message)
      setTokenErrorStatus(parsed.status)
      return null
    } finally {
      setIsFetchingToken(false)
    }
  }, [actualMeetingId])

  useEffect(() => {
    if (!actualMeetingId || !user || !userConfig || exitState) return
    if (livekitToken && livekitUrl) return
    fetchLivekitToken()
  }, [
    actualMeetingId,
    user,
    userConfig,
    exitState,
    livekitToken,
    livekitUrl,
    fetchLivekitToken,
  ])

  const handlePreJoinComplete = (config: PreJoinConfig) => {
    setExitState(null)
    setUserConfig(config)
    setShowPreJoin(false)
  }

  const handleExit = useCallback(
    (reason: MeetingExitReason, durationSeconds: number) => {
      setLivekitToken('')
      setLivekitUrl('')
      setExitState({ reason, durationSeconds })
    },
    []
  )

  const handleRejoin = () => {
    setExitState(null)
    setTokenError(null)
    setShowPreJoin(true)
  }

  // Loading auth / personal room / meeting metadata
  if (authLoading || !user || isJoiningPersonalRoom || (actualMeetingId && meetingLoading)) {
    return (
      <div className="dark flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-ink-primary">
        <Loader2 className="size-10 animate-spin text-primary" aria-hidden="true" />
        <p className="mt-4 text-sm font-medium text-ink-secondary">
          {isJoiningPersonalRoom ? 'Joining personal room...' : 'Loading meeting...'}
        </p>
      </div>
    )
  }

  // Personal room or meeting fetch error (handles 401/403 unauthorized & 404 cleanly)
  if (personalRoomError || meetingError || !meeting) {
    const parsed = meetingError
      ? extractApiError(meetingError, 'Meeting not found')
      : null
    const isForbidden = parsed?.status === 403

    return (
      <div className="dark flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12 text-ink-primary">
        <div className="mb-8">
          <BrandLogo size="lg" />
        </div>
        <div className="w-full max-w-md">
          <ErrorState
            title={isForbidden ? 'Access denied' : 'Meeting unavailable'}
            description={
              personalRoomError ||
              parsed?.message ||
              'This meeting may have ended, been cancelled, or you do not have permission to join.'
            }
            errorCode={isForbidden ? 'FORBIDDEN' : parsed?.status ? `HTTP ${parsed.status}` : undefined}
            action={
              <Button variant="primary" asChild>
                <Link href="/dashboard">Return to Dashboard</Link>
              </Button>
            }
          />
        </div>
      </div>
    )
  }

  // Meeting already ended or cancelled
  if (meeting.status === 'cancelled' || meeting.status === 'completed') {
    return (
      <MeetingEndedView
        title={meeting.title}
        reason={meeting.status === 'cancelled' ? 'cancelled' : 'completed'}
      />
    )
  }

  // Post-call / ended / removed state
  if (exitState) {
    return (
      <MeetingEndedView
        title={meeting.title}
        reason={exitState.reason}
        durationSeconds={exitState.durationSeconds}
        recording={localRecording}
        onRejoin={exitState.reason === 'left' ? handleRejoin : undefined}
      />
    )
  }

  // Pre-join lobby (real device checks + selection)
  if (showPreJoin) {
    return (
      <EnhancedPreJoinScreen
        meetingTitle={meeting.title}
        meetingDescription={meeting.description}
        userName={`${user.firstName} ${user.lastName}`.trim()}
        hostName={`${meeting.host.firstName} ${meeting.host.lastName}`.trim()}
        startTime={new Date(meeting.startTime)}
        participantCount={meeting.participants?.length ?? 0}
        requiresWaitingRoom={false}
        onJoin={handlePreJoinComplete}
        onCancel={() => router.push('/dashboard')}
      />
    )
  }

  // Fetching LiveKit token or token error
  if (isFetchingToken || !livekitToken || !livekitUrl) {
    return (
      <div className="dark flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12 text-ink-primary">
        {tokenError ? (
          <div className="w-full max-w-md">
            <ErrorState
              title={
                tokenErrorStatus === 403
                  ? 'Not authorized to join'
                  : tokenErrorStatus === 503
                    ? 'Video service unavailable'
                    : 'Could not join meeting'
              }
              description={tokenError}
              errorCode={tokenErrorStatus ? `HTTP ${tokenErrorStatus}` : undefined}
              onRetry={
                tokenErrorStatus !== 403 ? () => fetchLivekitToken() : undefined
              }
              action={
                <Button variant="primary" size="sm" asChild>
                  <Link href="/dashboard">
                    <ShieldAlert className="size-4" aria-hidden="true" />
                    Return to Dashboard
                  </Link>
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <Loader2 className="size-10 animate-spin text-primary" aria-hidden="true" />
            <p className="mt-4 text-sm font-medium text-ink-secondary">
              Connecting to meeting room...
            </p>
          </>
        )}
      </div>
    )
  }

  // Active LiveKit meeting room
  return (
    <LiveMeetingRoom
      meeting={meeting}
      currentUserId={user.id}
      currentUserName={
        userConfig?.displayName ||
        `${user.firstName} ${user.lastName}`.trim()
      }
      livekitToken={livekitToken}
      livekitUrl={livekitUrl}
      initialAudioEnabled={userConfig?.audioEnabled ?? true}
      initialVideoEnabled={userConfig?.videoEnabled ?? true}
      selectedAudioDevice={userConfig?.selectedAudioDevice}
      selectedVideoDevice={userConfig?.selectedVideoDevice}
      initialPermissions={initialPermissions}
      onExit={handleExit}
      onRecordingReady={setLocalRecording}
      onTokenRefresh={fetchLivekitToken}
    />
  )
}
