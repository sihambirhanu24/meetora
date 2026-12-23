'use client'

import * as React from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowDown,
  ArrowLeft,
  Check,
  CheckCheck,
  Hash,
  Loader2,
  Send,
  Trash2,
  Users,
  WifiOff,
  X,
} from 'lucide-react'
import type {
  Conversation,
  Message,
  TypingEvent,
} from '@/features/messages/types'
import { Avatar } from '@/components/ui/avatar'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Skeleton, SkeletonAvatar } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils/cn'
import { MOTION_EASE } from '@/lib/motion'
import type { MessagesSocketState } from '@/hooks/use-messages-socket'
import {
  formatDateSeparator,
  formatMessageTime,
  getConversationDisplay,
} from './conversation-helpers'

export interface MessagePanelProps {
  conversation: Conversation
  messages: Message[]
  currentUserId: string
  typingUsers: TypingEvent[]
  connectionState: MessagesSocketState
  isLoadingMessages: boolean
  isSending: boolean
  onBack: () => void
  onSendMessage: (content: string, replyToId?: string) => Promise<void>
  onDeleteMessage: (messageId: string) => Promise<void>
  onTypingChange: (isTyping: boolean) => void
}

function isMessageReadByOthers(
  msg: Message,
  conversation: Conversation,
  currentUserId: string
): boolean {
  const msgTime = new Date(msg.createdAt).getTime()
  if (Number.isNaN(msgTime)) return false
  return conversation.participants.some((p) => {
    if (p.userId === currentUserId || p.leftAt) return false
    if (!p.lastReadAt) return false
    return new Date(p.lastReadAt).getTime() >= msgTime
  })
}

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

export function MessagePanel({
  conversation,
  messages,
  currentUserId,
  typingUsers,
  connectionState,
  isLoadingMessages,
  isSending,
  onBack,
  onSendMessage,
  onDeleteMessage,
  onTypingChange,
}: MessagePanelProps) {
  const display = getConversationDisplay(conversation, currentUserId)
  const [draft, setDraft] = React.useState('')
  const [replyTo, setReplyTo] = React.useState<Message | null>(null)
  const [pendingDelete, setPendingDelete] = React.useState<Message | null>(null)
  const [isDeleting, setIsDeleting] = React.useState(false)
  const [showScrollDown, setShowScrollDown] = React.useState(false)

  const scrollRef = React.useRef<HTMLDivElement | null>(null)
  const typingTimerRef = React.useRef<number | null>(null)
  const isTypingRef = React.useRef(false)
  const stickToBottomRef = React.useRef(true)

  const scrollToBottom = React.useCallback((smooth = true) => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    })
  }, [])

  // Auto-scroll when switching conversation or receiving new messages while near bottom
  React.useEffect(() => {
    if (stickToBottomRef.current) {
      scrollToBottom(false)
    }
  }, [conversation.id, messages.length, scrollToBottom])

  // Clean up typing indicator timer on unmount or thread switch
  React.useEffect(() => {
    return () => {
      if (typingTimerRef.current) {
        window.clearTimeout(typingTimerRef.current)
      }
      if (isTypingRef.current) {
        isTypingRef.current = false
        onTypingChange(false)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation.id])

  const handleScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    const nearBottom = distanceFromBottom < 120
    stickToBottomRef.current = nearBottom
    setShowScrollDown(!nearBottom)
  }

  const handleDraftChange = (value: string) => {
    setDraft(value)
    if (value.trim().length > 0 && !isTypingRef.current) {
      isTypingRef.current = true
      onTypingChange(true)
    }
    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current)
    }
    typingTimerRef.current = window.setTimeout(() => {
      if (isTypingRef.current) {
        isTypingRef.current = false
        onTypingChange(false)
      }
    }, 1800)
  }

  const submitMessage = async () => {
    const trimmed = draft.trim()
    if (!trimmed || isSending) return

    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current)
    }
    if (isTypingRef.current) {
      isTypingRef.current = false
      onTypingChange(false)
    }

    const replyId = replyTo?.id
    setDraft('')
    setReplyTo(null)
    stickToBottomRef.current = true

    await onSendMessage(trimmed, replyId)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submitMessage()
    }
  }

  const confirmDelete = async () => {
    if (!pendingDelete) return
    setIsDeleting(true)
    try {
      await onDeleteMessage(pendingDelete.id)
      setPendingDelete(null)
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <section
      aria-label={`Conversation with ${display.title}`}
      className="relative flex h-full min-w-0 flex-1 flex-col bg-canvas"
    >
      {/* Header */}
      <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-subtle bg-surface px-4 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to conversations"
            className="inline-flex size-8 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink-primary md:hidden"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
          </button>

          {conversation.type === 'direct' ? (
            <Avatar src={display.avatarUrl} name={display.title} size="md" />
          ) : (
            <span
              aria-hidden="true"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-subtle bg-accent-soft text-primary"
            >
              {conversation.type === 'channel' ? (
                <Hash className="size-4" />
              ) : (
                <Users className="size-4" />
              )}
            </span>
          )}

          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-ink-primary">
              {display.title}
            </h2>
            <p className="truncate text-xs text-ink-muted">
              {typingUsers.length > 0
                ? `${typingUsers.map((t) => t.displayName).join(', ')} typing...`
                : display.subtitle}
            </p>
          </div>
        </div>

        {/* Connection indicator */}
        <div className="flex shrink-0 items-center gap-2">
          {connectionState === 'reconnecting' ? (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning-soft px-2.5 py-0.5 text-[11px] font-medium text-warning-foreground"
            >
              <Loader2 className="size-3 animate-spin" aria-hidden="true" />
              Syncing...
            </span>
          ) : connectionState === 'disconnected' ? (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 rounded-full border border-danger/25 bg-danger-soft px-2.5 py-0.5 text-[11px] font-medium text-danger-foreground"
            >
              <WifiOff className="size-3" aria-hidden="true" />
              Offline
            </span>
          ) : (
            <span
              role="status"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-success/25 bg-success-soft px-2.5 py-0.5 text-[11px] font-medium text-success-foreground"
            >
              <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
              Live
            </span>
          )}
        </div>
      </header>

      {/* Message stream */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex flex-1 flex-col gap-1 overflow-y-auto px-4 py-5 sm:px-6 scrollbar-thin"
      >
        {isLoadingMessages ? (
          <div className="flex flex-col gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className={cn(
                  'flex items-end gap-2.5',
                  i % 2 === 0 && 'flex-row-reverse'
                )}
              >
                <SkeletonAvatar size="sm" />
                <Skeleton
                  className={cn('h-12 rounded-2xl', i % 2 === 0 ? 'w-56' : 'w-64')}
                />
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="my-auto flex flex-col items-center justify-center text-center">
            <p className="text-sm font-semibold text-ink-primary">
              No messages yet
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-ink-muted">
              Send the first message to start this conversation with{' '}
              {display.title}.
            </p>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {messages.map((msg, idx) => {
              const prev = messages[idx - 1]
              const isMine = msg.senderId === currentUserId
              const showDate = !isSameCalendarDay(prev?.createdAt, msg.createdAt)
              const groupedWithPrev =
                !showDate &&
                prev?.senderId === msg.senderId &&
                new Date(msg.createdAt).getTime() -
                  new Date(prev.createdAt).getTime() <
                  5 * 60 * 1000
              const readByOthers =
                isMine && !msg.pending && isMessageReadByOthers(msg, conversation, currentUserId)

              return (
                <React.Fragment key={msg.clientTempId ?? msg.id}>
                  {showDate ? (
                    <div className="my-4 flex items-center gap-3">
                      <span className="h-px flex-1 bg-subtle" />
                      <span className="rounded-full border border-subtle bg-surface px-3 py-0.5 text-[11px] font-medium text-ink-muted">
                        {formatDateSeparator(msg.createdAt)}
                      </span>
                      <span className="h-px flex-1 bg-subtle" />
                    </div>
                  ) : null}

                  <motion.div
                    layout="position"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16, ease: MOTION_EASE }}
                    className={cn(
                      'group flex items-end gap-2.5',
                      isMine ? 'flex-row-reverse' : 'flex-row',
                      groupedWithPrev ? 'mt-0.5' : 'mt-3'
                    )}
                  >
                    {/* Peer avatar on first message of group */}
                    {!isMine ? (
                      groupedWithPrev ? (
                        <span className="w-8 shrink-0" aria-hidden="true" />
                      ) : (
                        <Avatar
                          src={msg.sender.profileImage}
                          name={`${msg.sender.firstName} ${msg.sender.lastName}`}
                          size="sm"
                        />
                      )
                    ) : null}

                    <div
                      className={cn(
                        'flex max-w-[78%] sm:max-w-[68%] flex-col',
                        isMine ? 'items-end' : 'items-start'
                      )}
                    >
                      {!groupedWithPrev && !isMine && conversation.type !== 'direct' ? (
                        <span className="mb-1 px-1 text-[11px] font-medium text-ink-muted">
                          {msg.sender.firstName} {msg.sender.lastName}
                        </span>
                      ) : null}

                      <div className="flex items-center gap-1.5">
                        {isMine && !msg.pending && !msg.failed ? (
                          <button
                            type="button"
                            onClick={() => setPendingDelete(msg)}
                            aria-label="Delete message"
                            className="inline-flex size-7 items-center justify-center rounded-lg text-ink-muted opacity-0 transition-all hover:bg-danger-soft hover:text-danger group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/40"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </button>
                        ) : null}

                        <div
                          className={cn(
                            'rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words shadow-xs',
                            isMine
                              ? 'rounded-br-sm bg-primary text-primary-foreground'
                              : 'rounded-bl-sm border border-subtle bg-surface text-ink-primary',
                            msg.pending && 'opacity-70',
                            msg.failed && 'border-danger bg-danger-soft text-danger-foreground'
                          )}
                        >
                          {msg.parentMessage ? (
                            <div
                              className={cn(
                                'mb-2 rounded-lg border-l-2 px-2.5 py-1 text-xs',
                                isMine
                                  ? 'border-white/50 bg-white/10 text-white/90'
                                  : 'border-primary/40 bg-surface-muted text-ink-secondary'
                              )}
                            >
                              <span className="font-semibold">
                                {msg.parentMessage.sender.firstName}:{' '}
                              </span>
                              <span className="line-clamp-1">
                                {msg.parentMessage.content}
                              </span>
                            </div>
                          ) : null}
                          {msg.content}
                        </div>
                      </div>

                      <div className="mt-1 flex items-center gap-1 px-1 text-[10px] text-ink-muted tabular-nums">
                        <span>
                          {msg.failed
                            ? 'Failed to send'
                            : msg.pending
                              ? 'Sending...'
                              : formatMessageTime(msg.createdAt)}
                        </span>
                        {isMine && !msg.pending && !msg.failed ? (
                          readByOthers ? (
                            <CheckCheck
                              className="size-3 text-primary"
                              aria-label="Read"
                            />
                          ) : (
                            <Check
                              className="size-3 text-ink-muted"
                              aria-label="Sent"
                            />
                          )
                        ) : null}
                      </div>
                    </div>
                  </motion.div>
                </React.Fragment>
              )
            })}
          </AnimatePresence>
        )}

        {/* Typing indicator bubble */}
        <AnimatePresence>
          {typingUsers.length > 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              className="mt-2 flex items-center gap-2 text-xs text-ink-muted"
              role="status"
              aria-live="polite"
            >
              <span className="inline-flex items-center gap-1 rounded-full border border-subtle bg-surface px-3 py-1.5">
                <span className="size-1.5 rounded-full bg-primary animate-bounce" />
                <span
                  className="size-1.5 rounded-full bg-primary animate-bounce"
                  style={{ animationDelay: '120ms' }}
                />
                <span
                  className="size-1.5 rounded-full bg-primary animate-bounce"
                  style={{ animationDelay: '240ms' }}
                />
              </span>
              <span>
                {typingUsers.map((t) => t.displayName).join(', ')}{' '}
                {typingUsers.length === 1 ? 'is' : 'are'} typing...
              </span>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* Scroll-to-latest button */}
      {showScrollDown ? (
        <button
          type="button"
          onClick={() => {
            stickToBottomRef.current = true
            scrollToBottom(true)
          }}
          aria-label="Scroll to latest message"
          className="absolute bottom-24 right-6 inline-flex size-9 items-center justify-center rounded-full border border-subtle bg-surface text-ink-primary shadow-md transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          <ArrowDown className="size-4" aria-hidden="true" />
        </button>
      ) : null}

      {/* Composer */}
      <div className="shrink-0 border-t border-subtle bg-surface px-4 py-3 sm:px-5">
        {replyTo ? (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-subtle bg-surface-muted px-3 py-1.5 text-xs">
            <span className="truncate text-ink-secondary">
              Replying to{' '}
              <strong className="text-ink-primary">
                {replyTo.sender.firstName}
              </strong>
              : {replyTo.content}
            </span>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              aria-label="Cancel reply"
              className="text-ink-muted hover:text-ink-primary"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        <div className="flex items-end gap-2.5">
          <textarea
            value={draft}
            onChange={(e) => handleDraftChange(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            maxLength={10000}
            placeholder={`Message ${display.title}...`}
            aria-label={`Message ${display.title}`}
            className="max-h-32 min-h-[42px] flex-1 resize-none rounded-xl border border-subtle bg-surface-muted/70 px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 scrollbar-thin"
          />
          <button
            type="button"
            onClick={submitMessage}
            disabled={!draft.trim() || isSending}
            aria-label="Send message"
            className="inline-flex size-[42px] shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs transition-[background-color,transform] hover:bg-primary-hover active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            {isSending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
        <p className="mt-1.5 hidden text-[11px] text-ink-muted sm:block">
          Press <kbd className="font-mono">Enter</kbd> to send ·{' '}
          <kbd className="font-mono">Shift + Enter</kbd> for a new line
        </p>
      </div>

      {/* Delete confirmation dialog */}
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        title="Delete this message?"
        description="This message will be removed from the conversation for everyone."
        confirmLabel="Delete message"
        cancelLabel="Cancel"
        variant="destructive"
        isLoading={isDeleting}
        onConfirm={confirmDelete}
      />
    </section>
  )
}
