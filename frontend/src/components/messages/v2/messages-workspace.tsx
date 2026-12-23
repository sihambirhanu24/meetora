'use client'

import * as React from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { MessageSquare, MessageSquarePlus } from 'lucide-react'
import { MeetoraShell } from '@/components/layout/meetora-shell'
import { EmptyState } from '@/components/ui/empty-state'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toaster'
import { extractApiError } from '@/lib/api/error'
import { useAuth } from '@/features/auth/hooks/use-auth'
import * as messagesApi from '@/features/messages/api/messages-api'
import {
  messagesKeys,
  useConversation,
  useConversations,
} from '@/features/messages/hooks/use-messages'
import type {
  Conversation,
  Message,
  TypingEvent,
} from '@/features/messages/types'
import { useMessagesSocket } from '@/hooks/use-messages-socket'
import { ConversationSidebar } from './conversation-sidebar'
import { MessagePanel } from './message-panel'
import { NewConversationDialog } from './new-conversation-dialog'
import { cn } from '@/lib/utils/cn'

export function MessagesWorkspace() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const { user } = useAuth()

  const workspaceId = searchParams.get('workspace') || undefined
  const conversationFromUrl = searchParams.get('conversation')

  const [selectedId, setSelectedId] = React.useState<string | null>(
    conversationFromUrl
  )
  const [searchQuery, setSearchQuery] = React.useState('')
  const [showNewDialog, setShowNewDialog] = React.useState(false)
  const [showMobilePanel, setShowMobilePanel] = React.useState(
    Boolean(conversationFromUrl)
  )

  const [messagesByConv, setMessagesByConv] = React.useState<
    Record<string, Message[]>
  >({})
  const [loadingMessagesFor, setLoadingMessagesFor] = React.useState<
    string | null
  >(null)
  const [isSending, setIsSending] = React.useState(false)
  const [typingByConv, setTypingByConv] = React.useState<
    Record<string, TypingEvent[]>
  >({})
  const lastTimestampRef = React.useRef<Record<string, string>>({})

  const { data: conversations = [], isLoading: convLoading } =
    useConversations(workspaceId)
  const { data: activeConversationData } = useConversation(selectedId || '')

  const activeConversation = React.useMemo(
    () =>
      activeConversationData ??
      conversations.find((c) => c.id === selectedId) ??
      null,
    [activeConversationData, conversations, selectedId]
  )

  // Keep selectedId in sync with URL changes
  React.useEffect(() => {
    if (conversationFromUrl) {
      setSelectedId(conversationFromUrl)
      setShowMobilePanel(true)
    }
  }, [conversationFromUrl])

  // Helper to deduplicate and merge messages in chronological order
  const mergeMessages = React.useCallback(
    (conversationId: string, incoming: Message[]) => {
      if (incoming.length === 0) return
      setMessagesByConv((prev) => {
        const existing = prev[conversationId] ?? []
        const byKey = new Map<string, Message>()
        for (const m of existing) {
          byKey.set(m.id, m)
        }
        for (const m of incoming) {
          // Reconcile optimistic message by clientTempId
          if (m.clientTempId) {
            for (const [k, v] of Array.from(byKey.entries())) {
              if (v.clientTempId === m.clientTempId || k === m.clientTempId) {
                byKey.delete(k)
              }
            }
          }
          byKey.set(m.id, m)
        }
        const sorted = Array.from(byKey.values()).sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        )
        const latest = sorted[sorted.length - 1]
        if (latest && !latest.pending) {
          lastTimestampRef.current[conversationId] = latest.createdAt
        }
        return { ...prev, [conversationId]: sorted }
      })
    },
    []
  )

  // Load persisted history via REST when selecting a conversation
  const loadHistory = React.useCallback(
    async (conversationId: string, after?: string) => {
      if (!after) {
        setLoadingMessagesFor(conversationId)
      }
      try {
        const rows = await messagesApi.getMessages(
          conversationId,
          50,
          undefined,
          after
        )
        mergeMessages(conversationId, rows)
      } catch (err) {
        if (!after) {
          toast.error(
            extractApiError(err, 'Failed to load messages').message
          )
        }
      } finally {
        if (!after) {
          setLoadingMessagesFor((cur) =>
            cur === conversationId ? null : cur
          )
        }
      }
    },
    [mergeMessages]
  )

  React.useEffect(() => {
    if (!selectedId || !user) return
    loadHistory(selectedId)
    // Mark as read immediately on opening
    messagesApi
      .markAsRead(selectedId)
      .then(() => {
        queryClient.invalidateQueries({
          queryKey: messagesKeys.conversations(),
        })
      })
      .catch(() => undefined)
  }, [selectedId, user, loadHistory, queryClient])

  // Real-time Socket.IO `/messages` connection
  const socket = useMessagesSocket({
    enabled: Boolean(user),
    activeConversationId: selectedId,
    onNewMessage: (msg) => {
      mergeMessages(msg.conversationId, [msg])
      // Mark read automatically if user is currently viewing this conversation
      if (
        msg.conversationId === selectedId &&
        msg.senderId !== user?.id
      ) {
        socket.emitMarkRead(msg.conversationId)
      }
      queryClient.invalidateQueries({
        queryKey: messagesKeys.conversations(),
      })
    },
    onMessageDeleted: ({ conversationId, messageId }) => {
      setMessagesByConv((prev) => {
        const existing = prev[conversationId]
        if (!existing) return prev
        return {
          ...prev,
          [conversationId]: existing.filter((m) => m.id !== messageId),
        }
      })
      queryClient.invalidateQueries({
        queryKey: messagesKeys.conversations(),
      })
    },
    onMessageRead: ({ conversationId, userId, lastReadAt }) => {
      // Update cached participant lastReadAt so read receipts & unread badges sync live
      queryClient.setQueryData<Conversation | undefined>(
        messagesKeys.conversation(conversationId),
        (old) => {
          if (!old) return old
          return {
            ...old,
            participants: old.participants.map((p) =>
              p.userId === userId ? { ...p, lastReadAt } : p
            ),
          }
        }
      )
      queryClient.invalidateQueries({
        queryKey: messagesKeys.conversations(),
      })
    },
    onTyping: (evt) => {
      if (evt.userId === user?.id) return
      setTypingByConv((prev) => {
        const current = prev[evt.conversationId] ?? []
        const without = current.filter((t) => t.userId !== evt.userId)
        return {
          ...prev,
          [evt.conversationId]: evt.isTyping ? [...without, evt] : without,
        }
      })
      // Auto-clear stale typing state after 4s
      if (evt.isTyping) {
        window.setTimeout(() => {
          setTypingByConv((prev) => ({
            ...prev,
            [evt.conversationId]: (prev[evt.conversationId] ?? []).filter(
              (t) =>
                !(t.userId === evt.userId && t.timestamp === evt.timestamp)
            ),
          }))
        }, 4000)
      }
    },
    onConversationCreated: () => {
      queryClient.invalidateQueries({
        queryKey: messagesKeys.conversations(),
      })
    },
    onConversationUpdated: () => {
      queryClient.invalidateQueries({
        queryKey: messagesKeys.conversations(),
      })
    },
    onPresenceUpdated: () => {
      queryClient.invalidateQueries({
        queryKey: [...messagesKeys.all, 'contacts'],
      })
    },
    onReconnected: () => {
      queryClient.invalidateQueries({
        queryKey: messagesKeys.conversations(),
      })
      if (selectedId) {
        loadHistory(selectedId, lastTimestampRef.current[selectedId])
      }
    },
    onError: (err) => {
      if (err?.message) toast.error(err.message)
    },
  })

  const handleSelectConversation = (conversationId: string) => {
    setSelectedId(conversationId)
    setShowMobilePanel(true)
    const params = new URLSearchParams()
    params.set('conversation', conversationId)
    if (workspaceId) params.set('workspace', workspaceId)
    router.push(`/messages?${params.toString()}`)
  }

  const handleBack = () => {
    setShowMobilePanel(false)
    setSelectedId(null)
    router.push(workspaceId ? `/messages?workspace=${workspaceId}` : '/messages')
  }

  const handleSendMessage = async (content: string, replyToId?: string) => {
    if (!selectedId || !user) return
    const clientTempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const nowIso = new Date().toISOString()

    const optimistic: Message = {
      id: clientTempId,
      clientTempId,
      conversationId: selectedId,
      senderId: user.id,
      sender: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        profileImage: user.profileImage,
      },
      content,
      type: 'text',
      parentMessageId: replyToId ?? null,
      isEdited: false,
      isDeleted: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      pending: true,
    }

    mergeMessages(selectedId, [optimistic])
    setIsSending(true)

    try {
      const saved = await messagesApi.sendMessage(selectedId, {
        content,
        type: 'text',
        parentMessageId: replyToId,
        clientTempId,
      })
      mergeMessages(selectedId, [{ ...saved, clientTempId }])
      queryClient.invalidateQueries({
        queryKey: messagesKeys.conversations(),
      })
    } catch (error) {
      setMessagesByConv((prev) => ({
        ...prev,
        [selectedId]: (prev[selectedId] ?? []).map((m) =>
          m.clientTempId === clientTempId
            ? { ...m, pending: false, failed: true }
            : m
        ),
      }))
      toast.error(extractApiError(error, 'Failed to send message').message)
    } finally {
      setIsSending(false)
    }
  }

  const handleDeleteMessage = async (messageId: string) => {
    if (!selectedId) return
    try {
      await messagesApi.deleteMessage(messageId)
      setMessagesByConv((prev) => ({
        ...prev,
        [selectedId]: (prev[selectedId] ?? []).filter(
          (m) => m.id !== messageId
        ),
      }))
      queryClient.invalidateQueries({
        queryKey: messagesKeys.conversations(),
      })
      toast.success('Message deleted')
    } catch (error) {
      toast.error(extractApiError(error, 'Could not delete message').message)
    }
  }

  const currentUserId = user?.id ?? ''

  return (
    <MeetoraShell fullBleed>
      <div className="flex h-full w-full overflow-hidden">
        {/* Left conversation sidebar */}
        <div
          className={cn(
            'h-full w-full md:w-auto',
            showMobilePanel ? 'hidden md:flex' : 'flex'
          )}
        >
          <ConversationSidebar
            conversations={conversations}
            currentUserId={currentUserId}
            selectedId={selectedId}
            searchQuery={searchQuery}
            typingByConversation={typingByConv}
            isLoading={convLoading}
            onSearchChange={setSearchQuery}
            onSelectConversation={handleSelectConversation}
            onNewConversation={() => setShowNewDialog(true)}
          />
        </div>

        {/* Right active thread panel */}
        <div
          className={cn(
            'h-full min-w-0 flex-1',
            showMobilePanel ? 'flex' : 'hidden md:flex'
          )}
        >
          {activeConversation && currentUserId ? (
            <MessagePanel
              conversation={activeConversation}
              messages={messagesByConv[activeConversation.id] ?? []}
              currentUserId={currentUserId}
              typingUsers={typingByConv[activeConversation.id] ?? []}
              connectionState={socket.connectionState}
              isLoadingMessages={loadingMessagesFor === activeConversation.id}
              isSending={isSending}
              onBack={handleBack}
              onSendMessage={handleSendMessage}
              onDeleteMessage={handleDeleteMessage}
              onTypingChange={(isTyping) =>
                socket.emitTyping(activeConversation.id, isTyping)
              }
            />
          ) : (
            <div className="flex flex-1 items-center justify-center p-6">
              <EmptyState
                icon={<MessageSquare />}
                title="Select a conversation"
                description="Choose a direct message or group thread from the sidebar, or start a new conversation with your team."
                action={
                  <Button
                    variant="primary"
                    onClick={() => setShowNewDialog(true)}
                  >
                    <MessageSquarePlus aria-hidden="true" />
                    New conversation
                  </Button>
                }
              />
            </div>
          )}
        </div>
      </div>

      <NewConversationDialog
        open={showNewDialog}
        onOpenChange={setShowNewDialog}
        workspaceId={workspaceId}
        onCreated={handleSelectConversation}
      />
    </MeetoraShell>
  )
}
