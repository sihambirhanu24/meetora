'use client'

import * as React from 'react'
import { VideoTrack, type TrackReferenceOrPlaceholder } from '@livekit/components-react'
import { ConnectionQuality, Track } from 'livekit-client'
import { motion } from 'framer-motion'
import {
  Hand,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { MOTION_EASE } from '@/lib/motion'

export interface ParticipantTileProps {
  trackRef: TrackReferenceOrPlaceholder
  displayName: string
  role?: 'host' | 'participant' | 'co-host'
  isLocal?: boolean
  isSpeaking?: boolean
  isHandRaised?: boolean
  isMuted?: boolean
  isCameraOff?: boolean
  isScreenShare?: boolean
  isSpotlight?: boolean
  isPinned?: boolean
  connectionQuality?: ConnectionQuality
  onTogglePin?: () => void
  onFullscreen?: (element: HTMLElement | null) => void
  className?: string
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'P'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function QualityDot({ quality }: { quality?: ConnectionQuality }) {
  if (quality === undefined || quality === ConnectionQuality.Unknown) {
    return null
  }
  if (quality === ConnectionQuality.Lost) {
    return (
      <span
        title="Connection lost"
        aria-label="Connection lost"
        className="inline-flex size-5 items-center justify-center rounded-md bg-navy/80 text-danger backdrop-blur-sm"
      >
        <WifiOff className="size-3" aria-hidden="true" />
      </span>
    )
  }
  const color =
    quality === ConnectionQuality.Excellent || quality === ConnectionQuality.Good
      ? 'text-success'
      : 'text-warning'
  const label =
    quality === ConnectionQuality.Excellent
      ? 'Excellent connection'
      : quality === ConnectionQuality.Good
        ? 'Good connection'
        : 'Poor connection'

  return (
    <span
      title={label}
      aria-label={label}
      className={cn(
        'inline-flex size-5 items-center justify-center rounded-md bg-navy/80 backdrop-blur-sm',
        color
      )}
    >
      <Wifi className="size-3" aria-hidden="true" />
    </span>
  )
}

/**
 * Memoized adaptive video tile for LiveKit camera and screen-share tracks.
 * Minimizes React re-renders during active speaker and audio level updates.
 */
export const ParticipantTile = React.memo(function ParticipantTile({
  trackRef,
  displayName,
  role,
  isLocal = false,
  isSpeaking = false,
  isHandRaised = false,
  isMuted = false,
  isCameraOff = false,
  isScreenShare = false,
  isSpotlight = false,
  isPinned = false,
  connectionQuality,
  onTogglePin,
  onFullscreen,
  className,
}: ParticipantTileProps) {
  const tileRef = React.useRef<HTMLDivElement | null>(null)
  const hasLiveVideo =
    Boolean(trackRef.publication?.track) &&
    !trackRef.publication?.isMuted &&
    (isScreenShare || !isCameraOff)

  const label = isScreenShare
    ? `${displayName}'s screen`
    : isLocal
      ? `${displayName} (You)`
      : displayName

  return (
    <motion.div
      ref={tileRef}
      layout="position"
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.22, ease: MOTION_EASE }}
      className={cn(
        'group relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl border bg-surface-muted transition-[border-color,box-shadow] duration-150',
        isSpeaking && !isScreenShare
          ? 'border-primary shadow-glow'
          : 'border-subtle',
        isSpotlight ? 'min-h-[260px]' : 'aspect-video',
        className
      )}
    >
      {hasLiveVideo && trackRef.publication ? (
        <VideoTrack
          trackRef={{
            participant: trackRef.participant,
            publication: trackRef.publication,
            source: isScreenShare ? Track.Source.ScreenShare : Track.Source.Camera,
          }}
          className={cn(
            'h-full w-full',
            isScreenShare ? 'object-contain bg-canvas' : 'object-cover',
            isLocal && !isScreenShare && '-scale-x-100'
          )}
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-2.5 p-4 text-center">
          <span
            className={cn(
              'inline-flex items-center justify-center rounded-full border border-primary/25 bg-accent-soft font-semibold text-accent-soft-foreground transition-transform duration-150',
              isSpotlight ? 'size-24 text-2xl' : 'size-16 text-lg sm:size-20 sm:text-xl',
              isSpeaking && 'ring-4 ring-primary/30 scale-[1.03]'
            )}
          >
            {getInitials(displayName)}
          </span>
          <span className="max-w-[180px] truncate text-xs font-medium text-ink-secondary">
            {label}
          </span>
        </div>
      )}

      {/* Top badges: hand raised, screen share, pin / fullscreen */}
      <div className="pointer-events-none absolute left-2.5 right-2.5 top-2.5 flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {isScreenShare ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/90 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
              <MonitorUp className="size-3" aria-hidden="true" />
              Presenting
            </span>
          ) : null}
          {isHandRaised && !isScreenShare ? (
            <motion.span
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.85 }}
              className="inline-flex items-center gap-1 rounded-full border border-warning/40 bg-warning-soft/95 px-2.5 py-0.5 text-[11px] font-semibold text-warning-foreground shadow-sm backdrop-blur-sm"
            >
              <Hand className="size-3 text-warning" aria-hidden="true" />
              Raised
            </motion.span>
          ) : null}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100">
          {onTogglePin ? (
            <button
              type="button"
              onClick={onTogglePin}
              aria-label={isPinned ? `Unpin ${displayName}` : `Pin ${displayName}`}
              className="inline-flex size-7 items-center justify-center rounded-lg bg-navy/80 text-white backdrop-blur-sm transition-colors hover:bg-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {isPinned ? (
                <Minimize2 className="size-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="size-3.5" aria-hidden="true" />
              )}
            </button>
          ) : null}
          {onFullscreen ? (
            <button
              type="button"
              onClick={() => onFullscreen(tileRef.current)}
              aria-label={`Fullscreen ${label}`}
              className="inline-flex size-7 items-center justify-center rounded-lg bg-navy/80 text-white backdrop-blur-sm transition-colors hover:bg-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Maximize2 className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Bottom identity & status pill */}
      <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
        <div className="inline-flex min-w-0 items-center gap-1.5 rounded-lg bg-navy/80 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
          <span className="truncate">{label}</span>
          {role === 'host' && !isScreenShare ? (
            <span className="shrink-0 rounded bg-primary/80 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-white">
              Host
            </span>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {!isScreenShare ? <QualityDot quality={connectionQuality} /> : null}
          {!isScreenShare ? (
            <span
              aria-label={isMuted ? 'Muted' : 'Microphone on'}
              className={cn(
                'inline-flex size-6 items-center justify-center rounded-md bg-navy/80 backdrop-blur-sm',
                isMuted ? 'text-danger' : isSpeaking ? 'text-success' : 'text-white/85'
              )}
            >
              {isMuted ? (
                <MicOff className="size-3.5" aria-hidden="true" />
              ) : (
                <Mic className="size-3.5" aria-hidden="true" />
              )}
            </span>
          ) : null}
        </div>
      </div>
    </motion.div>
  )
})
