'use client'

import * as React from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { formatDistanceToNow } from 'date-fns'
import { motion } from 'framer-motion'
import {
  Activity,
  Bell,
  ChevronRight,
  Clock,
  MessageSquare,
  Video,
} from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { usePreviousMeetings } from '@/features/meetings/hooks/use-meetings'
import { useConversations } from '@/features/messages/hooks/use-messages'
import apiClient from '@/lib/api/axios'
import { isSafeInternalPath } from '@/lib/security/url'
import { TRANSITION_SPRING } from '@/lib/motion'
import { cn } from '@/lib/utils/cn'

type FeedTab = 'activity' | 'recent' | 'messages'

interface ActivityItem {
  id: string
  type: string
  title: string
  description: string
  timestamp: string
  url?: string | null
}

function getDurationLabel(startIso: string, endIso: string): string {
  const mins = Math.max(
    1,
    Math.round(
      (new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000
    )
  )
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60)
    const rem = mins % 60
    return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`
  }
  return `${mins}m`
}

export function ActivityFeedPanel({ currentUserId }: { currentUserId: string }) {
  const [tab, setTab] = React.useState<FeedTab>('activity')

  const { data: activities = [], isLoading: activityLoading } = useQuery({
    queryKey: ['dashboard-activity'],
    queryFn: async () => {
      const { data } = await apiClient.get<ActivityItem[]>('/users/me/activity')
      return Array.isArray(data) ? data : []
    },
    staleTime: 60 * 1000,
  })

  const { data: previousMeetings = [], isLoading: previousLoading } =
    usePreviousMeetings()
  const { data: conversations = [], isLoading: conversationsLoading } =
    useConversations()

  const tabs: Array<{ id: FeedTab; label: string }> = [
    { id: 'activity', label: 'Activity' },
    { id: 'recent', label: 'Recent meetings' },
    { id: 'messages', label: 'Messages' },
  ]

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-col gap-3 space-y-0 border-b border-subtle pb-4 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="flex items-center gap-2 text-base">
          <Activity className="size-4 text-primary" aria-hidden="true" />
          Recent activity &amp; quick access
        </CardTitle>

        <div
          role="tablist"
          aria-label="Activity sections"
          className="inline-flex w-fit items-center overflow-x-auto rounded-lg border border-subtle bg-surface-muted p-0.5"
        >
          {tabs.map((item) => {
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={cn(
                  'relative whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                  active
                    ? 'text-ink-primary'
                    : 'text-ink-secondary hover:text-ink-primary'
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="dashboard-activity-tab"
                    transition={TRANSITION_SPRING}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-md bg-surface shadow-xs"
                  />
                ) : null}
                <span className="relative z-10">{item.label}</span>
              </button>
            )
          })}
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {tab === 'activity' ? (
          activityLoading ? (
            <div className="flex flex-col gap-2.5 p-5">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : activities.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Bell className="size-5" aria-hidden="true" />}
                title="No recent activity"
                description="Notifications, meeting updates, and workspace activity will appear here."
              />
            </div>
          ) : (
            <ul className="divide-y divide-subtle">
              {activities.slice(0, 6).map((item) => {
                const isMeeting = item.type === 'meeting'
                const Icon = isMeeting ? Video : Bell
                const href =
                  item.url && isSafeInternalPath(item.url) ? item.url : null
                const inner = (
                  <div className="flex items-start justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-surface-muted/50">
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className={cn(
                          'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border',
                          isMeeting
                            ? 'border-primary/20 bg-accent-soft text-primary'
                            : 'border-subtle bg-surface-muted text-ink-secondary'
                        )}
                      >
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink-primary">
                          {item.title}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-ink-secondary">
                          {item.description}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-[11px] text-ink-muted">
                      {formatDistanceToNow(new Date(item.timestamp), {
                        addSuffix: true,
                      })}
                    </span>
                  </div>
                )
                return (
                  <li key={`${item.type}-${item.id}`}>
                    {href ? <Link href={href}>{inner}</Link> : inner}
                  </li>
                )
              })}
            </ul>
          )
        ) : tab === 'recent' ? (
          previousLoading ? (
            <div className="flex flex-col gap-2.5 p-5">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : previousMeetings.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Video className="size-5" aria-hidden="true" />}
                title="No past meetings yet"
                description="Completed meetings will be summarized here for quick follow-up."
              />
            </div>
          ) : (
            <ul className="divide-y divide-subtle">
              {previousMeetings.slice(0, 5).map((m) => (
                <li key={m.id}>
                  <Link
                    href={`/meetings/details/${m.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-surface-muted/50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink-primary">
                        {m.title}
                      </p>
                      <p className="mt-0.5 inline-flex items-center gap-2 text-xs text-ink-secondary">
                        <span>
                          {new Date(m.startTime).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="size-3 text-ink-muted" aria-hidden="true" />
                          {getDurationLabel(m.startTime, m.endTime)}
                        </span>
                      </p>
                    </div>
                    <ChevronRight
                      className="size-4 shrink-0 text-ink-muted"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )
        ) : conversationsLoading ? (
          <div className="flex flex-col gap-2.5 p-5">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14 w-full rounded-xl" />
            ))}
          </div>
        ) : conversations.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<MessageSquare className="size-5" aria-hidden="true" />}
              title="No conversations yet"
              description="Start a direct or group message with your teammates."
            />
          </div>
        ) : (
          <ul className="divide-y divide-subtle">
            {conversations.slice(0, 5).map((conv) => {
              const otherParticipant =
                conv.type === 'direct'
                  ? conv.participants.find((p) => p.userId !== currentUserId)
                  : undefined
              const displayName =
                conv.name ||
                (otherParticipant
                  ? `${otherParticipant.user.firstName} ${otherParticipant.user.lastName}`.trim()
                  : 'Conversation')
              const lastMsg = conv.messages?.[0]
              const unread = conv.unreadCount ?? 0

              return (
                <li key={conv.id}>
                  <Link
                    href={`/messages?conversation=${encodeURIComponent(conv.id)}`}
                    className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-surface-muted/50"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar
                        src={otherParticipant?.user.profileImage}
                        name={displayName}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink-primary">
                          {displayName}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-ink-secondary">
                          {lastMsg?.content || 'No messages yet'}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {unread > 0 ? (
                        <Badge variant="primary" className="tabular-nums">
                          {unread}
                        </Badge>
                      ) : null}
                      <ChevronRight
                        className="size-4 text-ink-muted"
                        aria-hidden="true"
                      />
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
