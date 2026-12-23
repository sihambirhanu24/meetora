'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { formatDistanceToNow } from 'date-fns'
import {
  Bell,
  Check,
  CheckCheck,
  Settings,
  Trash2,
} from 'lucide-react'
import Link from 'next/link'
import { AuthGuard } from '@/features/auth/components/auth-guard'
import { MeetoraShell } from '@/components/layout/meetora-shell'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ConfirmDialog } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Skeleton, SkeletonCard } from '@/components/ui/skeleton'
import { toast } from '@/components/ui/toaster'
import { isSafeInternalPath } from '@/lib/security/url'
import { cn } from '@/lib/utils/cn'
import { useNotifications } from '@/features/notifications/hooks/use-notifications'
import type { Notification } from '@/features/notifications/types'
import { getNotificationVisualMeta } from '@/features/notifications/components/notification-meta'

type FilterTab = 'all' | 'unread' | 'meetings' | 'workspaces' | 'security'

function groupByDate(items: Notification[]): Array<{
  label: string
  items: Notification[]
}> {
  const now = new Date()
  const today: Notification[] = []
  const yesterday: Notification[] = []
  const earlier: Notification[] = []

  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()

  const yest = new Date(now)
  yest.setDate(now.getDate() - 1)

  for (const item of items) {
    const d = new Date(item.createdAt)
    if (isSameDay(d, now)) today.push(item)
    else if (isSameDay(d, yest)) yesterday.push(item)
    else earlier.push(item)
  }

  return [
    { label: 'Today', items: today },
    { label: 'Yesterday', items: yesterday },
    { label: 'Earlier', items: earlier },
  ].filter((g) => g.items.length > 0)
}

function NotificationsContent() {
  const router = useRouter()
  const [filter, setFilter] = React.useState<FilterTab>('all')
  const [confirmClearOpen, setConfirmClearOpen] = React.useState(false)

  const {
    notifications,
    unreadCount,
    isLoading,
    error,
    refetch,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    deleteAllRead,
    isMarkingAll,
    isDeletingRead,
  } = useNotifications(false, { enableSocket: false })

  const filtered = React.useMemo(() => {
    return notifications.filter((n) => {
      if (filter === 'unread') return !n.isRead
      if (filter === 'all') return true
      return getNotificationVisualMeta(n.type).category === filter
    })
  }, [notifications, filter])

  const groups = React.useMemo(() => groupByDate(filtered), [filtered])
  const readCount = notifications.filter((n) => n.isRead).length

  const handleOpen = async (n: Notification) => {
    try {
      if (!n.isRead) {
        await markAsRead([n.id])
      }
      if (n.actionUrl && isSafeInternalPath(n.actionUrl)) {
        router.push(n.actionUrl)
      }
    } catch {
      toast.error('Could not update notification')
    }
  }

  const handleMarkOneRead = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    try {
      await markAsRead([id])
    } catch {
      toast.error('Could not mark notification as read')
    }
  }

  const handleDeleteOne = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    try {
      await deleteNotification(id)
      toast.success('Notification deleted')
    } catch {
      toast.error('Could not delete notification')
    }
  }

  const handleClearRead = async () => {
    try {
      await deleteAllRead()
      setConfirmClearOpen(false)
      toast.success('Cleared read notifications')
    } catch {
      toast.error('Could not clear read notifications')
    }
  }

  return (
    <MeetoraShell>
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        <PageHeader
          title="Notifications"
          description="Meeting invitations, reminders, workspace updates, and security alerts."
          badge={
            unreadCount > 0 ? (
              <Badge variant="primary">{unreadCount} unread</Badge>
            ) : null
          }
          actions={
            <>
              {unreadCount > 0 ? (
                <Button
                  variant="secondary"
                  size="sm"
                  isLoading={isMarkingAll}
                  onClick={async () => {
                    try {
                      await markAllAsRead()
                      toast.success('All notifications marked as read')
                    } catch {
                      toast.error('Could not mark all read')
                    }
                  }}
                >
                  <CheckCheck aria-hidden="true" />
                  Mark all read
                </Button>
              ) : null}
              {readCount > 0 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmClearOpen(true)}
                >
                  <Trash2 aria-hidden="true" />
                  Clear read
                </Button>
              ) : null}
              <Button variant="ghost" size="sm" asChild>
                <Link href="/settings?tab=notifications">
                  <Settings aria-hidden="true" />
                  Preferences
                </Link>
              </Button>
            </>
          }
        />

        {/* Category Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filter notifications"
          className="flex flex-wrap items-center gap-1.5 rounded-xl border border-subtle bg-surface p-1.5 shadow-xs"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'unread', label: 'Unread' },
              { id: 'meetings', label: 'Meetings' },
              { id: 'workspaces', label: 'Workspaces' },
              { id: 'security', label: 'Security' },
            ] as const
          ).map(({ id, label }) => {
            const active = filter === id
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setFilter(id)}
                className={cn(
                  'rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                  active
                    ? 'bg-accent-soft text-accent-soft-foreground'
                    : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary'
                )}
              >
                {label}
              </button>
            )
          })}
        </div>

        {/* Feed */}
        {isLoading ? (
          <div className="flex flex-col gap-3">
            <SkeletonCard />
            <SkeletonCard />
            <Skeleton className="h-20 w-full rounded-xl" />
          </div>
        ) : error ? (
          <ErrorState
            title="Could not load notifications"
            description="Please try again to refresh your notifications inbox."
            onRetry={() => refetch()}
          />
        ) : groups.length === 0 ? (
          <EmptyState
            icon={<Bell />}
            title={
              filter === 'unread'
                ? 'No unread notifications'
                : 'No notifications here'
            }
            description={
              filter === 'all'
                ? 'When you receive meeting invitations, upcoming reminders, workspace activity, or security alerts, they will appear here.'
                : 'Try switching to another filter to view older notifications.'
            }
            action={
              filter !== 'all' ? (
                <Button variant="secondary" onClick={() => setFilter('all')}>
                  Show all notifications
                </Button>
              ) : (
                <Button variant="primary" asChild>
                  <Link href="/dashboard">Go to Dashboard</Link>
                </Button>
              )
            }
          />
        ) : (
          <div className="flex flex-col gap-6">
            {groups.map((group) => (
              <section key={group.label} aria-label={group.label}>
                <h2 className="mb-2.5 px-1 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  {group.label}
                </h2>
                <ul className="divide-y divide-subtle overflow-hidden rounded-2xl border border-subtle bg-surface shadow-xs">
                  {group.items.map((n) => {
                    const { icon: Icon, toneClass } = getNotificationVisualMeta(n.type)
                    return (
                      <li key={n.id}>
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => handleOpen(n)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              handleOpen(n)
                            }
                          }}
                          className={cn(
                            'group flex flex-wrap items-start gap-3.5 px-4 py-4 sm:px-5 transition-colors cursor-pointer',
                            'hover:bg-surface-muted/70 focus-visible:outline-none focus-visible:bg-surface-muted',
                            !n.isRead && 'bg-accent-soft/40'
                          )}
                        >
                          <span
                            className={cn(
                              'mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-xl border',
                              toneClass
                            )}
                          >
                            <Icon className="size-5" aria-hidden="true" />
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={cn(
                                  'text-sm text-ink-primary',
                                  !n.isRead ? 'font-semibold' : 'font-medium'
                                )}
                              >
                                {n.title}
                              </span>
                              {!n.isRead ? (
                                <span
                                  aria-label="Unread"
                                  className="size-2 rounded-full bg-primary"
                                />
                              ) : null}
                            </div>
                            <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
                              {n.message}
                            </p>
                            <p className="mt-1.5 text-xs text-ink-muted">
                              {formatDistanceToNow(new Date(n.createdAt), {
                                addSuffix: true,
                              })}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            {!n.isRead ? (
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Mark "${n.title}" as read`}
                                onClick={(e) => handleMarkOneRead(e, n.id)}
                              >
                                <Check aria-hidden="true" />
                              </Button>
                            ) : null}
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Delete "${n.title}"`}
                              onClick={(e) => handleDeleteOne(e, n.id)}
                              className="text-ink-muted hover:bg-danger-soft hover:text-danger"
                            >
                              <Trash2 aria-hidden="true" />
                            </Button>
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        onOpenChange={setConfirmClearOpen}
        title="Clear all read notifications?"
        description="Read notifications will be permanently deleted. Unread notifications will remain in your inbox."
        confirmLabel="Clear read"
        cancelLabel="Cancel"
        variant="destructive"
        isLoading={isDeletingRead}
        onConfirm={handleClearRead}
      />
    </MeetoraShell>
  )
}

export default function NotificationsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      }
    >
      <AuthGuard>
        <NotificationsContent />
      </AuthGuard>
    </React.Suspense>
  )
}
