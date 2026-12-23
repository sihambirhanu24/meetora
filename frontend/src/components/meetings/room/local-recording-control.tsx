'use client'

import * as React from 'react'
import { Circle, Download, Loader2, Square } from 'lucide-react'
import type {
  LocalRecordingFile,
  LocalRecordingStatus,
} from './use-local-recording'

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60)
  const secs = totalSeconds % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function LocalRecordingControl({
  status,
  startedAt,
  recording,
  error,
  onStart,
  onStop,
}: {
  status: LocalRecordingStatus
  startedAt: number | null
  recording: LocalRecordingFile | null
  error: string | null
  onStart: () => void
  onStop: () => void
}) {
  const [elapsedSeconds, setElapsedSeconds] = React.useState(0)
  const [downloadUrl, setDownloadUrl] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (status !== 'recording' || startedAt === null) {
      setElapsedSeconds(0)
      return
    }
    const updateElapsed = () => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000))
    }
    updateElapsed()
    const interval = window.setInterval(updateElapsed, 1000)
    return () => window.clearInterval(interval)
  }, [startedAt, status])

  React.useEffect(() => {
    if (!recording) {
      setDownloadUrl(null)
      return
    }
    const url = URL.createObjectURL(recording.blob)
    setDownloadUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [recording])

  const isBusy = status === 'starting' || status === 'stopping'
  const isRecording = status === 'recording'
  const label = isBusy
    ? 'Preparing local recording'
    : isRecording
      ? `Stop local recording (${formatDuration(elapsedSeconds)})`
      : 'Start local recording'

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <span id="local-recording-description" className="sr-only">
        Select the Meetora browser tab in the capture picker. The recording is
        downloaded locally and is not uploaded.
      </span>
      <button
        type="button"
        onClick={isRecording ? onStop : onStart}
        disabled={isBusy}
        aria-label={label}
        aria-describedby="local-recording-description"
        aria-pressed={isRecording}
        title="Captures the Meetora browser tab you choose and browser-permitted audio. The file is never uploaded."
        className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:cursor-wait disabled:opacity-50 sm:h-11 ${
          isRecording
            ? 'border-danger/40 bg-danger-soft text-danger-foreground'
            : 'border-subtle bg-surface-elevated text-ink-primary hover:bg-surface-muted'
        }`}
      >
        {isBusy ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : isRecording ? (
          <Square className="size-3.5 fill-current" aria-hidden="true" />
        ) : (
          <Circle className="size-4 text-danger" aria-hidden="true" />
        )}
        <span className="hidden md:inline">
          {isRecording ? `REC ${formatDuration(elapsedSeconds)}` : 'Record locally'}
        </span>
        {isRecording ? (
          <span className="sr-only">Recording meeting tab locally</span>
        ) : null}
      </button>

      {downloadUrl && recording ? (
        <a
          href={downloadUrl}
          download={recording.fileName}
          aria-label="Download local meeting recording"
          title="Download the completed local recording"
          className="inline-flex size-10 items-center justify-center rounded-full border border-subtle bg-surface-elevated text-ink-primary hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 sm:size-11"
        >
          <Download className="size-4" aria-hidden="true" />
        </a>
      ) : null}

      {error ? (
        <span
          role="alert"
          title={error}
          aria-label={error}
          className="max-w-48 truncate text-[11px] text-danger-foreground"
        >
          {error}
        </span>
      ) : null}
    </div>
  )
}
