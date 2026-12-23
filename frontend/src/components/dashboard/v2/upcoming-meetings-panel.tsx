'use client'

import * as React from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import {
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Video,
  X,
} from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { Badge, MeetingStatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from '@/components/ui/toaster'
import {
  usePendingInvites,
  useUpcomingMeetings,
  useUpdateParticipantStatus,
} from '@/features/meetings/hooks/use-meetings'
import { extractApiError } from '@/lib/api/error'
import { TRANSITION_SPRING } from '@/lib/motion'
import { cn } from '@/lib/utils/cn'

type PanelTab = 'upcoming' | 'invites'

function formatMeetingTime(startIso: string, endIso: string): {
  dateLabel: string
  timeLabel: string
} {
  const start = new Date(startIso)
  const end = new Date(endIso)
  const now = new Date()
  const isToday =
    start.getFullYear() === now.getFullYear() &&
    start.getMonth() === now.getMonth() &&
    start.getDate() === now.getDate()
  const tomorrow = new Date(now)
  tomorrow.setDate(now.getDate() + 1)
  const isTomorrow =
    start.getFullYear() === tomorrow.getFullYear() &&
    start.getMonth() === tomorrow.getMonth() &&
    start.getDate() === tomorrow.getDate()

  const dateLabel = isToday
    ? 'Today'
    : isTomorrow
      ? 'Tomorrow'
      : start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

  const timeFmt = (d: Date) =>
    d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  return {
    dateLabel,
    timeLabel: `${timeFmt(start)} – ${timeFmt(end)}`,
  }
}

export function UpcomingMeetingsPanel({
  onSchedule,
}: {
  onSchedule: () => void
}) {
  const [tab, setTab] = React.useState<PanelTab>('upcoming')
  const {
    data: upcoming = [],
    isLoading: upcomingLoading,
    error: upcomingError,
    refetch: refetchUpcoming,
  } = useUpcomingMeetings()
  const {
    data: invites = [],
    isLoading: invitesLoading,
    error: invitesError,
    refetch: refetchInvites,
  } = usePendingInvites()
  const updateStatus = useUpdateParticipantStatus()
  const [busyInviteId, setBusyInviteId] = React.useState<string | null>(null)

  const handleRespond = async (
    meetingId: string,
    status: 'accepted' | 'declined'
  ) => {
    setBusyInviteId(meetingId)
    try {
      await updateStatus.mutateAsync({ id: meetingId, data: { status } })
      toast.success(
        status === 'accepted' ? 'Invitation accepted' : 'Invitation declined'
      )
    } catch (err) {
      toast.error(
        extractApiError(err, 'Could not update invitation response').message
      )
    } finally {
      setBusyInviteId(null)
    }
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-col gap-3 space-y-0 border-b border-subtle pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Calendar className="size-4 text-primary" aria-hidden="true" />
            Upcoming meetings
          </CardTitle>
        </div>

        <div className="flex items-center gap-2">
          <div
            role="tablist"
            aria-label="Meetings filter"
            className="inline-flex items-center rounded-lg border border-subtle bg-surface-muted p-0.5"
          >
            {(['upcoming', 'invites'] as const).map((item) => {
              const active = tab === item
              const count = item === 'upcoming' ? upcoming.length : invites.length
              return (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item)}
                  className={cn(
                    'relative inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                    active
                      ? 'text-ink-primary'
                      : 'text-ink-secondary hover:text-ink-primary'
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="dashboard-meetings-tab"
                      transition={TRANSITION_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-md bg-surface shadow-xs"
                    />
                  ) : null}
                  <span className="relative z-10 capitalize">{item}</span>
                  {count > 0 ? (
                    <span
                      className={cn(
                        'relative z-10 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums',
                        item === 'invites'
                          ? 'bg-warning-soft text-warning-foreground'
                          : 'bg-surface-muted text-ink-secondary'
                      )}
                    >
                      {count}
                    </span>
                  ) : null}
                </button>
              )
            })}
          </div>

          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <Link href="/meetings">
              View all
              <ChevronRight className="size-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {tab === 'upcoming' ? (
          upcomingLoading ? (
            <div className="flex flex-col gap-3 p-5">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16 w-full rounded-xl" />
              ))}
            </div>
          ) : upcomingError ? (
            <div className="p-5">
              <ErrorState
                title="Could not load upcoming meetings"
                onRetry={() => refetchUpcoming()}
              />
            </div>
          ) : upcoming.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Calendar className="size-5" aria-hidden="true" />}
                title="Your schedule is clear"
                description="Schedule a meeting or start an instant room to collaborate with your team."
                action={
                  <Button type="button" size="sm" onClick={onSchedule}>
                    Schedule meeting
                  </Button>
                }
              />
            </div>
          ) : (
            <ul className="divide-y divide-subtle">
              {upcoming.slice(0, 6).map((meeting) => {
                const { dateLabel, timeLabel } = formatMeetingTime(
                  meeting.startTime,
                  meeting.endTime
                )
                const isLive = meeting.status === 'in_progress'
                const participants = meeting.participants ?? []

                return (
                  <li
                    key={meeting.id}
                    className="group flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-surface-muted/50 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
                      {/* Timeline indicator */}
                      <div className="flex w-20 shrink-0 flex-col">
                        <span className="text-xs font-semibold text-ink-primary">
                          {dateLabel}
                        </span>
                        <span className="mt-0.5 text-[11px] tabular-nums text-ink-muted">
                          {new Date(meeting.startTime).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      <span
                        aria-hidden="true"
                        className={cn(
                          'mt-1.5 size-2.5 shrink-0 rounded-full ring-4 sm:mt-0',
                          isLive
                            ? 'bg-danger ring-danger/20 animate-pulse-soft'
                            : 'bg-primary ring-primary/15'
                        )}
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/meetings/details/${meeting.id}`}
                            className="truncate text-sm font-semibold text-ink-primary transition-colors hover:text-primary"
                          >
                            {meeting.title}
                          </Link>
                          <MeetingStatusBadge status={meeting.status} />
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-secondary">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="size-3 text-ink-muted" aria-hidden="true" />
                            {timeLabel}
                          </span>
                          {participants.length > 0 ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="flex -space-x-1.5">
                                {participants.slice(0, 3).map((p) => (
                                  <Avatar
                                    key={p.id}
                                    src={p.user.profileImage}
                                    name={`${p.user.firstName} ${p.user.lastName}`}
                                    size="xs"
                                    className="ring-2 ring-surface"
                                  />
                                ))}
                              </span>
                              <span className="text-[11px] text-ink-muted">
                                {participants.length} invited
                              </span>
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <Button asChild size="sm" variant={isLive ? 'primary' : 'secondary'}>
                        <Link href={`/meetings/${meeting.id}`}>
                          <Video className="size-3.5" aria-hidden="true" />
                          Join
                        </Link>
                      </Button>
                      <Button
                        asChild
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`View details for ${meeting.title}`}
                      >
                        <Link href={`/meetings/details/${meeting.id}`}>
                          <ChevronRight className="size-4" aria-hidden="true" />
                        </Link>
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )
        ) : invitesLoading ? (
          <div className="flex flex-col gap-3 p-5">
            {[1, 2].map((i) => (
              <Skeleton key={i} className="h-16 w-full rounded-xl" />
            ))}
          </div>
        ) : invitesError ? (
          <div className="p-5">
            <ErrorState
              title="Could not load pending invitations"
              onRetry={() => refetchInvites()}
            />
          </div>
        ) : invites.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Calendar className="size-5" aria-hidden="true" />}
              title="No pending invitations"
              description="Meeting invitations awaiting your response will appear here."
            />
          </div>
        ) : (
          <ul className="divide-y divide-subtle">
            {invites.map((invite) => {
              const m = invite.meeting
              const { dateLabel, timeLabel } = formatMeetingTime(
                m.startTime,
                m.endTime
              )
              const isBusy = busyInviteId === m.id

              return (
                <li
                  key={invite.id}
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-ink-primary">
                        {m.title}
                      </span>
                      <Badge variant="warning" dot>
                        Pending
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-ink-secondary">
                      {dateLabel} · {timeLabel}
                      {m.host
                        ? ` · Hosted by ${m.host.firstName} ${m.host.lastName}`
                        : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <Button
                      type="button"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleRespond(m.id, 'accepted')}
                    >
                      <Check className="size-3.5" aria-hidden="true" />
                      Accept
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={isBusy}
                      className="text-danger-foreground hover:bg-danger-soft hover:text-danger-foreground"
                      onClick={() => handleRespond(m.id, 'declined')}
                    >
                      <X className="size-3.5" aria-hidden="true" />
                      Decline
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
