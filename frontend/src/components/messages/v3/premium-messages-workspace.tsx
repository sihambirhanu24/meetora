'use client'

/**
 * PHASE 1: PREMIUM MESSAGING UI/UX REDESIGN
 * 
 * Features:
 * - Official brand colors (Midnight Navy #0A1931, Deep Blue #1A3D63, Ocean Blue #4A7FA7, Ice Blue #B3CFE5, Cloud White #F6FAFD)
 * - Sophisticated layered surfaces with elegant gradients
 * - Beautiful typography and spacing
 * - Premium conversation sidebar with avatars, timestamps, unread counts
 * - Main conversation area with elegant message bubbles
 * - Rich message composer with emoji/attachment placeholders
 * - Responsive mobile/tablet/desktop layouts
 * - Smooth animations and transitions
 */

import * as React from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import {
  MessageSquare,
  MessageSquarePlus,
  Search,
  Menu,
  X,
  Smile,
  Paperclip,
  Mic,
  Send,
  Phone,
  Video,
  Info,
  Users,
  Hash,
  ChevronDown,
  ArrowLeft,
  Loader2,
  Sparkles,
  Reply,
  Forward,
} from 'lucide-react'
import { MeetoraShell } from '@/components/layout/meetora-shell'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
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
import { cn } from '@/lib/utils/cn'
import { NewConversationDialog } from '../v2/new-conversation-dialog'
import { EmojiPicker } from '../emoji/emoji-picker'
import { StickerPicker } from '../emoji/sticker-picker'
import { ReplyPreview, type ReplyTarget } from '../reply/reply-preview'
import { RepliedMessage, type RepliedMessageData } from '../reply/replied-message'
import { ForwardDialog, type ForwardConversation } from '../forward/forward-dialog'
import {
  formatSidebarTime,
  formatMessageTime,
  formatDateSeparator,
  getConversationDisplay,
} from '../v2/conversation-helpers'

type FilterTab = 'all' | 'direct' | 'groups'
type PickerType = 'emoji' | 'sticker' | null

/**
 * Premium Messages Workspace
 * Complete messaging experience with brand colors and sophisticated UI
 */
export function PremiumMessagesWorkspace() {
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
  const [filterTab, setFilterTab] = React.useState<FilterTab>('all')
  const [showNewDialog, setShowNewDialog] = React.useState(false)
  const [showMobileSidebar, setShowMobileSidebar] = React.useState(false)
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
  const [draft, setDraft] = React.useState('')
  const [showPicker, setShowPicker] = React.useState<PickerType>(null)
  const [replyTarget, setReplyTarget] = React.useState<ReplyTarget | null>(null)
  const [forwardMessageId, setForwardMessageId] = React.useState<string | null>(null)
  const [showForwardDialog, setShowForwardDialog] = React.useState(false)
  const lastTimestampRef = React.useRef<Record<string, string>>({})
  const typingTimerRef = React.useRef<number | null>(null)
  const isTypingRef = React.useRef(false)
  const textareaRef = React.useRef<HTMLTextAreaElement>(null)
  const messagesEndRef = React.useRef<HTMLDivElement>(null)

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

  // Helper to merge messages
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

  // Load message history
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
    messagesApi
      .markAsRead(selectedId)
      .then(() => {
        queryClient.invalidateQueries({
          queryKey: messagesKeys.conversations(),
        })
      })
      .catch(() => undefined)
  }, [selectedId, user, loadHistory, queryClient])

  // Auto-scroll to bottom when messages change
  React.useEffect(() => {
    if (selectedId && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [selectedId, messagesByConv[selectedId || '']?.length])

  // Real-time Socket.IO connection
  const socket = useMessagesSocket({
    enabled: Boolean(user),
    activeConversationId: selectedId,
    onNewMessage: (msg) => {
      mergeMessages(msg.conversationId, [msg])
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
    setShowMobileSidebar(false)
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

  const handleSendMessage = async (content: string) => {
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
      parentMessageId: replyTarget?.id ?? null,
      isEdited: false,
      isDeleted: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      pending: true,
    }

    mergeMessages(selectedId, [optimistic])
    setDraft('')
    setReplyTarget(null) // Clear reply after sending
    setIsSending(true)

    // Stop typing indicator
    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current)
    }
    if (isTypingRef.current) {
      isTypingRef.current = false
      socket.emitTyping(selectedId, false)
    }

    try {
      const saved = await messagesApi.sendMessage(selectedId, {
        content,
        type: 'text',
        clientTempId,
        parentMessageId: replyTarget?.id,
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

  const handleDraftChange = (value: string) => {
    setDraft(value)
    if (!selectedId) return
    
    if (value.trim().length > 0 && !isTypingRef.current) {
      isTypingRef.current = true
      socket.emitTyping(selectedId, true)
    }
    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current)
    }
    typingTimerRef.current = window.setTimeout(() => {
      if (isTypingRef.current && selectedId) {
        isTypingRef.current = false
        socket.emitTyping(selectedId, false)
      }
    }, 1800)
  }

  const submitMessage = () => {
    const trimmed = draft.trim()
    if (!trimmed || isSending) return
    handleSendMessage(trimmed)
  }

  const insertEmoji = (emoji: string) => {
    setDraft((prev) => prev + emoji)
    setShowPicker(null)
    // Focus textarea after inserting
    textareaRef.current?.focus()
  }

  const sendSticker = (sticker: string) => {
    if (!selectedId || isSending) return
    handleSendMessage(sticker)
    setShowPicker(null)
  }

  const handleReply = (message: Message) => {
    setReplyTarget({
      id: message.id,
      content: message.content,
      senderName: `${message.sender.firstName} ${message.sender.lastName}`,
      attachments: [], // TODO: Include attachments from Phase 4
    })
    textareaRef.current?.focus()
  }

  const handleCancelReply = () => {
    setReplyTarget(null)
  }

  const handleForward = (messageId: string) => {
    setForwardMessageId(messageId)
    setShowForwardDialog(true)
  }

  const handleForwardSubmit = async (conversationIds: string[]) => {
    if (!forwardMessageId) return
    
    try {
      await messagesApi.forwardMessage(forwardMessageId, conversationIds)
      toast.success(`Message forwarded to ${conversationIds.length} conversation${conversationIds.length > 1 ? 's' : ''}`)
      setShowForwardDialog(false)
      setForwardMessageId(null)
    } catch (error) {
      toast.error(extractApiError(error, 'Failed to forward message').message)
    }
  }

  // Filter conversations
  const filteredConversations = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return conversations.filter((conv) => {
      if (filterTab === 'direct' && conv.type !== 'direct') return false
      if (filterTab === 'groups' && conv.type === 'direct') return false
      if (!q) return true
      const display = getConversationDisplay(conv, user?.id ?? '')
      return (
        display.title.toLowerCase().includes(q) ||
        conv.participants.some((p) =>
          `${p.user.firstName} ${p.user.lastName}`.toLowerCase().includes(q)
        )
      )
    })
  }, [conversations, filterTab, searchQuery, user?.id])

  const currentUserId = user?.id ?? ''

  if (!user) {
    return (
      <MeetoraShell fullBleed>
        <div className="flex h-full items-center justify-center">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      </MeetoraShell>
    )
  }

  return (
    <MeetoraShell fullBleed>
      {/* Premium background gradient */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-gradient-to-br from-[#0A1931] via-[#1A3D63] to-[#0A1931]"
      />
      <motion.div
        aria-hidden="true"
        className="pointer-events-none fixed -right-32 top-16 size-[420px] rounded-full bg-[#4A7FA7]/10 blur-3xl"
        animate={{ x: [0, -24, 8, 0], y: [0, 18, -8, 0], scale: [1, 1.08, 0.98, 1] }}
        transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        aria-hidden="true"
        className="pointer-events-none fixed bottom-[-240px] left-[18%] size-[520px] rounded-full bg-[#B3CFE5]/[0.06] blur-3xl"
        animate={{ x: [0, 30, -12, 0], y: [0, -16, 10, 0] }}
        transition={{ duration: 20, repeat: Infinity, ease: 'easeInOut' }}
      />

      <div className="relative flex h-full w-full overflow-hidden">
        {/* LEFT: CONVERSATION SIDEBAR */}
        <aside
          className={cn(
            'z-10 h-full w-full flex-col border-r border-white/5 bg-[#1A3D63]/95 backdrop-blur-xl transition-transform duration-300 md:w-80 lg:w-96 md:flex md:translate-x-0',
            showMobileSidebar
              ? 'fixed inset-y-0 left-0 flex translate-x-0 shadow-2xl'
              : 'hidden md:flex'
          )}
        >
          {/* Sidebar Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-4">
            <div>
              <h1 className="text-lg font-bold tracking-tight text-[#F6FAFD]">
                Messages
              </h1>
              <p className="mt-0.5 text-xs text-[#B3CFE5]">
                {conversations.length} conversation{conversations.length !== 1 ? 's' : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setShowNewDialog(true)}
                className="text-[#B3CFE5] hover:bg-[#4A7FA7]/20 hover:text-[#F6FAFD]"
                aria-label="New conversation"
              >
                <MessageSquarePlus className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setShowMobileSidebar(false)}
                className="text-[#B3CFE5] hover:bg-[#4A7FA7]/20 hover:text-[#F6FAFD] md:hidden"
                aria-label="Close sidebar"
              >
                <X className="size-4" />
              </Button>
            </div>
          </div>

          {/* Search Bar */}
          <div className="shrink-0 px-4 pt-4">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#B3CFE5]/60"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search conversations..."
                className="h-10 w-full rounded-xl border border-white/10 bg-[#0A1931]/40 pl-10 pr-4 text-sm text-[#F6FAFD] placeholder:text-[#B3CFE5]/50 backdrop-blur-sm transition-all focus:border-[#4A7FA7] focus:outline-none focus:ring-2 focus:ring-[#4A7FA7]/30"
              />
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="shrink-0 px-4 pt-3">
            <div className="relative flex gap-1 rounded-lg bg-[#0A1931]/40 p-1">
              {(['all', 'direct', 'groups'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilterTab(tab)}
                  className={cn(
                    'relative z-10 flex-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                    filterTab === tab
                      ? 'text-[#F6FAFD]'
                      : 'text-[#B3CFE5] hover:bg-white/5 hover:text-[#F6FAFD]'
                  )}
                >
                  {filterTab === tab && (
                    <motion.span
                      layoutId="conversation-filter"
                      className="absolute inset-0 -z-10 rounded-lg bg-gradient-to-br from-[#4A7FA7] to-[#1A3D63] shadow-[0_6px_18px_rgba(74,127,167,0.28)]"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    />
                  )}
                  {tab.charAt(0).toUpperCase() + tab.slice(1)}
                </button>
              ))}
            </div>
          </div>

          {/* Conversation List */}
          <div className="flex-1 overflow-y-auto scrollbar-thin px-2 pt-3">
            {convLoading ? (
              <div className="space-y-2">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="flex items-center gap-3 rounded-xl border border-white/5 bg-[#0A1931]/30 p-3"
                  >
                    <div className="size-11 animate-pulse rounded-full bg-white/10" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-3/4 animate-pulse rounded bg-white/10" />
                      <div className="h-2.5 w-1/2 animate-pulse rounded bg-white/10" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <MessageSquare className="mb-3 size-10 text-[#B3CFE5]/40" />
                <p className="text-sm font-medium text-[#F6FAFD]">
                  {searchQuery ? 'No matches found' : 'No conversations yet'}
                </p>
                <p className="mt-1 text-xs text-[#B3CFE5]/70">
                  {searchQuery
                    ? 'Try a different search term'
                    : 'Start a new conversation'}
                </p>
                {!searchQuery && (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="mt-4 bg-[#4A7FA7] text-[#F6FAFD] hover:bg-[#4A7FA7]/80"
                    onClick={() => setShowNewDialog(true)}
                  >
                    <MessageSquarePlus className="size-4" />
                    New conversation
                  </Button>
                )}
              </div>
            ) : (
              <ul className="space-y-1 pb-4">
                {filteredConversations.map((conv) => {
                  const display = getConversationDisplay(conv, currentUserId)
                  const active = selectedId === conv.id
                  const unread = conv.unreadCount ?? 0
                  const lastMsg = conv.messages?.[0]
                  const typers = (typingByConv[conv.id] ?? []).filter(
                    (t) => t.userId !== currentUserId
                  )
                  const timeLabel = formatSidebarTime(
                    lastMsg?.createdAt ?? conv.lastMessageAt ?? conv.updatedAt
                  )

                  return (
                    <motion.li
                      key={conv.id}
                      layout
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      whileHover={{ y: -1 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectConversation(conv.id)}
                        className={cn(
                          'group relative flex w-full items-center gap-3 overflow-hidden rounded-xl border p-3 text-left transition-all duration-200',
                          active
                            ? 'border-[#4A7FA7]/70 bg-gradient-to-r from-[#4A7FA7]/25 to-[#1A3D63]/40 shadow-[0_10px_28px_rgba(10,25,49,0.28)]'
                            : 'border-transparent hover:border-white/10 hover:bg-[#0A1931]/40 hover:shadow-[0_8px_24px_rgba(10,25,49,0.18)]'
                        )}
                      >
                        {active && (
                          <motion.span
                            layoutId="active-conversation"
                            className="absolute bottom-3 left-0 top-3 w-1 rounded-r-full bg-[#B3CFE5] shadow-[0_0_14px_rgba(179,207,229,0.75)]"
                          />
                        )}
                        {/* Avatar */}
                        {conv.type === 'direct' ? (
                          <div className="relative">
                            <Avatar
                              src={display.avatarUrl}
                              name={display.title}
                              size="md"
                              className="ring-2 ring-[#4A7FA7]/30"
                            />
                            {/* Online indicator placeholder */}
                            <span className="absolute bottom-0 right-0 size-3 rounded-full border-2 border-[#1A3D63] bg-emerald-400" />
                          </div>
                        ) : (
                          <div className="flex size-11 items-center justify-center rounded-full border border-[#4A7FA7]/40 bg-[#4A7FA7]/20">
                            {conv.type === 'channel' ? (
                              <Hash className="size-5 text-[#B3CFE5]" />
                            ) : (
                              <Users className="size-5 text-[#B3CFE5]" />
                            )}
                          </div>
                        )}

                        {/* Content */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                'truncate text-sm font-semibold',
                                active ? 'text-[#F6FAFD]' : 'text-[#F6FAFD]/95'
                              )}
                            >
                              {display.title}
                            </span>
                            {timeLabel && (
                              <span className="shrink-0 text-[10px] font-medium text-[#B3CFE5]/70 tabular-nums">
                                {timeLabel}
                              </span>
                            )}
                          </div>

                          <div className="mt-0.5 flex items-center justify-between gap-2">
                            <p
                              className={cn(
                                'truncate text-xs',
                                typers.length > 0
                                  ? 'font-medium text-[#4A7FA7]'
                                  : unread > 0
                                    ? 'font-medium text-[#B3CFE5]'
                                    : 'text-[#B3CFE5]/60'
                              )}
                            >
                              {typers.length > 0
                                ? `${typers[0].displayName} is typing...`
                                : lastMsg
                                  ? lastMsg.isDeleted
                                    ? 'Message deleted'
                                    : `${lastMsg.senderId === currentUserId ? 'You: ' : ''}${lastMsg.content}`
                                  : display.subtitle}
                            </p>

                            {unread > 0 && !active && (
                              <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#4A7FA7] to-[#1A3D63] px-1.5 text-[10px] font-bold text-[#F6FAFD] shadow-md tabular-nums">
                                {unread > 99 ? '99+' : unread}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    </motion.li>
                  )
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* RIGHT: MESSAGE PANEL */}
        <main
          className={cn(
            'relative flex min-h-0 min-w-0 flex-1 flex-col',
            showMobilePanel || selectedId ? 'flex' : 'hidden md:flex'
          )}
        >
          {activeConversation ? (
            <>
              {/* Premium gradient overlay */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#0A1931]/40 via-transparent to-[#1A3D63]/20"
              />

              {/* Header */}
              <header className="relative z-10 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-white/10 bg-[#1A3D63]/80 px-4 backdrop-blur-xl sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={handleBack}
                    className="text-[#B3CFE5] hover:bg-white/10 hover:text-[#F6FAFD] md:hidden"
                    aria-label="Back"
                  >
                    <ArrowLeft className="size-4" />
                  </Button>

                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setShowMobileSidebar(true)}
                    className="text-[#B3CFE5] hover:bg-white/10 hover:text-[#F6FAFD] md:hidden"
                    aria-label="Open sidebar"
                  >
                    <Menu className="size-4" />
                  </Button>

                  {activeConversation.type === 'direct' ? (
                    <Avatar
                      src={getConversationDisplay(activeConversation, currentUserId).avatarUrl}
                      name={getConversationDisplay(activeConversation, currentUserId).title}
                      size="md"
                      className="ring-2 ring-[#4A7FA7]/30"
                    />
                  ) : (
                    <div className="flex size-10 items-center justify-center rounded-full border border-[#4A7FA7]/40 bg-[#4A7FA7]/20">
                      {activeConversation.type === 'channel' ? (
                        <Hash className="size-5 text-[#B3CFE5]" />
                      ) : (
                        <Users className="size-5 text-[#B3CFE5]" />
                      )}
                    </div>
                  )}

                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-bold text-[#F6FAFD]">
                      {getConversationDisplay(activeConversation, currentUserId).title}
                    </h2>
                    <p className="flex items-center gap-1.5 truncate text-xs text-[#B3CFE5]/80">
                      <span
                        className={cn(
                          'size-1.5 shrink-0 rounded-full',
                          socket.connectionState === 'connected'
                            ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                            : socket.connectionState === 'reconnecting'
                              ? 'animate-pulse bg-amber-400'
                              : 'bg-[#B3CFE5]/50'
                        )}
                        aria-label={
                          socket.connectionState === 'connected'
                            ? 'Connected'
                            : socket.connectionState === 'reconnecting'
                              ? 'Reconnecting'
                              : 'Disconnected'
                        }
                      />
                      {typingByConv[activeConversation.id]?.length > 0
                        ? `${typingByConv[activeConversation.id].map((t) => t.displayName).join(', ')} typing...`
                        : getConversationDisplay(activeConversation, currentUserId).subtitle}
                    </p>
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="text-[#B3CFE5] hover:bg-white/10 hover:text-[#F6FAFD]"
                    aria-label="Voice call"
                  >
                    <Phone className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="text-[#B3CFE5] hover:bg-white/10 hover:text-[#F6FAFD]"
                    aria-label="Video call"
                  >
                    <Video className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="text-[#B3CFE5] hover:bg-white/10 hover:text-[#F6FAFD]"
                    aria-label="Conversation info"
                  >
                    <Info className="size-4" />
                  </Button>
                </div>
              </header>

              {/* Message Stream */}
              <div className="relative z-10 flex min-h-0 flex-1 flex-col justify-end overflow-y-auto px-4 py-6 scrollbar-thin sm:px-6">
                {loadingMessagesFor === activeConversation.id ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="size-8 animate-spin text-[#B3CFE5]" />
                  </div>
                ) : messagesByConv[activeConversation.id]?.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95, y: 10 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      transition={{ duration: 0.3, ease: 'easeOut' }}
                      className="flex flex-col items-center"
                    >
                      {/* Avatar or Icon */}
                      {activeConversation.type === 'direct' ? (
                        <Avatar
                          src={getConversationDisplay(activeConversation, currentUserId).avatarUrl}
                          name={getConversationDisplay(activeConversation, currentUserId).title}
                          size="lg"
                          className="mb-6 ring-4 ring-[#4A7FA7]/30"
                        />
                      ) : (
                        <div className="mb-6 flex size-20 items-center justify-center rounded-full border-2 border-[#4A7FA7]/40 bg-gradient-to-br from-[#4A7FA7]/30 to-[#1A3D63]/20 backdrop-blur-sm">
                          {activeConversation.type === 'channel' ? (
                            <Hash className="size-10 text-[#B3CFE5]" />
                          ) : (
                            <Users className="size-10 text-[#B3CFE5]" />
                          )}
                        </div>
                      )}

                      {/* Welcome message */}
                      <h3 className="mb-2 text-lg font-bold text-[#F6FAFD]">
                        Start a conversation
                      </h3>
                      <p className="mb-6 max-w-sm text-sm leading-relaxed text-[#B3CFE5]/80">
                        This is the beginning of your conversation with{' '}
                        <span className="font-semibold text-[#F6FAFD]">
                          {getConversationDisplay(activeConversation, currentUserId).title}
                        </span>
                        . Send a message to get started.
                      </p>

                      {/* Decorative pulse animation */}
                      <motion.div
                        animate={{
                          scale: [1, 1.1, 1],
                          opacity: [0.3, 0.5, 0.3],
                        }}
                        transition={{
                          duration: 2,
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                        className="size-2 rounded-full bg-[#4A7FA7]"
                      />
                    </motion.div>
                  </div>
                ) : (
                  <div className="flex flex-col">
                    <AnimatePresence initial={false}>
                    {(messagesByConv[activeConversation.id] ?? []).map((msg, idx, arr) => {
                      const prev = arr[idx - 1]
                      const isMine = msg.senderId === currentUserId
                      const showDate =
                        !prev ||
                        !isSameCalendarDay(prev.createdAt, msg.createdAt)

                      return (
                        <React.Fragment key={msg.clientTempId ?? msg.id}>
                          {showDate && (
                            <div className="my-6 flex items-center gap-3">
                              <span className="h-px flex-1 bg-white/10" />
                              <span className="rounded-full border border-white/10 bg-[#1A3D63]/60 px-4 py-1 text-xs font-medium text-[#B3CFE5] backdrop-blur-sm">
                                {formatDateSeparator(msg.createdAt)}
                              </span>
                              <span className="h-px flex-1 bg-white/10" />
                            </div>
                          )}

                          <motion.div
                            layout="position"
                            initial={{ opacity: 0, y: 12, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            whileHover={{ y: -1 }}
                            transition={{ type: 'spring', stiffness: 380, damping: 28, mass: 0.7 }}
                            className={cn(
                              'mb-3 flex items-end gap-2',
                              isMine ? 'flex-row-reverse' : 'flex-row'
                            )}
                          >
                            {!isMine && (
                              <Avatar
                                src={msg.sender.profileImage}
                                name={`${msg.sender.firstName} ${msg.sender.lastName}`}
                                size="sm"
                                className="ring-2 ring-[#4A7FA7]/20"
                              />
                            )}

                            <div
                              className={cn(
                                'max-w-[75%] sm:max-w-[65%]',
                                isMine ? 'items-end' : 'items-start'
                              )}
                            >
                              {/* Replied Message */}
                              {msg.parentMessageId && (
                                <div className="mb-2">
                                  <RepliedMessage
                                    repliedMessage={{
                                      id: msg.parentMessageId,
                                      content: 'Original message', // TODO: Fetch parent message
                                      senderName: 'User',
                                      attachments: [],
                                    }}
                                    onClickReply={() => {
                                      // TODO: Scroll to parent message
                                    }}
                                  />
                                </div>
                              )}

                              {/* Message Bubble */}
                              <div
                                className={cn(
                                  'group relative rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-lg',
                                  isMine
                                    ? 'rounded-br-sm bg-gradient-to-br from-[#4A7FA7] to-[#1A3D63] text-[#F6FAFD]'
                                    : 'rounded-bl-sm border border-white/10 bg-[#1A3D63]/60 text-[#F6FAFD] backdrop-blur-md',
                                  msg.pending && 'opacity-70',
                                  msg.failed && 'border-red-500/30 bg-red-500/10 text-red-200'
                                )}
                              >
                                <div>{msg.content}</div>

                                {/* Hover Actions */}
                                {!msg.pending && !msg.failed && (
                                  <div
                                    className={cn(
                                      'absolute top-0 -translate-y-1/2 opacity-0 transition-opacity group-hover:opacity-100',
                                      isMine ? 'right-2' : 'left-2'
                                    )}
                                  >
                                    <div className="flex gap-1 rounded-lg border border-white/10 bg-[#0A1931] p-1 shadow-xl">
                                      <Button
                                        variant="ghost"
                                        size="icon-sm"
                                        onClick={() => handleReply(msg)}
                                        className="size-7 text-[#B3CFE5] hover:bg-white/10 hover:text-[#F6FAFD]"
                                        title="Reply"
                                      >
                                        <Reply className="size-3.5" />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="icon-sm"
                                        onClick={() => handleForward(msg.id)}
                                        className="size-7 text-[#B3CFE5] hover:bg-white/10 hover:text-[#F6FAFD]"
                                        title="Forward"
                                      >
                                        <Forward className="size-3.5" />
                                      </Button>
                                    </div>
                                  </div>
                                )}
                              </div>

                              <div className="mt-1 flex items-center gap-1 px-1 text-[10px] text-[#B3CFE5]/60 tabular-nums">
                                <span>
                                  {msg.failed
                                    ? 'Failed'
                                    : msg.pending
                                      ? 'Sending...'
                                      : formatMessageTime(msg.createdAt)}
                                </span>
                              </div>
                            </div>
                          </motion.div>
                        </React.Fragment>
                      )
                    })}
                  </AnimatePresence>

                  {/* Typing indicator */}
                  <AnimatePresence>
                    {typingByConv[activeConversation.id]?.length > 0 && (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 4 }}
                        className="mb-4 flex items-center gap-2"
                      >
                        <div className="rounded-2xl border border-white/10 bg-[#1A3D63]/60 px-4 py-3 backdrop-blur-md">
                          <div className="flex items-center gap-1.5">
                            <span className="size-2 animate-bounce rounded-full bg-[#B3CFE5]" />
                            <span
                              className="size-2 animate-bounce rounded-full bg-[#B3CFE5]"
                              style={{ animationDelay: '0.15s' }}
                            />
                            <span
                              className="size-2 animate-bounce rounded-full bg-[#B3CFE5]"
                              style={{ animationDelay: '0.3s' }}
                            />
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Scroll anchor */}
                  <div ref={messagesEndRef} />
                </div>
                )}
              </div>

              {/* Premium Message Composer */}
              <div className="relative z-10 shrink-0 border-t border-white/10 bg-[#1A3D63]/80 px-4 py-4 shadow-[0_-14px_40px_rgba(10,25,49,0.12)] backdrop-blur-xl sm:px-6">
                {/* Reply Preview */}
                <AnimatePresence>
                  {replyTarget && (
                    <div className="mb-3">
                      <ReplyPreview
                        replyTarget={replyTarget}
                        onCancelReply={handleCancelReply}
                      />
                    </div>
                  )}
                </AnimatePresence>

                {/* Emoji Picker */}
                <AnimatePresence>
                  {showPicker === 'emoji' && (
                    <div className="absolute bottom-full left-4 mb-2">
                      <EmojiPicker
                        onSelect={insertEmoji}
                        onClose={() => setShowPicker(null)}
                      />
                    </div>
                  )}
                </AnimatePresence>

                {/* Sticker Picker */}
                <AnimatePresence>
                  {showPicker === 'sticker' && (
                    <div className="absolute bottom-full left-4 mb-2">
                      <StickerPicker
                        onSelect={sendSticker}
                        onClose={() => setShowPicker(null)}
                      />
                    </div>
                  )}
                </AnimatePresence>

                <div className="flex items-end gap-3 rounded-2xl border border-transparent transition-all duration-200 focus-within:border-[#4A7FA7]/40 focus-within:bg-[#0A1931]/10 focus-within:shadow-[0_0_0_4px_rgba(74,127,167,0.08)]">
                  {/* Attachment & Emoji buttons */}
                  <div className="flex shrink-0 items-center gap-1 pb-2">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setShowPicker(showPicker === 'emoji' ? null : 'emoji')}
                      className={cn(
                        'text-[#B3CFE5] hover:bg-white/10 hover:text-[#F6FAFD]',
                        showPicker === 'emoji' && 'bg-[#4A7FA7]/20 text-[#F6FAFD]'
                      )}
                      aria-label="Emoji picker"
                    >
                      <Smile className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setShowPicker(showPicker === 'sticker' ? null : 'sticker')}
                      className={cn(
                        'text-[#B3CFE5] hover:bg-white/10 hover:text-[#F6FAFD]',
                        showPicker === 'sticker' && 'bg-[#4A7FA7]/20 text-[#F6FAFD]'
                      )}
                      aria-label="Sticker picker"
                    >
                      <Sparkles className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-[#B3CFE5] hover:bg-white/10 hover:text-[#F6FAFD]"
                      aria-label="Attach file"
                      title="Attach file (Phase 4)"
                    >
                      <Paperclip className="size-4" />
                    </Button>
                  </div>

                  {/* Text input */}
                  <div className="flex-1">
                    <textarea
                      ref={textareaRef}
                      value={draft}
                      onChange={(e) => handleDraftChange(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault()
                          submitMessage()
                        }
                      }}
                      rows={1}
                      maxLength={10000}
                      placeholder={`Message ${getConversationDisplay(activeConversation, currentUserId).title}...`}
                      className="max-h-32 min-h-[44px] w-full resize-none rounded-xl border border-white/10 bg-[#0A1931]/40 px-4 py-3 text-sm text-[#F6FAFD] placeholder:text-[#B3CFE5]/50 backdrop-blur-sm transition-all scrollbar-thin focus:border-[#4A7FA7] focus:outline-none focus:ring-2 focus:ring-[#4A7FA7]/30"
                    />
                  </div>

                  {/* Send & Voice buttons */}
                  <div className="flex shrink-0 items-center gap-1 pb-2">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-[#B3CFE5] hover:bg-white/10 hover:text-[#F6FAFD]"
                      aria-label="Voice message"
                      title="Voice message (Phase 6)"
                    >
                      <Mic className="size-4" />
                    </Button>
                    <motion.div
                      whileHover={draft.trim() && !isSending ? { scale: 1.06 } : undefined}
                      whileTap={draft.trim() && !isSending ? { scale: 0.92 } : undefined}
                      transition={{ type: 'spring', stiffness: 520, damping: 28 }}
                    >
                      <Button
                        onClick={submitMessage}
                        disabled={!draft.trim() || isSending}
                        size="icon-sm"
                        className="bg-gradient-to-br from-[#4A7FA7] to-[#1A3D63] text-[#F6FAFD] shadow-[0_8px_24px_rgba(74,127,167,0.28)] hover:from-[#5A94BA] hover:to-[#1A3D63] disabled:shadow-none"
                        aria-label="Send message"
                      >
                        {isSending ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Send className="size-4" />
                        )}
                      </Button>
                    </motion.div>
                  </div>
                </div>

                <p className="mt-2 hidden text-[10px] text-[#B3CFE5]/60 sm:block">
                  Press <kbd className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono">Enter</kbd> to send ·{' '}
                  <kbd className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono">Shift + Enter</kbd> for new line
                </p>
              </div>
            </>
          ) : (
            <div className="relative flex flex-1 items-center justify-center p-6">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#0A1931]/40 via-transparent to-[#1A3D63]/20"
              />
              <div className="relative text-center">
                <MessageSquare className="mx-auto mb-4 size-16 text-[#B3CFE5]/40" />
                <EmptyState
                  icon={<div />}
                  title="Select a conversation"
                  description="Choose a direct message or group thread from the sidebar to start chatting."
                  action={
                    <Button
                      variant="primary"
                      onClick={() => setShowNewDialog(true)}
                      className="bg-gradient-to-br from-[#4A7FA7] to-[#1A3D63] text-[#F6FAFD] hover:from-[#4A7FA7]/90 hover:to-[#1A3D63]/90"
                    >
                      <MessageSquarePlus />
                      New conversation
                    </Button>
                  }
                />
              </div>
            </div>
          )}
        </main>
      </div>

      {/* New Conversation Dialog */}
      <NewConversationDialog
        open={showNewDialog}
        onOpenChange={setShowNewDialog}
        workspaceId={workspaceId}
        onCreated={handleSelectConversation}
      />

      {/* Forward Dialog */}
      <ForwardDialog
        isOpen={showForwardDialog}
        onClose={() => {
          setShowForwardDialog(false)
          setForwardMessageId(null)
        }}
        conversations={
          conversations.map((conv) => ({
            id: conv.id,
            name: getConversationDisplay(conv, currentUserId).title,
            type: conv.type,
            avatarUrl: getConversationDisplay(conv, currentUserId).avatarUrl,
            participantCount: conv.participants?.length,
          })) as ForwardConversation[]
        }
        onForward={handleForwardSubmit}
      />
    </MeetoraShell>
  )
}

// Helper: Check if two dates are same calendar day
function isSameCalendarDay(a?: string, b?: string): boolean {
  if (!a || !b) return false
  const da = new Date(a)
  const db = new Date(b)
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  )
}
