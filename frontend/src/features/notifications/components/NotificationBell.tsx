'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { formatDistanceToNow } from 'date-fns'
import { Bell, CheckCheck, Trash2 } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from '@/components/ui/toaster'
import { isSafeInternalPath } from '@/lib/security/url'
import { cn } from '@/lib/utils/cn'
import { useNotifications } from '../hooks/use-notifications'
import { getNotificationVisualMeta } from './notification-meta'

export default function NotificationBell() {
  const router = useRouter()
  const {
    notifications,
    unreadCount,
    isLoading,
    markAsRead,
    markAllAsRead,
    deleteNotification,
  } = useNotifications(false, { enableSocket: false })

  const recent = notifications.slice(0, 8)

  const handleOpen = async (id: string, isRead: boolean, actionUrl?: string | null) => {
    try {
      if (!isRead) {
        await markAsRead([id])
      }
      if (actionUrl && isSafeInternalPath(actionUrl)) {
        router.push(actionUrl)
      }
    } catch {
      toast.error('Could not update notification')
    }
  }

  const handleMarkAll = async () => {
    try {
      await markAllAsRead()
      toast.success('All notifications marked as read')
    } catch {
      toast.error('Failed to mark notifications as read')
    }
  }

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    try {
      await deleteNotification(id)
    } catch {
      toast.error('Could not delete notification')
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={
            unreadCount > 0
              ? `Notifications (${unreadCount} unread)`
              : 'Notifications'
          }
          className="relative text-ink-secondary hover:text-ink-primary"
        >
          <Bell className="size-[18px]" aria-hidden="true" />
          {unreadCount > 0 ? (
            <span
              aria-hidden="true"
              className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white ring-2 ring-surface tabular-nums"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-[340px] max-w-[calc(100vw-1.5rem)] p-0 overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-subtle px-4 py-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-ink-primary">
              Notifications
            </h3>
            {unreadCount > 0 ? (
              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-soft-foreground tabular-nums">
                {unreadCount} new
              </span>
            ) : null}
          </div>
          {unreadCount > 0 ? (
            <button
              type="button"
              onClick={handleMarkAll}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded"
            >
              <CheckCheck className="size-3.5" aria-hidden="true" />
              Mark all read
            </button>
          ) : null}
        </div>

        <div className="max-h-[380px] overflow-y-auto scrollbar-thin">
          {isLoading ? (
            <div className="flex flex-col gap-3 p-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-start gap-3">
                  <Skeleton className="size-8 shrink-0 rounded-lg" />
                  <div className="flex flex-1 flex-col gap-1.5">
                    <Skeleton className="h-3.5 w-2/3" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : recent.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
              <span className="inline-flex size-11 items-center justify-center rounded-xl border border-subtle bg-surface-muted text-ink-muted">
                <Bell className="size-5" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-medium text-ink-primary">
                You&apos;re all caught up
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Invitations, reminders, and security alerts appear here.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-subtle">
              {recent.map((n) => {
                const { icon: Icon, toneClass } = getNotificationVisualMeta(n.type)
                return (
                  <li key={n.id}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpen(n.id, n.isRead, n.actionUrl)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          handleOpen(n.id, n.isRead, n.actionUrl)
                        }
                      }}
                      className={cn(
                        'group flex items-start gap-3 px-4 py-3 text-left transition-colors cursor-pointer',
                        'hover:bg-surface-muted focus-visible:outline-none focus-visible:bg-surface-muted',
                        !n.isRead && 'bg-accent-soft/45'
                      )}
                    >
                      <span
                        className={cn(
                          'mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg border',
                          toneClass
                        )}
                      >
                        <Icon className="size-4" aria-hidden="true" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={cn(
                              'truncate text-xs text-ink-primary',
                              !n.isRead ? 'font-semibold' : 'font-medium'
                            )}
                          >
                            {n.title}
                          </p>
                          {!n.isRead ? (
                            <span
                              aria-label="Unread"
                              className="mt-1 size-2 shrink-0 rounded-full bg-primary"
                            />
                          ) : null}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                          {n.message}
                        </p>
                        <p className="mt-1 text-[11px] text-ink-muted">
                          {formatDistanceToNow(new Date(n.createdAt), {
                            addSuffix: true,
                          })}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => handleDelete(e, n.id)}
                        aria-label={`Delete notification: ${n.title}`}
                        className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-md text-ink-muted opacity-0 transition-all hover:bg-danger-soft hover:text-danger group-hover:opacity-100 focus-visible:opacity-100"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="border-t border-subtle bg-surface-muted/50 px-4 py-2.5 text-center">
          <Link
            href="/notifications"
            className="text-xs font-semibold text-primary hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            View all notifications
          </Link>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
