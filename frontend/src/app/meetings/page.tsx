'use client'

import * as React from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import {
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Link2,
  Plus,
  Search,
  Users,
  Video,
  X,
} from 'lucide-react'
import { MeetoraShell } from '@/components/layout/meetora-shell'
import { PageHeader } from '@/components/layout/page-header'
import {
  InstantMeetingModal,
  JoinMeetingModal,
  ScheduleMeetingModal,
} from '@/components/dashboard/v2/meeting-dialogs'
import { Avatar } from '@/components/ui/avatar'
import { Badge, MeetingStatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { SkeletonCard, SkeletonPageHeader } from '@/components/ui/skeleton'
import { toast } from '@/components/ui/toaster'
import { AuthGuard } from '@/features/auth/components/auth-guard'
import { useAuth } from '@/features/auth/hooks/use-auth'
import {
  usePendingInvites,
  usePreviousMeetings,
  useUpcomingMeetings,
  useUpdateParticipantStatus,
} from '@/features/meetings/hooks/use-meetings'
import type { Meeting } from '@/features/meetings/types'
import { extractApiError } from '@/lib/api/error'
import { TRANSITION_SPRING } from '@/lib/motion'
import { cn } from '@/lib/utils/cn'

type TabId = 'upcoming' | 'previous' | 'invites'
type TypeFilter = 'all' | 'scheduled' | 'instant' | 'recurring'

function MeetingsContent() {
  const { user } = useAuth()
  const [activeTab, setActiveTab] = React.useState<TabId>('upcoming')
  const [typeFilter, setTypeFilter] = React.useState<TypeFilter>('all')
  const [query, setQuery] = React.useState('')
  const [instantOpen, setInstantOpen] = React.useState(false)
  const [scheduleOpen, setScheduleOpen] = React.useState(false)
  const [joinOpen, setJoinOpen] = React.useState(false)
  const [busyInviteId, setBusyInviteId] = React.useState<string | null>(null)

  const {
    data: upcoming = [],
    isLoading: loadingUpcoming,
    error: errorUpcoming,
    refetch: refetchUpcoming,
  } = useUpcomingMeetings()
  const {
    data: previous = [],
    isLoading: loadingPrevious,
    error: errorPrevious,
    refetch: refetchPrevious,
  } = usePreviousMeetings()
  const {
    data: pendingInvites = [],
    isLoading: loadingInvites,
    error: errorInvites,
    refetch: refetchInvites,
  } = usePendingInvites()
  const updateStatus = useUpdateParticipantStatus()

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

  const filterList = React.useCallback(
    (list: Meeting[]) => {
      const q = query.trim().toLowerCase()
      return list.filter((m) => {
        if (typeFilter !== 'all' && m.meetingType !== typeFilter) return false
        if (!q) return true
        return (
          m.title.toLowerCase().includes(q) ||
          (m.description || '').toLowerCase().includes(q) ||
          `${m.host?.firstName || ''} ${m.host?.lastName || ''}`
            .toLowerCase()
            .includes(q)
        )
      })
    },
    [query, typeFilter]
  )

  const activeList = React.useMemo(() => {
    if (activeTab === 'upcoming') return filterList(upcoming)
    if (activeTab === 'previous') return filterList(previous)
    return filterList(pendingInvites.map((inv) => inv.meeting))
  }, [activeTab, upcoming, previous, pendingInvites, filterList])

  const isLoading =
    activeTab === 'upcoming'
      ? loadingUpcoming
      : activeTab === 'previous'
        ? loadingPrevious
        : loadingInvites
  const error =
    activeTab === 'upcoming'
      ? errorUpcoming
      : activeTab === 'previous'
        ? errorPrevious
        : errorInvites
  const refetch =
    activeTab === 'upcoming'
      ? refetchUpcoming
      : activeTab === 'previous'
        ? refetchPrevious
        : refetchInvites

  const tabs: Array<{ id: TabId; label: string; count: number }> = [
    { id: 'upcoming', label: 'Upcoming', count: upcoming.length },
    { id: 'invites', label: 'Invites', count: pendingInvites.length },
    { id: 'previous', label: 'Previous', count: previous.length },
  ]

  return (
    <MeetoraShell>
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Meetings"
          description="Schedule sessions, respond to invitations, and launch LiveKit rooms."
          actions={
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setJoinOpen(true)}
              >
                <Link2 className="size-4" aria-hidden="true" />
                Join
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setInstantOpen(true)}
              >
                <Video className="size-4" aria-hidden="true" />
                Instant
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => setScheduleOpen(true)}
              >
                <Plus className="size-4" aria-hidden="true" />
                Schedule meeting
              </Button>
            </>
          }
        />

        {/* Compact Summary Row */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Card>
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-ink-muted">Upcoming</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-ink-primary">
                  {upcoming.length}
                </p>
              </div>
              <span className="flex size-10 items-center justify-center rounded-xl bg-accent-soft text-primary">
                <Calendar className="size-5" aria-hidden="true" />
              </span>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-ink-muted">
                  Pending invites
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-ink-primary">
                  {pendingInvites.length}
                </p>
              </div>
              <span className="flex size-10 items-center justify-center rounded-xl bg-warning-soft text-warning">
                <Users className="size-5" aria-hidden="true" />
              </span>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-medium text-ink-muted">Past</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-ink-primary">
                  {previous.length}
                </p>
              </div>
              <span className="flex size-10 items-center justify-center rounded-xl bg-surface-muted text-ink-secondary">
                <Clock className="size-5" aria-hidden="true" />
              </span>
            </CardContent>
          </Card>
        </div>

        {/* Tabs & Filter Bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="tablist"
            aria-label="Meeting lists"
            className="inline-flex w-fit items-center rounded-xl border border-subtle bg-surface-muted p-1"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'relative inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                    active
                      ? 'text-ink-primary'
                      : 'text-ink-secondary hover:text-ink-primary'
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="meetings-page-tab"
                      transition={TRANSITION_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-lg bg-surface shadow-xs"
                    />
                  ) : null}
                  <span className="relative z-10">{tab.label}</span>
                  {tab.count > 0 ? (
                    <span
                      className={cn(
                        'relative z-10 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums',
                        tab.id === 'invites'
                          ? 'bg-warning-soft text-warning-foreground'
                          : 'bg-surface-muted text-ink-secondary'
                      )}
                    >
                      {tab.count}
                    </span>
                  ) : null}
                </button>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-60 sm:flex-initial">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search meetings..."
                aria-label="Search meetings"
                className="h-9 w-full rounded-lg border border-subtle bg-surface pl-9 pr-3 text-xs text-ink-primary placeholder:text-ink-muted transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/25"
              />
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-subtle bg-surface p-0.5">
              {(['all', 'scheduled', 'instant'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                    typeFilter === t
                      ? 'bg-accent-soft text-accent-soft-foreground'
                      : 'text-ink-secondary hover:text-ink-primary'
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* List */}
        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : error ? (
          <ErrorState
            title="Could not load meetings"
            onRetry={() => refetch()}
          />
        ) : activeList.length === 0 ? (
          <EmptyState
            icon={<Calendar className="size-5" aria-hidden="true" />}
            title={
              query || typeFilter !== 'all'
                ? 'No matching meetings'
                : activeTab === 'upcoming'
                  ? 'No upcoming meetings'
                  : activeTab === 'invites'
                    ? 'No pending invitations'
                    : 'No previous meetings'
            }
            description={
              query || typeFilter !== 'all'
                ? 'Try clearing your search or filter to see more meetings.'
                : 'Schedule a meeting or start an instant LiveKit room whenever you are ready.'
            }
            action={
              activeTab === 'upcoming' && !query && typeFilter === 'all' ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setScheduleOpen(true)}
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Schedule meeting
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {activeList.map((meeting) => {
              const start = new Date(meeting.startTime)
              const end = new Date(meeting.endTime)
              const isHost = user?.id === meeting.hostId
              const isJoinable =
                meeting.status !== 'cancelled' &&
                meeting.status !== 'completed'
              const isInvite = activeTab === 'invites'
              const isBusy = busyInviteId === meeting.id

              return (
                <Card
                  key={meeting.id}
                  className="group flex flex-col transition-all hover:border-strong hover:shadow-md"
                >
                  <CardContent className="flex flex-1 flex-col gap-3.5 p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={`/meetings/details/${meeting.id}`}
                          className="block truncate text-base font-semibold text-ink-primary transition-colors group-hover:text-primary"
                        >
                          {meeting.title}
                        </Link>
                        {meeting.description ? (
                          <p className="mt-1 line-clamp-2 text-xs text-ink-secondary">
                            {meeting.description}
                          </p>
                        ) : null}
                      </div>
                      <MeetingStatusBadge status={meeting.status} />
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-secondary">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="size-3.5 text-ink-muted" aria-hidden="true" />
                        {start.toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <Clock className="size-3.5 text-ink-muted" aria-hidden="true" />
                        {start.toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        –{' '}
                        {end.toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="size-3.5 text-ink-muted" aria-hidden="true" />
                        {(meeting.participants?.length ?? 0) + 1} people
                      </span>
                    </div>

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-subtle pt-3.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <Avatar
                          src={meeting.host?.profileImage}
                          name={`${meeting.host?.firstName || ''} ${meeting.host?.lastName || ''}`}
                          size="xs"
                        />
                        <span className="truncate text-xs text-ink-secondary">
                          {meeting.host?.firstName} {meeting.host?.lastName}
                        </span>
                        {isHost ? <Badge variant="primary">Host</Badge> : null}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {isInvite ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => handleRespond(meeting.id, 'accepted')}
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
                              onClick={() => handleRespond(meeting.id, 'declined')}
                            >
                              <X className="size-3.5" aria-hidden="true" />
                              Decline
                            </Button>
                          </>
                        ) : (
                          <>
                            {isJoinable ? (
                              <Button asChild size="sm">
                                <Link href={`/meetings/${meeting.id}`}>
                                  <Video className="size-3.5" aria-hidden="true" />
                                  Join
                                </Link>
                              </Button>
                            ) : null}
                            <Button asChild size="sm" variant="secondary">
                              <Link href={`/meetings/details/${meeting.id}`}>
                                Details
                                <ChevronRight className="size-3.5" aria-hidden="true" />
                              </Link>
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </div>

      <InstantMeetingModal open={instantOpen} onOpenChange={setInstantOpen} />
      <ScheduleMeetingModal
        open={scheduleOpen}
        onOpenChange={setScheduleOpen}
      />
      <JoinMeetingModal open={joinOpen} onOpenChange={setJoinOpen} />
    </MeetoraShell>
  )
}

export default function MeetingsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
          <SkeletonPageHeader />
          <SkeletonCard />
        </div>
      }
    >
      <AuthGuard>
        <MeetingsContent />
      </AuthGuard>
    </React.Suspense>
  )
}
