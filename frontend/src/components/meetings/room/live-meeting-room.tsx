'use client'

import * as React from 'react'
import {
  LiveKitRoom,
  RoomAudioRenderer,
  useConnectionState,
  useLocalParticipant,
  useParticipants,
  useRoomContext,
  useTracks,
  type TrackReferenceOrPlaceholder,
} from '@livekit/components-react'
import { ConnectionState, DisconnectReason, RoomEvent, Track } from 'livekit-client'
import { AnimatePresence } from 'framer-motion'
import { AlertTriangle, Loader2, WifiOff } from 'lucide-react'
import { toast } from '@/components/ui/toaster'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { extractApiError } from '@/lib/api/error'
import { meetingsApi } from '@/features/meetings/api/meetings-api'
import {
  useMeetingSocket,
  type EmojiReaction,
  type MeetingStateSnapshot,
} from '@/hooks/use-meeting-socket'
import type {
  Meeting,
  MeetingChatMessage,
  MeetingRoomPermissions,
} from '@/features/meetings/types'
import { MeetingHeader } from './meeting-header'
import { MeetingControlBar } from './meeting-control-bar'
import { ParticipantTile } from './participant-tile'
import { ChatDrawer } from './chat-drawer'
import { ParticipantsDrawer } from './participants-drawer'
import { FloatingReactions } from './floating-reactions'
import {
  useLocalRecording,
  type LocalRecordingFile,
} from './use-local-recording'
import type {
  ActiveDrawer,
  MeetingExitReason,
  RoomParticipantMeta,
} from './types'
import { cn } from '@/lib/utils/cn'

export interface LiveMeetingRoomProps {
  meeting: Meeting
  currentUserId: string
  currentUserName: string
  livekitToken: string
  livekitUrl: string
  initialAudioEnabled: boolean
  initialVideoEnabled: boolean
  selectedAudioDevice?: string
  selectedVideoDevice?: string
  initialPermissions?: MeetingRoomPermissions
  onExit: (reason: MeetingExitReason, durationSeconds: number) => void
  onRecordingReady: (recording: LocalRecordingFile) => void
  onTokenRefresh?: () => Promise<string | null>
}

interface InnerRoomProps {
  meeting: Meeting
  currentUserId: string
  currentUserName: string
  initialAudioEnabled: boolean
  initialVideoEnabled: boolean
  initialPermissions?: MeetingRoomPermissions
  onExit: (reason: MeetingExitReason, durationSeconds: number) => void
  onRecordingReady: (recording: LocalRecordingFile) => void
  onTokenRefresh?: () => Promise<string | null>
}

const RECORDING_STATUS_TOPIC = 'meetora-local-recording-status'

const DEFAULT_PERMISSIONS: MeetingRoomPermissions = {
  allowScreenShare: true,
  allowChat: true,
  allowUnmute: true,
}

function getGridClass(count: number): string {
  if (count <= 1) return 'grid-cols-1 max-w-4xl mx-auto w-full'
  if (count === 2) return 'grid-cols-1 md:grid-cols-2 max-w-6xl mx-auto w-full'
  if (count <= 4) return 'grid-cols-1 sm:grid-cols-2 max-w-6xl mx-auto w-full'
  if (count <= 6) return 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 w-full'
  return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 w-full'
}

function MeetingRoomInner({
  meeting,
  currentUserId,
  currentUserName,
  initialAudioEnabled,
  initialVideoEnabled,
  initialPermissions,
  onExit,
  onRecordingReady,
  onTokenRefresh,
}: InnerRoomProps) {
  const room = useRoomContext()
  const lkConnectionState = useConnectionState()
  const { localParticipant } = useLocalParticipant()
  const lkParticipants = useParticipants()
  const isHost = meeting.hostId === currentUserId
  const localRecording = useLocalRecording({
    participant: localParticipant,
    meetingTitle: meeting.title,
    onRecordingReady,
  })
  const [hostRecordingActive, setHostRecordingActive] = React.useState(false)

  const containerRef = React.useRef<HTMLDivElement | null>(null)
  const joinedAtRef = React.useRef<number>(Date.now())
  const exitedRef = React.useRef(false)
  const lastMsgTimestampRef = React.useRef<string | undefined>(undefined)

  const [isFullscreen, setIsFullscreen] = React.useState(false)
  const [copiedInvite, setCopiedInvite] = React.useState(false)
  const [layoutMode, setLayoutMode] = React.useState<'grid' | 'spotlight'>('grid')
  const [pinnedIdentity, setPinnedIdentity] = React.useState<string | null>(null)
  const [activeDrawer, setActiveDrawer] = React.useState<ActiveDrawer>(null)
  const [activeSpeakerIds, setActiveSpeakerIds] = React.useState<Set<string>>(
    () => new Set()
  )

  const [permissions, setPermissions] = React.useState<MeetingRoomPermissions>(
    initialPermissions ?? DEFAULT_PERMISSIONS
  )
  const [participantStatuses, setParticipantStatuses] = React.useState<
    Record<
      string,
      {
        isHandRaised?: boolean
        isMuted?: boolean
        isCameraOff?: boolean
        isOnline?: boolean
        displayName?: string
        profileImage?: string | null
        role?: 'host' | 'participant' | 'co-host'
      }
    >
  >({})

  const [messages, setMessages] = React.useState<MeetingChatMessage[]>([])
  const [unreadMessages, setUnreadMessages] = React.useState(0)
  const [reactions, setReactions] = React.useState<EmojiReaction[]>([])
  const previousRecordingStatusRef = React.useRef(localRecording.status)

  // Confirmation dialogs
  const [confirmLeaveOpen, setConfirmLeaveOpen] = React.useState(false)
  const [confirmEndOpen, setConfirmEndOpen] = React.useState(false)
  const [isEndingMeeting, setIsEndingMeeting] = React.useState(false)
  const [pendingRemove, setPendingRemove] =
    React.useState<RoomParticipantMeta | null>(null)
  const [isRemoving, setIsRemoving] = React.useState(false)
  const [refreshingToken, setRefreshingToken] = React.useState(false)

  // Local media flags synced directly with LiveKit localParticipant
  const isMuted = !localParticipant.isMicrophoneEnabled
  const isCameraOff = !localParticipant.isCameraEnabled
  const isScreenSharing = localParticipant.isScreenShareEnabled
  const isHandRaised = Boolean(participantStatuses[currentUserId]?.isHandRaised)

  // Listen to browser fullscreen changes
  React.useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () =>
      document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [])

  // Track active speakers from LiveKit
  React.useEffect(() => {
    const handleActiveSpeakers = (speakers: Array<{ identity: string }>) => {
      setActiveSpeakerIds(new Set(speakers.map((s) => s.identity)))
    }
    room.on(RoomEvent.ActiveSpeakersChanged, handleActiveSpeakers)
    return () => {
      room.off(RoomEvent.ActiveSpeakersChanged, handleActiveSpeakers)
    }
  }, [room])

  const publishRecordingStatus = React.useCallback(
    async (active: boolean) => {
      try {
        await localParticipant.publishData(
          new TextEncoder().encode(active ? 'started' : 'stopped'),
          { reliable: true, topic: RECORDING_STATUS_TOPIC }
        )
      } catch (error) {
        console.error('Could not notify meeting participants about recording status', error)
        if (isHost) {
          toast.warning(
            'Other participants may not be notified that local recording started or stopped.'
          )
        }
      }
    },
    [isHost, localParticipant]
  )

  React.useEffect(() => {
    const previousStatus = previousRecordingStatusRef.current
    if (isHost && localRecording.status === 'recording' && previousStatus !== 'recording') {
      void publishRecordingStatus(true)
    } else if (
      isHost &&
      previousStatus === 'recording' &&
      localRecording.status !== 'recording'
    ) {
      void publishRecordingStatus(false)
    }
    previousRecordingStatusRef.current = localRecording.status
  }, [isHost, localRecording.status, publishRecordingStatus])

  React.useEffect(() => {
    if (!isHost) return
    const handleParticipantConnected = () => {
      if (localRecording.status === 'recording') {
        void publishRecordingStatus(true)
      }
    }
    room.on(RoomEvent.ParticipantConnected, handleParticipantConnected)
    return () => {
      room.off(RoomEvent.ParticipantConnected, handleParticipantConnected)
    }
  }, [isHost, localRecording.status, publishRecordingStatus, room])

  React.useEffect(() => {
    const handleRecordingStatus = (
      payload: Uint8Array,
      participant?: { identity: string },
      _kind?: unknown,
      topic?: string
    ) => {
      if (!participant || participant.identity !== meeting.hostId) return
      if (topic !== RECORDING_STATUS_TOPIC) return
      const status = new TextDecoder().decode(payload)
      if (status === 'started') setHostRecordingActive(true)
      if (status === 'stopped') setHostRecordingActive(false)
    }
    room.on(RoomEvent.DataReceived, handleRecordingStatus)
    return () => {
      room.off(RoomEvent.DataReceived, handleRecordingStatus)
    }
  }, [meeting.hostId, room])

  // Load initial persisted chat history via REST
  const fetchChatHistory = React.useCallback(
    async (after?: string) => {
      try {
        const fetched = await meetingsApi.getMessages(meeting.id, after)
        if (!Array.isArray(fetched) || fetched.length === 0) return

        setMessages((prev) => {
          const byId = new Map(prev.map((m) => [m.id, m]))
          for (const msg of fetched) {
            byId.set(msg.id, msg)
          }
          return Array.from(byId.values()).sort((a, b) => {
            const ta = new Date(a.createdAt ?? a.timestamp ?? 0).getTime()
            const tb = new Date(b.createdAt ?? b.timestamp ?? 0).getTime()
            return ta - tb
          })
        })

        const last = fetched[fetched.length - 1]
        if (last?.createdAt) {
          lastMsgTimestampRef.current = last.createdAt
        }
      } catch {
        // Non-fatal; live Socket.IO messages still deliver
      }
    },
    [meeting.id]
  )

  React.useEffect(() => {
    fetchChatHistory()
  }, [fetchChatHistory])

  const recordingStatus = localRecording.status
  const stopLocalRecording = localRecording.stopRecording
  const finalizeExit = React.useCallback(
    async (reason: MeetingExitReason) => {
      if (exitedRef.current) return
      exitedRef.current = true
      const wasRecording =
        recordingStatus === 'recording' || recordingStatus === 'stopping'
      const completedRecording = await stopLocalRecording()
      if (wasRecording && !completedRecording) {
        toast.error('The local recording could not be completed before leaving.')
      }
      if (isHost && wasRecording) await publishRecordingStatus(false)
      const elapsed = Math.floor((Date.now() - joinedAtRef.current) / 1000)
      try {
        room.disconnect(true)
      } catch {
        // Already disconnected
      }
      onExit(reason, elapsed)
    },
    [
      isHost,
      onExit,
      publishRecordingStatus,
      recordingStatus,
      room,
      stopLocalRecording,
    ]
  )

  // Socket.IO real-time collaboration (Decision D3)
  const socket = useMeetingSocket({
    meetingId: meeting.id,
    enabled: true,
    initialAudioMuted: !initialAudioEnabled,
    initialCameraOff: !initialVideoEnabled,
    onMeetingState: (state: MeetingStateSnapshot) => {
      if (state.permissions) setPermissions(state.permissions)
      setParticipantStatuses((prev) => {
        const next = { ...prev }
        for (const p of state.participants) {
          next[p.user.id] = {
            ...next[p.user.id],
            displayName: `${p.user.firstName} ${p.user.lastName}`.trim(),
            profileImage: p.user.profileImage,
            role:
              p.user.id === meeting.hostId
                ? 'host'
                : (p.role as 'participant' | 'co-host') || 'participant',
            isHandRaised: p.isHandRaised,
            isMuted: p.isMuted,
            isCameraOff: p.isCameraOff,
            isOnline: p.isOnline,
          }
        }
        return next
      })
    },
    onParticipantJoined: (data) => {
      setParticipantStatuses((prev) => ({
        ...prev,
        [data.userId]: {
          ...prev[data.userId],
          displayName: data.displayName || prev[data.userId]?.displayName,
          role:
            data.userId === meeting.hostId
              ? 'host'
              : (data.role as 'participant' | 'co-host') || 'participant',
          isOnline: true,
          isMuted: data.isMuted ?? prev[data.userId]?.isMuted,
          isCameraOff: data.isCameraOff ?? prev[data.userId]?.isCameraOff,
          isHandRaised: data.isHandRaised ?? prev[data.userId]?.isHandRaised,
        },
      }))
      if (data.userId !== currentUserId && data.displayName) {
        toast.info(`${data.displayName} joined`)
      }
    },
    onParticipantLeft: ({ userId }) => {
      setParticipantStatuses((prev) => {
        const existing = prev[userId]
        if (!existing) return prev
        return {
          ...prev,
          [userId]: { ...existing, isOnline: false, isHandRaised: false },
        }
      })
      if (userId === meeting.hostId && !isHost) {
        toast.info('The host left the meeting')
      }
    },
    onMessage: (incoming) => {
      if (incoming.createdAt) {
        lastMsgTimestampRef.current = incoming.createdAt
      }
      setMessages((prev) => {
        // Reconcile optimistic message by clientTempId
        if (incoming.clientTempId) {
          const idx = prev.findIndex(
            (m) => m.id === incoming.clientTempId || m.clientTempId === incoming.clientTempId
          )
          if (idx !== -1) {
            const copy = [...prev]
            copy[idx] = incoming
            return copy
          }
        }
        if (prev.some((m) => m.id === incoming.id)) return prev
        return [...prev, incoming]
      })

      if (incoming.userId !== currentUserId) {
        setUnreadMessages((prev) => (activeDrawer === 'chat' ? 0 : prev + 1))
      }
    },
    onReaction: (reaction) => {
      setReactions((prev) => [...prev.slice(-7), reaction])
      window.setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== reaction.id))
      }, 2800)
    },
    onStatusUpdate: (update) => {
      setParticipantStatuses((prev) => ({
        ...prev,
        [update.userId]: {
          ...prev[update.userId],
          ...(typeof update.isHandRaised === 'boolean'
            ? { isHandRaised: update.isHandRaised }
            : {}),
          ...(typeof update.isMuted === 'boolean'
            ? { isMuted: update.isMuted }
            : {}),
          ...(typeof update.isCameraOff === 'boolean'
            ? { isCameraOff: update.isCameraOff }
            : {}),
        },
      }))
    },
    onPermissionsUpdated: (nextPermissions) => {
      setPermissions(nextPermissions)
      if (!isHost && !nextPermissions.allowScreenShare && localParticipant.isScreenShareEnabled) {
        localParticipant.setScreenShareEnabled(false).catch(() => undefined)
        toast.warning('Host disabled screen sharing')
      }
    },
    onHostMute: ({ userId }) => {
      if (userId === currentUserId) {
        localParticipant.setMicrophoneEnabled(false).catch(() => undefined)
        toast.warning('You were muted by the host')
      }
    },
    onParticipantRemoved: ({ userId }) => {
      if (userId === currentUserId) {
        toast.error('You were removed from this meeting by the host')
        finalizeExit('removed')
      }
    },
    onMeetingEnded: () => {
      if (!isHost) {
        toast.info('The host ended this meeting')
      }
      finalizeExit('ended_by_host')
    },
    onReconnected: () => {
      toast.success('Chat reconnected')
      fetchChatHistory(lastMsgTimestampRef.current)
    },
    onError: (err) => {
      if (err?.message) {
        toast.error(err.message)
      }
    },
  })

  // Listen to unexpected LiveKit disconnects (e.g. room deleted / kicked / expired token)
  React.useEffect(() => {
    const handleDisconnect = (reason?: DisconnectReason) => {
      if (exitedRef.current) return
      if (reason === DisconnectReason.ROOM_DELETED) {
        finalizeExit('ended_by_host')
      } else if (reason === DisconnectReason.PARTICIPANT_REMOVED) {
        finalizeExit('removed')
      } else if (
        reason === DisconnectReason.CLIENT_INITIATED
      ) {
        finalizeExit('left')
      }
    }
    room.on(RoomEvent.Disconnected, handleDisconnect)
    return () => {
      room.off(RoomEvent.Disconnected, handleDisconnect)
    }
  }, [room, finalizeExit])

  // Broadcast local mic/cam state changes over Socket.IO for DB persistence
  React.useEffect(() => {
    if (!socket.isJoined) return
    socket.updateStatus({ isMuted, isCameraOff })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMuted, isCameraOff, socket.isJoined])

  // Collect LiveKit tracks (cameras with placeholders + active screen shares)
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false }
  )

  const screenShareTracks = React.useMemo(
    () => tracks.filter((t) => t.source === Track.Source.ScreenShare),
    [tracks]
  )
  const cameraTracks = React.useMemo(
    () => tracks.filter((t) => t.source === Track.Source.Camera),
    [tracks]
  )

  // Determine spotlight track (screen share wins, otherwise pinned participant)
  const spotlightTrack: TrackReferenceOrPlaceholder | null = React.useMemo(() => {
    if (screenShareTracks.length > 0) {
      return screenShareTracks[0]
    }
    if (pinnedIdentity) {
      return (
        cameraTracks.find((t) => t.participant.identity === pinnedIdentity) ?? null
      )
    }
    if (layoutMode === 'spotlight' && cameraTracks.length > 0) {
      return (
        cameraTracks.find((t) =>
          activeSpeakerIds.has(t.participant.identity)
        ) ?? cameraTracks[0]
      )
    }
    return null
  }, [screenShareTracks, pinnedIdentity, layoutMode, cameraTracks, activeSpeakerIds])

  const secondaryTracks = React.useMemo(() => {
    if (!spotlightTrack) return cameraTracks
    return tracks.filter(
      (t) =>
        !(
          t.participant.identity === spotlightTrack.participant.identity &&
          t.source === spotlightTrack.source
        )
    )
  }, [spotlightTrack, cameraTracks, tracks])

  // Merged participant roster (LiveKit + persisted meeting status)
  const mergedParticipants = React.useMemo<RoomParticipantMeta[]>(() => {
    const map = new Map<string, RoomParticipantMeta>()

    // Seed with known meeting participants (offline until joined)
    if (meeting.host) {
      map.set(meeting.host.id, {
        userId: meeting.host.id,
        displayName: `${meeting.host.firstName} ${meeting.host.lastName}`.trim(),
        profileImage: meeting.host.profileImage,
        role: 'host',
        isHandRaised: Boolean(participantStatuses[meeting.host.id]?.isHandRaised),
        isMuted: participantStatuses[meeting.host.id]?.isMuted ?? true,
        isCameraOff: participantStatuses[meeting.host.id]?.isCameraOff ?? true,
        isOnline: false,
      })
    }

    for (const mp of meeting.participants ?? []) {
      const uid = mp.user.id
      map.set(uid, {
        userId: uid,
        displayName: `${mp.user.firstName} ${mp.user.lastName}`.trim(),
        profileImage: mp.user.profileImage,
        role: uid === meeting.hostId ? 'host' : mp.role || 'participant',
        isHandRaised: Boolean(participantStatuses[uid]?.isHandRaised),
        isMuted: participantStatuses[uid]?.isMuted ?? true,
        isCameraOff: participantStatuses[uid]?.isCameraOff ?? true,
        isOnline: Boolean(participantStatuses[uid]?.isOnline),
      })
    }

    // Overlay real-time LiveKit connected participants (authoritative A/V state)
    for (const lp of lkParticipants) {
      const uid = lp.identity
      const existing = map.get(uid)
      map.set(uid, {
        userId: uid,
        displayName:
          lp.name ||
          existing?.displayName ||
          participantStatuses[uid]?.displayName ||
          (uid === currentUserId ? currentUserName : 'Participant'),
        profileImage: existing?.profileImage ?? participantStatuses[uid]?.profileImage,
        role: uid === meeting.hostId ? 'host' : existing?.role ?? 'participant',
        isHandRaised: Boolean(participantStatuses[uid]?.isHandRaised),
        isMuted: !lp.isMicrophoneEnabled,
        isCameraOff: !lp.isCameraEnabled,
        isOnline: true,
      })
    }

    return Array.from(map.values())
  }, [
    meeting.host,
    meeting.hostId,
    meeting.participants,
    lkParticipants,
    participantStatuses,
    currentUserId,
    currentUserName,
  ])

  const raisedHandCount = mergedParticipants.filter((p) => p.isHandRaised).length

  // Control handlers
  const handleToggleMic = async () => {
    if (!isHost && isMuted && !permissions.allowUnmute) {
      toast.warning('Unmuting is currently disabled by the host')
      return
    }
    try {
      await localParticipant.setMicrophoneEnabled(isMuted)
    } catch {
      toast.error('Could not access microphone. Check browser permissions.')
    }
  }

  const handleToggleCamera = async () => {
    try {
      await localParticipant.setCameraEnabled(isCameraOff)
    } catch {
      toast.error('Could not access camera. Check browser permissions.')
    }
  }

  const handleToggleScreenShare = async () => {
    if (!isHost && !permissions.allowScreenShare && !isScreenSharing) {
      toast.warning('Screen sharing is currently disabled by the host')
      return
    }
    const nextState = !isScreenSharing
    try {
      await localParticipant.setScreenShareEnabled(nextState)
      if (nextState) {
        socket.notifyScreenShareStarted()
      } else {
        socket.notifyScreenShareStopped()
      }
    } catch (err) {
      // User cancelling browser picker is benign; only alert on real failure
      const name = (err as { name?: string })?.name
      if (name !== 'NotAllowedError' && name !== 'AbortError') {
        toast.error('Unable to start screen sharing in this browser.')
      }
    }
  }

  const handleToggleHand = () => {
    const next = !isHandRaised
    setParticipantStatuses((prev) => ({
      ...prev,
      [currentUserId]: { ...prev[currentUserId], isHandRaised: next },
    }))
    socket.updateStatus({ isHandRaised: next })
  }

  const handleSendReaction = (emoji: string) => {
    if (!socket.sendReaction(emoji)) {
      toast.error('Reaction could not be sent while reconnecting.')
    }
  }

  const handleSendMessage = (text: string) => {
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const optimistic: MeetingChatMessage = {
      id: tempId,
      clientTempId: tempId,
      userId: currentUserId,
      userName: currentUserName,
      message: text,
      createdAt: new Date().toISOString(),
      pending: true,
    }
    setMessages((prev) => [...prev, optimistic])
    const sent = socket.sendMessage(text, tempId)
    if (!sent) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId))
      toast.error('Message not sent — waiting to reconnect.')
    }
  }

  const handleToggleDrawer = (drawer: Exclude<ActiveDrawer, null>) => {
    setActiveDrawer((prev) => {
      const next = prev === drawer ? null : drawer
      if (next === 'chat') setUnreadMessages(0)
      return next
    })
  }

  const handleCopyInvite = async () => {
    try {
      const url = window.location.href
      await navigator.clipboard.writeText(url)
      setCopiedInvite(true)
      toast.success('Meeting link copied')
      window.setTimeout(() => setCopiedInvite(false), 2000)
    } catch {
      toast.error('Could not copy meeting link')
    }
  }

  const handleToggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
      } else {
        await containerRef.current?.requestFullscreen()
      }
    } catch {
      toast.error('Fullscreen is not supported here')
    }
  }

  const handleTileFullscreen = async (el: HTMLElement | null) => {
    if (!el) return
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen()
      } else {
        await el.requestFullscreen()
      }
    } catch {
      // Ignore fullscreen denial
    }
  }

  const handleUpdatePermissions = async (
    patch: Partial<MeetingRoomPermissions>
  ) => {
    try {
      const updated = await meetingsApi.updatePermissions(meeting.id, patch)
      setPermissions(updated)
      toast.success('Meeting permissions updated')
    } catch (error) {
      toast.error(extractApiError(error, 'Failed to update permissions').message)
    }
  }

  const handleMuteParticipant = async (userId: string) => {
    try {
      await meetingsApi.muteParticipant(meeting.id, userId)
      toast.success('Participant muted')
    } catch (error) {
      toast.error(extractApiError(error, 'Could not mute participant').message)
    }
  }

  const handleConfirmRemove = async () => {
    if (!pendingRemove) return
    setIsRemoving(true)
    try {
      await meetingsApi.removeParticipant(meeting.id, pendingRemove.userId)
      toast.success(`${pendingRemove.displayName} removed from meeting`)
      setPendingRemove(null)
    } catch (error) {
      toast.error(extractApiError(error, 'Could not remove participant').message)
    } finally {
      setIsRemoving(false)
    }
  }

  const handleConfirmLeave = () => {
    setConfirmLeaveOpen(false)
    socket.leaveMeeting()
    finalizeExit('left')
  }

  const handleConfirmEndForAll = async () => {
    setIsEndingMeeting(true)
    try {
      await meetingsApi.endMeeting(meeting.id)
      setConfirmEndOpen(false)
      finalizeExit('ended_by_host')
    } catch (error) {
      toast.error(extractApiError(error, 'Could not end meeting').message)
    } finally {
      setIsEndingMeeting(false)
    }
  }

  const handleReconnectWithNewToken = async () => {
    if (!onTokenRefresh) return
    setRefreshingToken(true)
    try {
      await onTokenRefresh()
    } finally {
      setRefreshingToken(false)
    }
  }

  const showReconnectBanner =
    lkConnectionState === ConnectionState.Reconnecting ||
    lkConnectionState === ConnectionState.SignalReconnecting ||
    socket.connectionState === 'reconnecting'

  const renderTile = (trackRef: TrackReferenceOrPlaceholder, spotlight = false) => {
    const identity = trackRef.participant.identity
    const meta = participantStatuses[identity]
    const isScreenShare = trackRef.source === Track.Source.ScreenShare
    const isLocal = identity === currentUserId
    const displayName =
      trackRef.participant.name ||
      meta?.displayName ||
      (isLocal ? currentUserName : 'Participant')
    const role = identity === meeting.hostId ? 'host' : meta?.role ?? 'participant'
    const isMutedTile = !trackRef.participant.isMicrophoneEnabled
    const isCamOffTile = !trackRef.participant.isCameraEnabled
    const key = `${identity}-${trackRef.source}`

    return (
      <ParticipantTile
        key={key}
        trackRef={trackRef}
        displayName={displayName}
        role={role}
        isLocal={isLocal}
        isSpeaking={activeSpeakerIds.has(identity)}
        isHandRaised={Boolean(meta?.isHandRaised)}
        isMuted={isMutedTile}
        isCameraOff={isCamOffTile}
        isScreenShare={isScreenShare}
        isSpotlight={spotlight}
        isPinned={pinnedIdentity === identity && !isScreenShare}
        connectionQuality={trackRef.participant.connectionQuality}
        onTogglePin={
          isScreenShare
            ? undefined
            : () =>
                setPinnedIdentity((prev) =>
                  prev === identity ? null : identity
                )
        }
        onFullscreen={handleTileFullscreen}
      />
    )
  }

  return (
    <div
      ref={containerRef}
      className="dark flex h-screen w-full flex-col overflow-hidden bg-canvas text-ink-primary"
    >
      <MeetingHeader
        title={meeting.title}
        participantCount={lkParticipants.length || 1}
        startedAt={joinedAtRef.current}
        lkConnectionState={lkConnectionState}
        socketConnectionState={socket.connectionState}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        onCopyInvite={handleCopyInvite}
        copiedInvite={copiedInvite}
      />

      {/* Reconnection / disconnected alert bar */}
      {showReconnectBanner ? (
        <div
          role="status"
          className="flex items-center justify-center gap-2 border-b border-warning/30 bg-warning-soft px-4 py-1.5 text-xs font-medium text-warning-foreground"
        >
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          <span>Network interruption detected — reconnecting to the meeting...</span>
        </div>
      ) : lkConnectionState === ConnectionState.Disconnected && !exitedRef.current ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-center gap-3 border-b border-danger/30 bg-danger-soft px-4 py-2 text-xs font-medium text-danger-foreground"
        >
          <span className="inline-flex items-center gap-1.5">
            <WifiOff className="size-3.5" aria-hidden="true" />
            Disconnected from media server.
          </span>
          {onTokenRefresh ? (
            <Button
              size="sm"
              variant="secondary"
              isLoading={refreshingToken}
              onClick={handleReconnectWithNewToken}
            >
              Reconnect
            </Button>
          ) : null}
        </div>
      ) : null}

      {hostRecordingActive && !isHost ? (
        <div
          role="status"
          className="flex items-center justify-center gap-2 border-b border-danger/30 bg-danger-soft px-4 py-1.5 text-xs font-medium text-danger-foreground"
        >
          <span className="size-2 animate-pulse rounded-full bg-danger" aria-hidden="true" />
          <span>
            The host is recording locally. The file is saved only on the host&apos;s device.
          </span>
        </div>
      ) : null}

      {/* Main stage + optional side drawer */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto p-3 sm:p-4 lg:p-5 scrollbar-thin">
          {spotlightTrack ? (
            <div className="flex h-full min-h-0 flex-1 flex-col gap-3 lg:flex-row">
              <div className="flex min-h-[260px] flex-1 items-center justify-center">
                {renderTile(spotlightTrack, true)}
              </div>
              {secondaryTracks.length > 0 ? (
                <div className="flex gap-2.5 overflow-x-auto pb-1 lg:w-60 lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden lg:pb-0 scrollbar-thin">
                  {secondaryTracks.map((t) => (
                    <div
                      key={`${t.participant.identity}-${t.source}`}
                      className="w-44 shrink-0 lg:w-full"
                    >
                      {renderTile(t)}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <div
              className={cn(
                'grid flex-1 place-content-center gap-3 sm:gap-4',
                getGridClass(cameraTracks.length)
              )}
            >
              <AnimatePresence initial={false}>
                {cameraTracks.map((t) => renderTile(t))}
              </AnimatePresence>
            </div>
          )}
        </main>

        {/* Side drawers (overlay on small screens, docked rail on sm+) */}
        <AnimatePresence>
          {activeDrawer === 'chat' ? (
            <div
              key="chat-drawer"
              className="fixed inset-y-14 right-0 z-40 flex w-full sm:static sm:inset-auto sm:z-auto sm:w-auto"
            >
              <ChatDrawer
                messages={messages}
                currentUserId={currentUserId}
                isHost={isHost}
                chatAllowed={permissions.allowChat}
                isConnected={socket.isConnected}
                onSendMessage={handleSendMessage}
                onClose={() => setActiveDrawer(null)}
              />
            </div>
          ) : activeDrawer === 'participants' ? (
            <div
              key="participants-drawer"
              className="fixed inset-y-14 right-0 z-40 flex w-full sm:static sm:inset-auto sm:z-auto sm:w-auto"
            >
              <ParticipantsDrawer
                participants={mergedParticipants}
                currentUserId={currentUserId}
                isHost={isHost}
                onMuteParticipant={handleMuteParticipant}
                onRequestRemoveParticipant={(p) => setPendingRemove(p)}
                onClose={() => setActiveDrawer(null)}
              />
            </div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* Floating animated reactions */}
      <FloatingReactions reactions={reactions} />

      {/* Control bar */}
      <MeetingControlBar
        isHost={isHost}
        isMuted={isMuted}
        isCameraOff={isCameraOff}
        isScreenSharing={isScreenSharing}
        isHandRaised={isHandRaised}
        canScreenShare={permissions.allowScreenShare}
        canUnmute={permissions.allowUnmute}
        layoutMode={layoutMode}
        activeDrawer={activeDrawer}
        unreadMessages={unreadMessages}
        raisedHandCount={raisedHandCount}
        participantCount={lkParticipants.length || 1}
        permissions={permissions}
        recordingStatus={localRecording.status}
        recordingStartedAt={localRecording.startedAt}
        localRecording={localRecording.recording}
        recordingError={localRecording.error}
        onStartRecording={() => void localRecording.startRecording()}
        onStopRecording={() => void localRecording.stopRecording()}
        onToggleMic={handleToggleMic}
        onToggleCamera={handleToggleCamera}
        onToggleScreenShare={handleToggleScreenShare}
        onToggleHand={handleToggleHand}
        onSendReaction={handleSendReaction}
        onToggleLayout={() => {
          setPinnedIdentity(null)
          setLayoutMode((prev) => (prev === 'grid' ? 'spotlight' : 'grid'))
        }}
        onToggleDrawer={handleToggleDrawer}
        onUpdatePermissions={handleUpdatePermissions}
        onRequestLeave={() => setConfirmLeaveOpen(true)}
        onRequestEndForAll={() => setConfirmEndOpen(true)}
      />

      {/* Audio playback for remote participants */}
      <RoomAudioRenderer />

      {/* Leave confirmation dialog */}
      <ConfirmDialog
        open={confirmLeaveOpen}
        onOpenChange={setConfirmLeaveOpen}
        title="Leave this meeting?"
        description={
          isHost
            ? 'You can leave and rejoin later while the meeting remains active, or choose Host Controls to end it for everyone.'
            : 'You can rejoin anytime while the meeting is still active.'
        }
        confirmLabel="Leave meeting"
        cancelLabel="Stay"
        variant="destructive"
        onConfirm={handleConfirmLeave}
      />

      {/* End meeting for everyone (host only) */}
      <ConfirmDialog
        open={confirmEndOpen}
        onOpenChange={setConfirmEndOpen}
        title="End meeting for everyone?"
        description="This immediately disconnects all participants and marks the meeting as completed."
        confirmLabel="End for everyone"
        cancelLabel="Cancel"
        variant="destructive"
        isLoading={isEndingMeeting}
        onConfirm={handleConfirmEndForAll}
      />

      {/* Remove participant confirmation (host only) */}
      <ConfirmDialog
        open={Boolean(pendingRemove)}
        onOpenChange={(open) => {
          if (!open) setPendingRemove(null)
        }}
        title={`Remove ${pendingRemove?.displayName ?? 'participant'}?`}
        description="They will be disconnected from this meeting immediately."
        confirmLabel="Remove participant"
        cancelLabel="Cancel"
        variant="destructive"
        isLoading={isRemoving}
        onConfirm={handleConfirmRemove}
      />
    </div>
  )
}

export function LiveMeetingRoom({
  meeting,
  currentUserId,
  currentUserName,
  livekitToken,
  livekitUrl,
  initialAudioEnabled,
  initialVideoEnabled,
  selectedAudioDevice,
  selectedVideoDevice,
  initialPermissions,
  onExit,
  onRecordingReady,
  onTokenRefresh,
}: LiveMeetingRoomProps) {
  const [mediaError, setMediaError] = React.useState<string | null>(null)

  const audioOptions = initialAudioEnabled
    ? selectedAudioDevice
      ? { deviceId: selectedAudioDevice }
      : true
    : false

  const videoOptions = initialVideoEnabled
    ? selectedVideoDevice
      ? { deviceId: selectedVideoDevice }
      : true
    : false

  return (
    <div className="dark relative min-h-screen bg-canvas">
      {mediaError ? (
        <div
          role="alert"
          className="fixed left-1/2 top-16 z-50 flex max-w-md -translate-x-1/2 items-center gap-2.5 rounded-xl border border-danger/35 bg-danger-soft px-4 py-2.5 text-xs font-medium text-danger-foreground shadow-lg"
        >
          <AlertTriangle className="size-4 shrink-0 text-danger" aria-hidden="true" />
          <span>{mediaError}</span>
          <button
            type="button"
            onClick={() => setMediaError(null)}
            className="ml-2 underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <LiveKitRoom
        token={livekitToken}
        serverUrl={livekitUrl}
        connect={true}
        audio={audioOptions}
        video={videoOptions}
        options={{
          adaptiveStream: true,
          dynacast: true,
          stopLocalTrackOnUnpublish: true,
        }}
        onError={(err) => {
          setMediaError(
            err?.message ||
              'A media connection issue occurred. Check permissions or retry.'
          )
        }}
        className="h-screen w-full"
      >
        <MeetingRoomInner
          meeting={meeting}
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          initialAudioEnabled={initialAudioEnabled}
          initialVideoEnabled={initialVideoEnabled}
          initialPermissions={initialPermissions}
          onExit={onExit}
          onRecordingReady={onRecordingReady}
          onTokenRefresh={onTokenRefresh}
        />
      </LiveKitRoom>
    </div>
  )
}
