'use client'

import * as React from 'react'
import { motion } from 'framer-motion'
import {
  Hand,
  Mic,
  MicOff,
  UserMinus,
  Video,
  VideoOff,
  X,
} from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { MOTION_EASE } from '@/lib/motion'
import type { RoomParticipantMeta } from './types'

export interface ParticipantsDrawerProps {
  participants: RoomParticipantMeta[]
  currentUserId: string
  isHost: boolean
  onMuteParticipant: (userId: string) => void
  onRequestRemoveParticipant: (participant: RoomParticipantMeta) => void
  onClose: () => void
}

export function ParticipantsDrawer({
  participants,
  currentUserId,
  isHost,
  onMuteParticipant,
  onRequestRemoveParticipant,
  onClose,
}: ParticipantsDrawerProps) {
  const sorted = React.useMemo(() => {
    return [...participants].sort((a, b) => {
      if (a.isHandRaised !== b.isHandRaised) return a.isHandRaised ? -1 : 1
      if (a.role === 'host' && b.role !== 'host') return -1
      if (b.role === 'host' && a.role !== 'host') return 1
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1
      return a.displayName.localeCompare(b.displayName)
    })
  }, [participants])

  return (
    <motion.aside
      aria-label="Meeting participants"
      initial={{ x: 24, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 24, opacity: 0 }}
      transition={{ duration: 0.2, ease: MOTION_EASE }}
      className="flex h-full w-full flex-col border-l border-subtle bg-surface sm:w-[340px] shrink-0"
    >
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-subtle px-4">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary">
            Participants ({participants.length})
          </h2>
          <p className="text-[11px] text-ink-muted">
            {isHost ? 'Host moderation enabled' : 'In this meeting'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close participants"
          className="inline-flex size-8 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      <ul className="flex flex-1 flex-col gap-1 overflow-y-auto p-3 scrollbar-thin">
        {sorted.map((p) => {
          const isMe = p.userId === currentUserId
          const canModerate = isHost && !isMe && p.role !== 'host'

          return (
            <li
              key={p.userId}
              className="flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 transition-colors hover:bg-surface-muted"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <Avatar
                  src={p.profileImage}
                  name={p.displayName}
                  size="sm"
                  status={p.isOnline ? 'online' : 'offline'}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium text-ink-primary">
                      {p.displayName}
                      {isMe ? ' (You)' : ''}
                    </span>
                    {p.role === 'host' ? (
                      <Badge variant="primary">Host</Badge>
                    ) : null}
                  </div>
                  {p.isHandRaised ? (
                    <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-warning-foreground">
                      <Hand className="size-3 text-warning" aria-hidden="true" />
                      Hand raised
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {canModerate && !p.isMuted ? (
                  <SimpleTooltip label={`Mute ${p.displayName}`} side="left">
                    <button
                      type="button"
                      onClick={() => onMuteParticipant(p.userId)}
                      aria-label={`Mute ${p.displayName}`}
                      className="inline-flex size-7 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-surface-elevated hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    >
                      <Mic className="size-3.5" aria-hidden="true" />
                    </button>
                  </SimpleTooltip>
                ) : (
                  <span
                    aria-label={p.isMuted ? 'Muted' : 'Mic on'}
                    className="inline-flex size-7 items-center justify-center text-ink-muted"
                  >
                    {p.isMuted ? (
                      <MicOff className="size-3.5 text-danger" aria-hidden="true" />
                    ) : (
                      <Mic className="size-3.5 text-success" aria-hidden="true" />
                    )}
                  </span>
                )}

                <span
                  aria-label={p.isCameraOff ? 'Camera off' : 'Camera on'}
                  className="inline-flex size-7 items-center justify-center text-ink-muted"
                >
                  {p.isCameraOff ? (
                    <VideoOff className="size-3.5" aria-hidden="true" />
                  ) : (
                    <Video className="size-3.5 text-ink-secondary" aria-hidden="true" />
                  )}
                </span>

                {canModerate ? (
                  <SimpleTooltip label={`Remove ${p.displayName}`} side="left">
                    <button
                      type="button"
                      onClick={() => onRequestRemoveParticipant(p)}
                      aria-label={`Remove ${p.displayName}`}
                      className="inline-flex size-7 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/40"
                    >
                      <UserMinus className="size-3.5" aria-hidden="true" />
                    </button>
                  </SimpleTooltip>
                ) : null}
              </div>
            </li>
          )
        })}
      </ul>
    </motion.aside>
  )
}
