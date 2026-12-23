'use client'

import * as React from 'react'
import { motion } from 'framer-motion'
import { Lock, Send, X } from 'lucide-react'
import type { MeetingChatMessage } from '@/features/meetings/types'
import { cn } from '@/lib/utils/cn'
import { MOTION_EASE } from '@/lib/motion'

export interface ChatDrawerProps {
  messages: MeetingChatMessage[]
  currentUserId: string
  isHost: boolean
  chatAllowed: boolean
  isConnected: boolean
  onSendMessage: (text: string) => void
  onClose: () => void
}

function getSenderName(msg: MeetingChatMessage): string {
  if (msg.userName) return msg.userName
  const person = msg.sender ?? msg.user
  if (person) {
    return `${person.firstName} ${person.lastName}`.trim() || 'Participant'
  }
  return 'Participant'
}

function formatTime(iso?: string): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

/**
 * In-meeting Socket.IO + REST persistent chat drawer.
 * Renders all messages strictly as plain text (zero HTML injection).
 */
export function ChatDrawer({
  messages,
  currentUserId,
  isHost,
  chatAllowed,
  isConnected,
  onSendMessage,
  onClose,
}: ChatDrawerProps) {
  const [draft, setDraft] = React.useState('')
  const bottomRef = React.useRef<HTMLDivElement | null>(null)
  const canSend = isHost || chatAllowed

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = draft.trim()
    if (!trimmed || !canSend || !isConnected) return
    onSendMessage(trimmed)
    setDraft('')
  }

  return (
    <motion.aside
      aria-label="In-meeting chat"
      initial={{ x: 24, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 24, opacity: 0 }}
      transition={{ duration: 0.2, ease: MOTION_EASE }}
      className="flex h-full w-full flex-col border-l border-subtle bg-surface sm:w-[340px] shrink-0"
    >
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-subtle px-4">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary">Meeting Chat</h2>
          <p className="text-[11px] text-ink-muted">
            Messages are saved to this meeting
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close chat"
          className="inline-flex size-8 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      {/* Messages feed */}
      <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4 scrollbar-thin">
        {messages.length === 0 ? (
          <div className="my-auto text-center">
            <p className="text-sm font-medium text-ink-secondary">
              No messages yet
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Start the conversation with everyone in this meeting.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.userId === currentUserId
            return (
              <div
                key={msg.id}
                className={cn(
                  'flex flex-col gap-1',
                  isMine ? 'items-end' : 'items-start'
                )}
              >
                <div className="flex items-center gap-2 px-1 text-[11px] text-ink-muted">
                  <span className="font-medium text-ink-secondary">
                    {isMine ? 'You' : getSenderName(msg)}
                  </span>
                  <span className="tabular-nums">
                    {msg.pending
                      ? 'Sending...'
                      : formatTime(msg.createdAt ?? msg.timestamp)}
                  </span>
                </div>
                <div
                  className={cn(
                    'max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm leading-relaxed',
                    isMine
                      ? 'rounded-tr-sm bg-primary text-primary-foreground'
                      : 'rounded-tl-sm bg-surface-muted text-ink-primary',
                    msg.pending && 'opacity-70'
                  )}
                >
                  {msg.message}
                </div>
              </div>
            )
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="border-t border-subtle p-3">
        {!canSend ? (
          <div className="flex items-center gap-2 rounded-xl border border-subtle bg-surface-muted px-3 py-2.5 text-xs text-ink-muted">
            <Lock className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Chat has been disabled by the host.</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={2000}
              disabled={!isConnected}
              placeholder={
                isConnected ? 'Send a message...' : 'Reconnecting to chat...'
              }
              aria-label="Chat message"
              className="h-10 flex-1 rounded-xl border border-subtle bg-surface-muted px-3.5 text-sm text-ink-primary placeholder:text-ink-muted focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!draft.trim() || !isConnected}
              aria-label="Send message"
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <Send className="size-4" aria-hidden="true" />
            </button>
          </form>
        )}
      </div>
    </motion.aside>
  )
}
