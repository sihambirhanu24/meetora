'use client'

import * as React from 'react'
import { ConnectionState } from 'livekit-client'
import {
  Check,
  Clock,
  Copy,
  Maximize,
  Minimize,
  Users,
  Wifi,
  WifiOff,
  Loader2,
} from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { SimpleTooltip } from '@/components/ui/tooltip'
import type { SocketConnectionState } from '@/hooks/use-meeting-socket'

export interface MeetingHeaderProps {
  title: string
  participantCount: number
  startedAt: number
  lkConnectionState: ConnectionState
  socketConnectionState: SocketConnectionState
  isFullscreen: boolean
  onToggleFullscreen: () => void
  onCopyInvite: () => void
  copiedInvite: boolean
}

function formatDuration(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600)
  const mins = Math.floor((totalSeconds % 3600) / 60)
  const secs = totalSeconds % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`
}

export function MeetingHeader({
  title,
  participantCount,
  startedAt,
  lkConnectionState,
  socketConnectionState,
  isFullscreen,
  onToggleFullscreen,
  onCopyInvite,
  copiedInvite,
}: MeetingHeaderProps) {
  const [durationSeconds, setDurationSeconds] = React.useState(0)

  React.useEffect(() => {
    const updateDuration = () => {
      setDurationSeconds(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)))
    }
    updateDuration()
    const timer = window.setInterval(updateDuration, 1000)
    return () => window.clearInterval(timer)
  }, [startedAt])

  const isReconnecting =
    lkConnectionState === ConnectionState.Reconnecting ||
    lkConnectionState === ConnectionState.SignalReconnecting ||
    socketConnectionState === 'reconnecting'

  const isConnected =
    lkConnectionState === ConnectionState.Connected &&
    socketConnectionState === 'connected'

  const isDisconnected = lkConnectionState === ConnectionState.Disconnected

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-subtle bg-surface/90 px-3 sm:px-5 backdrop-blur-md">
      {/* Left: live indicator + title + duration */}
      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-danger/30 bg-danger-soft px-2.5 py-0.5 text-[11px] font-semibold text-danger-foreground">
          <span className="size-1.5 rounded-full bg-danger animate-pulse-soft" />
          Live
        </span>
        <h1 className="truncate text-sm font-semibold text-ink-primary sm:text-base">
          {title}
        </h1>
        <span
          aria-label={`Meeting duration ${formatDuration(durationSeconds)}`}
          className="hidden sm:inline-flex shrink-0 items-center gap-1 rounded-md border border-subtle bg-surface-muted px-2 py-0.5 font-mono text-xs text-ink-secondary tabular-nums"
        >
          <Clock className="size-3 text-ink-muted" aria-hidden="true" />
          {formatDuration(durationSeconds)}
        </span>
      </div>

      {/* Right: network status, participants count, copy invite, fullscreen */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <span
          role="status"
          className={cn(
            'hidden md:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
            isReconnecting
              ? 'border-warning/30 bg-warning-soft text-warning-foreground'
              : isDisconnected
                ? 'border-danger/30 bg-danger-soft text-danger-foreground'
                : isConnected
                  ? 'border-success/25 bg-success-soft text-success-foreground'
                  : 'border-subtle bg-surface-muted text-ink-secondary'
          )}
        >
          {isReconnecting ? (
            <>
              <Loader2 className="size-3 animate-spin" aria-hidden="true" />
              Reconnecting
            </>
          ) : isDisconnected ? (
            <>
              <WifiOff className="size-3" aria-hidden="true" />
              Disconnected
            </>
          ) : isConnected ? (
            <>
              <Wifi className="size-3" aria-hidden="true" />
              Connected
            </>
          ) : (
            <>
              <Loader2 className="size-3 animate-spin" aria-hidden="true" />
              Connecting
            </>
          )}
        </span>

        <span className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-surface-muted px-2.5 py-1 text-xs font-medium text-ink-secondary tabular-nums">
          <Users className="size-3.5 text-ink-muted" aria-hidden="true" />
          <span>{participantCount}</span>
        </span>

        <SimpleTooltip label={copiedInvite ? 'Copied!' : 'Copy meeting link'} side="bottom">
          <button
            type="button"
            onClick={onCopyInvite}
            aria-label="Copy meeting invite link"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-subtle bg-surface-muted px-2.5 text-xs font-medium text-ink-primary transition-colors hover:border-strong hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            {copiedInvite ? (
              <Check className="size-3.5 text-success" aria-hidden="true" />
            ) : (
              <Copy className="size-3.5 text-ink-muted" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {copiedInvite ? 'Copied' : 'Invite'}
            </span>
          </button>
        </SimpleTooltip>

        <SimpleTooltip
          label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          side="bottom"
        >
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="hidden sm:inline-flex size-8 items-center justify-center rounded-lg border border-subtle bg-surface-muted text-ink-secondary transition-colors hover:border-strong hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            {isFullscreen ? (
              <Minimize className="size-3.5" aria-hidden="true" />
            ) : (
              <Maximize className="size-3.5" aria-hidden="true" />
            )}
          </button>
        </SimpleTooltip>
      </div>
    </header>
  )
}
