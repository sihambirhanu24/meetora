'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  Calendar,
  Layers,
  Loader2,
  MessageSquare,
  Search,
  Settings,
  User as UserIcon,
  Video,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from '@/components/ui/dialog'
import { useSearch } from '@/features/search/hooks/use-search'
import { isSafeInternalPath } from '@/lib/security/url'
import type { SearchResult } from '@/features/search/types'

export interface GlobalSearchDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onStartInstantMeeting: () => void
  onScheduleMeeting: () => void
}

function ResultIcon({ type }: { type: SearchResult['type'] }) {
  if (type === 'meeting') {
    return <Video className="size-4 text-primary" aria-hidden="true" />
  }
  if (type === 'workspace') {
    return <Layers className="size-4 text-accent" aria-hidden="true" />
  }
  return <UserIcon className="size-4 text-info" aria-hidden="true" />
}

export function GlobalSearchDialog({
  open,
  onOpenChange,
  onStartInstantMeeting,
  onScheduleMeeting,
}: GlobalSearchDialogProps) {
  const router = useRouter()
  const [query, setQuery] = React.useState('')
  const [debouncedQuery, setDebouncedQuery] = React.useState('')

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim())
    }, 200)
    return () => window.clearTimeout(timer)
  }, [query])

  React.useEffect(() => {
    if (!open) {
      setQuery('')
      setDebouncedQuery('')
    }
  }, [open])

  const { data: results = [], isFetching } = useSearch(debouncedQuery)

  const handleNavigate = (url: string) => {
    onOpenChange(false)
    if (isSafeInternalPath(url)) {
      router.push(url)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="md"
        hideCloseButton
        aria-describedby={undefined}
        className="p-0"
      >
        <DialogTitle className="sr-only">Global search</DialogTitle>
        <div className="flex items-center gap-3 border-b border-subtle px-4 py-3.5">
          {isFetching ? (
            <Loader2
              className="size-4 shrink-0 animate-spin text-primary"
              aria-hidden="true"
            />
          ) : (
            <Search
              className="size-4 shrink-0 text-ink-muted"
              aria-hidden="true"
            />
          )}
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search meetings, workspaces, or teammates..."
            aria-label="Search Meetora"
            className="flex-1 bg-transparent text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none"
          />
          <kbd className="rounded border border-subtle bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-muted">
            ESC
          </kbd>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2 scrollbar-thin">
          {debouncedQuery.length < 2 ? (
            <div className="flex flex-col gap-1 p-1">
              <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Quick actions
              </div>
              <button
                type="button"
                onClick={() => {
                  onOpenChange(false)
                  onStartInstantMeeting()
                }}
                className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left text-sm text-ink-primary transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                <span className="flex size-8 items-center justify-center rounded-lg bg-accent-soft text-primary">
                  <Video className="size-4" aria-hidden="true" />
                </span>
                <span className="flex-1 font-medium">Start instant meeting</span>
                <ArrowRight className="size-3.5 text-ink-muted" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenChange(false)
                  onScheduleMeeting()
                }}
                className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left text-sm text-ink-primary transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                <span className="flex size-8 items-center justify-center rounded-lg bg-surface-muted text-ink-secondary">
                  <Calendar className="size-4" aria-hidden="true" />
                </span>
                <span className="flex-1 font-medium">Schedule a meeting</span>
                <ArrowRight className="size-3.5 text-ink-muted" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('/messages')}
                className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left text-sm text-ink-primary transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                <span className="flex size-8 items-center justify-center rounded-lg bg-surface-muted text-ink-secondary">
                  <MessageSquare className="size-4" aria-hidden="true" />
                </span>
                <span className="flex-1 font-medium">Open messages</span>
                <ArrowRight className="size-3.5 text-ink-muted" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('/settings')}
                className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left text-sm text-ink-primary transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                <span className="flex size-8 items-center justify-center rounded-lg bg-surface-muted text-ink-secondary">
                  <Settings className="size-4" aria-hidden="true" />
                </span>
                <span className="flex-1 font-medium">Open settings</span>
                <ArrowRight className="size-3.5 text-ink-muted" aria-hidden="true" />
              </button>
            </div>
          ) : results.length === 0 && !isFetching ? (
            <div className="px-4 py-10 text-center text-sm text-ink-secondary">
              No results found for &ldquo;{debouncedQuery}&rdquo;.
            </div>
          ) : (
            <div className="flex flex-col gap-1 p-1">
              <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Results
              </div>
              {results.map((item) => (
                <button
                  key={`${item.type}-${item.id}`}
                  type="button"
                  onClick={() => handleNavigate(item.url)}
                  className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-subtle bg-surface">
                    <ResultIcon type={item.type} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink-primary">
                      {item.title}
                    </span>
                    {item.subtitle ? (
                      <span className="block truncate text-xs text-ink-muted">
                        {item.subtitle}
                      </span>
                    ) : null}
                  </span>
                  <span className="rounded-md bg-surface-muted px-2 py-0.5 text-[10px] font-medium capitalize text-ink-muted">
                    {item.type}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
