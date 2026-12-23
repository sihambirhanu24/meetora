'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { io, type Socket } from 'socket.io-client'
import { getApiBaseUrl } from '@/lib/config/env'
import type {
  Conversation,
  Message,
  TypingEvent,
} from '@/features/messages/types'

export type MessagesSocketState =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'

export interface ConversationUpdatedEvent {
  conversationId: string
  lastMessage: Message
  lastMessageAt: string
  senderId: string
}

export interface MessageReadEvent {
  conversationId: string
  userId: string
  lastReadAt: string
}

export interface MessageDeletedEvent {
  conversationId: string
  messageId: string
  deletedBy: string
  deletedAt: string
}

export interface UseMessagesSocketOptions {
  enabled?: boolean
  activeConversationId?: string | null
  onNewMessage?: (message: Message) => void
  onMessageDeleted?: (event: MessageDeletedEvent) => void
  onMessageRead?: (event: MessageReadEvent) => void
  onTyping?: (event: TypingEvent) => void
  onConversationCreated?: (conversation: Conversation) => void
  onConversationUpdated?: (event: ConversationUpdatedEvent) => void
  onPresenceUpdated?: (event: { userId: string; isOnline: boolean }) => void
  onReconnected?: () => void
  onError?: (error: { code?: string; message: string; event?: string }) => void
}

function getSocketOrigin(): string {
  return getApiBaseUrl().replace(/\/api\/?$/, '')
}

/**
 * Hardened Socket.IO hook for real-time DMs, group chats, typing indicators,
 * read receipts, deletion broadcasts, and reconnect synchronization (`/messages`).
 * Authenticates via HttpOnly `access_token` cookie (`withCredentials: true`).
 */
export function useMessagesSocket(options: UseMessagesSocketOptions) {
  const { enabled = true, activeConversationId = null } = options
  const callbacksRef = useRef(options)
  callbacksRef.current = options

  const socketRef = useRef<Socket | null>(null)
  const hasConnectedOnceRef = useRef(false)
  const prevConversationRef = useRef<string | null>(null)
  const [connectionState, setConnectionState] =
    useState<MessagesSocketState>('connecting')

  useEffect(() => {
    if (!enabled) {
      setConnectionState('disconnected')
      return
    }

    hasConnectedOnceRef.current = false
    setConnectionState('connecting')

    const socket = io(`${getSocketOrigin()}/messages`, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 12,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 6000,
    })

    socketRef.current = socket

    socket.on('connect', () => {
      const wasReconnect = hasConnectedOnceRef.current
      hasConnectedOnceRef.current = true
      setConnectionState('connected')

      const currentConv = callbacksRef.current.activeConversationId
      if (currentConv) {
        socket.emit('conversation:join', { conversationId: currentConv })
      }
      if (wasReconnect) {
        callbacksRef.current.onReconnected?.()
      }
    })

    socket.on('disconnect', () => {
      setConnectionState('disconnected')
    })

    socket.io.on('reconnect_attempt', () => {
      setConnectionState('reconnecting')
    })

    socket.on('connect_error', () => {
      setConnectionState(
        hasConnectedOnceRef.current ? 'reconnecting' : 'disconnected'
      )
    })

    socket.on('message:new', (msg: Message) => {
      callbacksRef.current.onNewMessage?.(msg)
    })

    socket.on('message:deleted', (evt: MessageDeletedEvent) => {
      callbacksRef.current.onMessageDeleted?.(evt)
    })

    socket.on('message:read', (evt: MessageReadEvent) => {
      callbacksRef.current.onMessageRead?.(evt)
    })

    socket.on('message:typing', (evt: TypingEvent) => {
      callbacksRef.current.onTyping?.(evt)
    })

    socket.on('conversation:created', (conv: Conversation) => {
      callbacksRef.current.onConversationCreated?.(conv)
    })

    socket.on('conversation:updated', (evt: ConversationUpdatedEvent) => {
      callbacksRef.current.onConversationUpdated?.(evt)
    })

    socket.on('auth:ready', () => {
      const currentConv = callbacksRef.current.activeConversationId
      if (currentConv) {
        socket.emit('conversation:join', { conversationId: currentConv })
      }
    })

    socket.on('presence:updated', (evt: { userId: string; isOnline: boolean }) => {
      callbacksRef.current.onPresenceUpdated?.(evt)
    })

    socket.on('error', (err) => {
      callbacksRef.current.onError?.(err)
    })

    return () => {
      socket.disconnect()
      socketRef.current = null
    }
  }, [enabled])

  // Switch conversation room subscriptions cleanly
  useEffect(() => {
    const socket = socketRef.current
    if (!socket || !socket.connected) {
      prevConversationRef.current = activeConversationId
      return
    }

    if (
      prevConversationRef.current &&
      prevConversationRef.current !== activeConversationId
    ) {
      socket.emit('conversation:leave', {
        conversationId: prevConversationRef.current,
      })
    }

    if (activeConversationId) {
      socket.emit('conversation:join', {
        conversationId: activeConversationId,
      })
    }

    prevConversationRef.current = activeConversationId
  }, [activeConversationId, connectionState])

  const emitTyping = useCallback((conversationId: string, isTyping: boolean) => {
    const socket = socketRef.current
    if (!socket || !socket.connected || !conversationId) return
    socket.emit('message:typing', { conversationId, isTyping })
  }, [])

  const emitMarkRead = useCallback((conversationId: string) => {
    const socket = socketRef.current
    if (!socket || !socket.connected || !conversationId) return
    socket.emit('message:read', { conversationId })
  }, [])

  return {
    connectionState,
    isConnected: connectionState === 'connected',
    emitTyping,
    emitMarkRead,
  }
}
