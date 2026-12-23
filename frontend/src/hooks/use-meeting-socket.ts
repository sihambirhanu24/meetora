'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { io, Socket } from 'socket.io-client'
import { getApiBaseUrl } from '@/lib/config/env'
import type {
  MeetingChatMessage,
  MeetingRoomPermissions,
} from '@/features/meetings/types'

export interface EmojiReaction {
  id: string
  meetingId?: string
  emoji: string
  userId: string
  displayName?: string
  userName?: string
  createdAt?: string
  timestamp: number
}

export interface ParticipantStatusUpdate {
  meetingId?: string
  userId: string
  isHandRaised?: boolean
  isMuted?: boolean
  isCameraOff?: boolean
  timestamp?: string
}

export interface MeetingStateSnapshot {
  meetingId: string
  hostId?: string
  permissions?: MeetingRoomPermissions
  participants: Array<{
    user: {
      id: string
      firstName: string
      lastName: string
      profileImage?: string | null
    }
    role?: string
    isOnline?: boolean
    isHandRaised: boolean
    isMuted: boolean
    isCameraOff: boolean
  }>
  activeParticipantCount: number
}

export type SocketConnectionState =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'

export interface UseMeetingSocketOptions {
  meetingId: string
  enabled?: boolean
  initialAudioMuted?: boolean
  initialCameraOff?: boolean
  onMessage?: (message: MeetingChatMessage) => void
  onReaction?: (reaction: EmojiReaction) => void
  onStatusUpdate?: (update: ParticipantStatusUpdate) => void
  onParticipantJoined?: (data: {
    userId: string
    displayName?: string
    role?: string
    isMuted?: boolean
    isCameraOff?: boolean
    isHandRaised?: boolean
  }) => void
  onParticipantLeft?: (data: { userId: string; leftAt?: string }) => void
  onMeetingState?: (state: MeetingStateSnapshot) => void
  onPermissionsUpdated?: (permissions: MeetingRoomPermissions) => void
  onHostMute?: (data: { userId: string; mutedBy: string }) => void
  onParticipantRemoved?: (data: { userId: string; removedBy: string }) => void
  onMeetingEnded?: (data: { endedBy: string; endedAt: string }) => void
  onScreenShareStarted?: (data: { userId: string; userName: string }) => void
  onScreenShareStopped?: (data: { userId: string }) => void
  onReconnected?: () => void
  onError?: (error: { code?: string; message: string; event?: string }) => void
}

function getSocketOrigin(): string {
  const apiUrl = getApiBaseUrl()
  // Strip trailing `/api` so Socket.IO connects to `http(s)://host/meetings` namespace
  return apiUrl.replace(/\/api\/?$/, '')
}

/**
 * Hardened Socket.IO hook for in-meeting real-time collaboration (Decision D3).
 * Uses HttpOnly cookie authentication (`withCredentials: true`) — zero JS cookie parsing.
 * Supports canonical `meeting:*` events, reconnect catch-up, and clean teardown.
 */
export function useMeetingSocket(options: UseMeetingSocketOptions) {
  const {
    meetingId,
    enabled = true,
    initialAudioMuted = false,
    initialCameraOff = false,
  } = options

  // Keep latest callbacks in a ref so we never tear down the socket on re-render
  const callbacksRef = useRef(options)
  callbacksRef.current = options

  const socketRef = useRef<Socket | null>(null)
  const hasConnectedOnceRef = useRef(false)
  const isJoinedRef = useRef(false)
  const [connectionState, setConnectionState] =
    useState<SocketConnectionState>('connecting')
  const [isJoined, setIsJoined] = useState(false)

  useEffect(() => {
    if (!enabled || !meetingId) {
      setConnectionState('disconnected')
      return
    }

    hasConnectedOnceRef.current = false
    isJoinedRef.current = false
    let disposed = false
    let retriedJoinOnError = false
    let socket: Socket | null = null
    setConnectionState('connecting')

    const emitJoin = (targetSocket: Socket) => {
      if (disposed || !targetSocket.connected) return
      targetSocket.emit('meeting:join', {
        meetingId,
        isMuted: callbacksRef.current.initialAudioMuted ?? initialAudioMuted,
        isCameraOff: callbacksRef.current.initialCameraOff ?? initialCameraOff,
      })
    }

    // Defer socket creation by 0ms so React 18 dev StrictMode double-mounts
    // cancel cleanly before opening a wasted WebSocket handshake.
    const connectTimer = window.setTimeout(() => {
      if (disposed) return

      const s = io(`${getSocketOrigin()}/meetings`, {
        withCredentials: true,
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 6000,
      })

      socket = s
      socketRef.current = s

      s.on('connect', () => {
        const wasReconnect = hasConnectedOnceRef.current
        hasConnectedOnceRef.current = true
        retriedJoinOnError = false
        setConnectionState('connected')
        emitJoin(s)
        if (wasReconnect) {
          callbacksRef.current.onReconnected?.()
        }
      })

      // Server emits auth:ready right after async handleConnection finishes DB auth
      s.on('auth:ready', () => {
        if (!isJoinedRef.current) {
          emitJoin(s)
        }
      })

      s.on('disconnect', () => {
        setConnectionState('disconnected')
        isJoinedRef.current = false
        setIsJoined(false)
      })

      s.io.on('reconnect_attempt', () => {
        setConnectionState('reconnecting')
      })

      s.on('connect_error', () => {
        setConnectionState(
          hasConnectedOnceRef.current ? 'reconnecting' : 'disconnected'
        )
      })

      // Only mark joined once the server confirms with meeting-state
      s.on('meeting-state', (state: MeetingStateSnapshot) => {
        isJoinedRef.current = true
        setIsJoined(true)
        retriedJoinOnError = false
        callbacksRef.current.onMeetingState?.(state)
      })

      s.on('meeting:user-joined', (data) => {
        callbacksRef.current.onParticipantJoined?.(data)
      })

      s.on('meeting:user-left', (data) => {
        callbacksRef.current.onParticipantLeft?.(data)
      })

      s.on('meeting:message:new', (message: MeetingChatMessage) => {
        callbacksRef.current.onMessage?.(message)
      })

      s.on('meeting:reaction:new', (reaction: EmojiReaction) => {
        callbacksRef.current.onReaction?.(reaction)
      })

      s.on('meeting:status:updated', (update: ParticipantStatusUpdate) => {
        callbacksRef.current.onStatusUpdate?.(update)
      })

      s.on(
        'meeting:permissions:updated',
        (data: { permissions: MeetingRoomPermissions }) => {
          if (data?.permissions) {
            callbacksRef.current.onPermissionsUpdated?.(data.permissions)
          }
        }
      )

      s.on('meeting:host-mute', (data) => {
        callbacksRef.current.onHostMute?.(data)
      })

      s.on('meeting:participant-removed', (data) => {
        callbacksRef.current.onParticipantRemoved?.(data)
      })

      s.on('meeting:ended', (data) => {
        callbacksRef.current.onMeetingEnded?.(data)
      })

      s.on('screen-share-started', (data) => {
        callbacksRef.current.onScreenShareStarted?.(data)
      })

      s.on('screen-share-stopped', (data) => {
        callbacksRef.current.onScreenShareStopped?.(data)
      })

      s.on('error', (error: { code?: string; message?: string; event?: string }) => {
        // Recover cleanly from transient join race without spamming the user
        if (
          (error?.message === 'Not in a meeting' ||
            (error?.event === 'meeting:join' && error?.code === 'UNAUTHORIZED')) &&
          !retriedJoinOnError
        ) {
          retriedJoinOnError = true
          isJoinedRef.current = false
          setIsJoined(false)
          window.setTimeout(() => emitJoin(s), 250)
          return
        }
        callbacksRef.current.onError?.({
          code: error?.code,
          message: error?.message || 'Real-time connection error',
          event: error?.event,
        })
      })
    }, 0)

    return () => {
      disposed = true
      window.clearTimeout(connectTimer)
      if (socket) {
        if (isJoinedRef.current) {
          socket.emit('meeting:leave')
        }
        socket.disconnect()
      }
      socketRef.current = null
      isJoinedRef.current = false
      setIsJoined(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meetingId, enabled])

  const leaveMeeting = useCallback(() => {
    const socket = socketRef.current
    if (!socket) return
    if (isJoinedRef.current) {
      socket.emit('meeting:leave')
      isJoinedRef.current = false
      setIsJoined(false)
    }
    socket.disconnect()
  }, [])

  const sendMessage = useCallback(
    (message: string, clientTempId?: string): boolean => {
      const socket = socketRef.current
      if (!socket || !socket.connected || !isJoinedRef.current) return false
      socket.emit('meeting:message:send', {
        meetingId,
        message,
        clientTempId,
      })
      return true
    },
    [meetingId]
  )

  const sendReaction = useCallback(
    (emoji: string): boolean => {
      const socket = socketRef.current
      if (!socket || !socket.connected || !isJoinedRef.current) return false
      socket.emit('meeting:reaction:send', { meetingId, emoji })
      return true
    },
    [meetingId]
  )

  const updateStatus = useCallback(
    (status: {
      isHandRaised?: boolean
      isMuted?: boolean
      isCameraOff?: boolean
    }) => {
      const socket = socketRef.current
      if (!socket || !socket.connected || !isJoinedRef.current) return
      socket.emit('meeting:status:update', { meetingId, ...status })
    },
    [meetingId]
  )

  const notifyScreenShareStarted = useCallback(() => {
    const socket = socketRef.current
    if (!socket || !socket.connected || !isJoinedRef.current) return
    socket.emit('screen-share-started')
  }, [])

  const notifyScreenShareStopped = useCallback(() => {
    const socket = socketRef.current
    if (!socket || !socket.connected || !isJoinedRef.current) return
    socket.emit('screen-share-stopped')
  }, [])

  return {
    connectionState,
    isConnected: connectionState === 'connected',
    isJoined,
    leaveMeeting,
    sendMessage,
    sendReaction,
    updateStatus,
    notifyScreenShareStarted,
    notifyScreenShareStopped,
  }
}
