'use client'

import * as React from 'react'
import Link from 'next/link'
import { CheckCircle2, Clock, Download, PhoneOff, UserX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BrandLogo } from '@/components/layout/brand-logo'
import type { LocalRecordingFile } from './use-local-recording'
import type { MeetingExitReason } from './types'

export interface MeetingEndedViewProps {
  title: string
  reason: MeetingExitReason
  durationSeconds?: number
  recording?: LocalRecordingFile | null
  onRejoin?: () => void
}

function formatDuration(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600)
  const mins = Math.floor((totalSeconds % 3600) / 60)
  const secs = totalSeconds % 60
  if (hrs > 0) return `${hrs}h ${mins}m`
  if (mins > 0) return `${mins}m ${secs}s`
  return `${secs}s`
}

const COPY: Record<
  MeetingExitReason,
  { heading: string; description: string; icon: typeof PhoneOff }
> = {
  left: {
    heading: 'You left the meeting',
    description: 'You can rejoin anytime while the meeting is still active.',
    icon: PhoneOff,
  },
  ended_by_host: {
    heading: 'Meeting ended by the host',
    description: 'This session has finished. Chat history remains saved in your meetings list.',
    icon: CheckCircle2,
  },
  removed: {
    heading: 'Removed from meeting',
    description: 'The host removed you from this meeting session.',
    icon: UserX,
  },
  cancelled: {
    heading: 'This meeting was cancelled',
    description: 'The host cancelled this meeting so it can no longer be joined.',
    icon: PhoneOff,
  },
  completed: {
    heading: 'This meeting has ended',
    description: 'Review meeting details and saved chat history from your meetings hub.',
    icon: CheckCircle2,
  },
}

export function MeetingEndedView({
  title,
  reason,
  durationSeconds,
  recording,
  onRejoin,
}: MeetingEndedViewProps) {
  const [downloadUrl, setDownloadUrl] = React.useState<string | null>(null)
  const { heading, description, icon: Icon } = COPY[reason]
  const canRejoin = reason === 'left' && Boolean(onRejoin)

  React.useEffect(() => {
    if (!recording) {
      setDownloadUrl(null)
      return
    }
    const url = URL.createObjectURL(recording.blob)
    setDownloadUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [recording])

  return (
    <div className="dark flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12 text-ink-primary">
      <div className="mb-8">
        <BrandLogo size="lg" />
      </div>

      <div className="w-full max-w-md rounded-2xl border border-subtle bg-surface p-8 text-center shadow-xl">
        <span className="mx-auto inline-flex size-14 items-center justify-center rounded-2xl border border-subtle bg-surface-muted text-primary">
          <Icon className="size-7" aria-hidden="true" />
        </span>

        <h1 className="mt-5 text-2xl font-bold tracking-[-0.02em] text-ink-primary">
          {heading}
        </h1>
        <p className="mt-2 text-sm font-medium text-ink-secondary">{title}</p>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">
          {description}
        </p>

        {typeof durationSeconds === 'number' && durationSeconds > 0 ? (
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-subtle bg-surface-muted px-3 py-1 text-xs font-medium text-ink-secondary font-mono tabular-nums">
            <Clock className="size-3.5 text-ink-muted" aria-hidden="true" />
            <span>Duration: {formatDuration(durationSeconds)}</span>
          </div>
        ) : null}

        {recording && downloadUrl ? (
          <div className="mt-5 rounded-xl border border-subtle bg-surface-muted p-4">
            <p className="text-sm font-semibold text-ink-primary">
              Your local recording is ready
            </p>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              It was not uploaded to the cloud. Download it now; it remains in this page only.
            </p>
            <Button variant="secondary" size="md" className="mt-3" asChild>
              <a href={downloadUrl} download={recording.fileName}>
                <Download className="size-4" aria-hidden="true" />
                Download recording
              </a>
            </Button>
          </div>
        ) : null}

        <div className="mt-7 flex flex-col gap-2.5">
          {canRejoin ? (
            <Button variant="primary" size="lg" onClick={onRejoin}>
              Rejoin meeting
            </Button>
          ) : null}
          <Button
            variant={canRejoin ? 'secondary' : 'primary'}
            size="lg"
            asChild
          >
            <Link href="/dashboard">Return to Dashboard</Link>
          </Button>
          <Button variant="ghost" size="md" asChild>
            <Link href="/meetings">View all meetings</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
