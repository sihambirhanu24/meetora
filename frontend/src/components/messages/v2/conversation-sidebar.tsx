'use client'

import * as React from 'react'
import { Hash, MessageSquarePlus, Search, Users } from 'lucide-react'
import type { Conversation, TypingEvent } from '@/features/messages/types'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Skeleton, SkeletonAvatar } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils/cn'
import {
  formatSidebarTime,
  getConversationDisplay,
} from './conversation-helpers'

type FilterTab = 'all' | 'direct' | 'group'

export interface ConversationSidebarProps {
  conversations: Conversation[]
  currentUserId: string
  selectedId: string | null
  searchQuery: string
  typingByConversation: Record<string, TypingEvent[]>
  isLoading: boolean
  onSearchChange: (value: string) => void
  onSelectConversation: (conversationId: string) => void
  onNewConversation: () => void
}

export function ConversationSidebar({
  conversations,
  currentUserId,
  selectedId,
  searchQuery,
  typingByConversation,
  isLoading,
  onSearchChange,
  onSelectConversation,
  onNewConversation,
}: ConversationSidebarProps) {
  const [filterTab, setFilterTab] = React.useState<FilterTab>('all')

  const filtered = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return conversations.filter((conv) => {
      if (filterTab === 'direct' && conv.type !== 'direct') return false
      if (filterTab === 'group' && conv.type === 'direct') return false
      if (!q) return true
      const display = getConversationDisplay(conv, currentUserId)
      return (
        display.title.toLowerCase().includes(q) ||
        conv.participants.some((p) =>
          `${p.user.firstName} ${p.user.lastName}`.toLowerCase().includes(q)
        )
      )
    })
  }, [conversations, filterTab, searchQuery, currentUserId])

  return (
    <aside
      aria-label="Conversations"
      className="flex h-full w-full flex-col border-r border-subtle bg-surface md:w-[320px] lg:w-[340px] shrink-0"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-subtle px-4 py-3.5">
        <div>
          <h1 className="text-base font-semibold tracking-tight text-ink-primary">
            Messages
          </h1>
          <p className="text-xs text-ink-muted">Direct &amp; group threads</p>
        </div>
        <Button
          variant="primary"
          size="sm"
          onClick={onNewConversation}
          aria-label="Start new conversation"
        >
          <MessageSquarePlus aria-hidden="true" />
          New
        </Button>
      </div>

      {/* Search + filter tabs */}
      <div className="flex flex-col gap-2.5 border-b border-subtle p-3">
        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-3 size-4 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search conversations..."
            aria-label="Search conversations"
            className="h-9 w-full rounded-lg border border-subtle bg-surface-muted/70 pl-9 pr-3 text-sm text-ink-primary placeholder:text-ink-muted transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
          />
        </div>

        <div
          role="tablist"
          aria-label="Filter conversations"
          className="grid grid-cols-3 gap-1 rounded-lg bg-surface-muted p-0.5"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'direct', label: 'Direct' },
              { id: 'group', label: 'Groups' },
            ] as const
          ).map(({ id, label }) => {
            const active = filterTab === id
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setFilterTab(id)}
                className={cn(
                  'rounded-md py-1 text-xs font-medium transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                  active
                    ? 'bg-surface text-ink-primary shadow-xs'
                    : 'text-ink-secondary hover:text-ink-primary'
                )}
              >
                {label}
              </button>
            )
          })}
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto p-2 scrollbar-thin">
        {isLoading ? (
          <div className="flex flex-col gap-2 p-1">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-3 rounded-xl p-2.5">
                <SkeletonAvatar />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-3.5 w-2/3" />
                  <Skeleton className="h-3 w-4/5" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
            <p className="text-sm font-medium text-ink-primary">
              {searchQuery ? 'No matching conversations' : 'No conversations yet'}
            </p>
            <p className="mt-1 text-xs text-ink-muted leading-relaxed">
              {searchQuery
                ? 'Try a different name or filter.'
                : 'Start a direct message or group chat with your teammates.'}
            </p>
            {!searchQuery ? (
              <Button
                variant="secondary"
                size="sm"
                className="mt-4"
                onClick={onNewConversation}
              >
                <MessageSquarePlus aria-hidden="true" />
                Start a chat
              </Button>
            ) : null}
          </div>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {filtered.map((conv) => {
              const display = getConversationDisplay(conv, currentUserId)
              const active = selectedId === conv.id
              const unread = conv.unreadCount ?? 0
              const lastMsg = conv.messages?.[0]
              const typers = (typingByConversation[conv.id] ?? []).filter(
                (t) => t.userId !== currentUserId
              )
              const timeLabel = formatSidebarTime(
                lastMsg?.createdAt ?? conv.lastMessageAt ?? conv.updatedAt
              )

              return (
                <li key={conv.id}>
                  <button
                    type="button"
                    onClick={() => onSelectConversation(conv.id)}
                    aria-current={active ? 'true' : undefined}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                      active
                        ? 'bg-accent-soft border border-primary/15'
                        : 'border border-transparent hover:bg-surface-muted'
                    )}
                  >
                    {conv.type === 'direct' ? (
                      <Avatar
                        src={display.avatarUrl}
                        name={display.title}
                        size="md"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-subtle bg-surface-muted text-primary"
                      >
                        {conv.type === 'channel' ? (
                          <Hash className="size-4" />
                        ) : (
                          <Users className="size-4" />
                        )}
                      </span>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            'truncate text-sm',
                            unread > 0 || active
                              ? 'font-semibold text-ink-primary'
                              : 'font-medium text-ink-primary'
                          )}
                        >
                          {display.title}
                        </span>
                        {timeLabel ? (
                          <span className="shrink-0 text-[11px] text-ink-muted tabular-nums">
                            {timeLabel}
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <p
                          className={cn(
                            'truncate text-xs',
                            typers.length > 0
                              ? 'font-medium text-primary'
                              : unread > 0
                                ? 'font-medium text-ink-secondary'
                                : 'text-ink-muted'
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

                        {unread > 0 && !active ? (
                          <span
                            aria-label={`${unread} unread`}
                            className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums"
                          >
                            {unread > 99 ? '99+' : unread}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </aside>
  )
}
