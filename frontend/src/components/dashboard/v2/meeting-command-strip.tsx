'use client'

import { motion } from 'framer-motion'
import { ArrowUpRight, CalendarClock, Link2, Video } from 'lucide-react'
import { TRANSITION_SPRING } from '@/lib/motion'

export interface MeetingCommandStripProps {
  onStartInstant: () => void
  onSchedule: () => void
  onJoinWithCode: () => void
}

export function MeetingCommandStrip({
  onStartInstant,
  onSchedule,
  onJoinWithCode,
}: MeetingCommandStripProps) {
  return (
    <section
      aria-label="Meeting quick actions"
      className="grid grid-cols-1 gap-3 md:grid-cols-12"
    >
      {/* Prominent primary action: Instant Meeting */}
      <motion.button
        type="button"
        onClick={onStartInstant}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.99 }}
        transition={TRANSITION_SPRING}
        className="group relative flex items-center justify-between gap-4 overflow-hidden rounded-2xl border border-primary/25 bg-surface p-5 text-left shadow-xs transition-shadow hover:border-primary/45 hover:shadow-glow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 md:col-span-6"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary/[0.08] via-transparent to-accent/[0.08] opacity-80 transition-opacity group-hover:opacity-100"
        />
        <div className="relative z-10 flex items-center gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent-gradient text-white shadow-sm transition-transform duration-200 group-hover:scale-105">
            <Video className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-ink-primary sm:text-[15px]">
                Start instant meeting
              </span>
              <span className="hidden rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent-soft-foreground sm:inline-flex">
                LiveKit
              </span>
            </div>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Launch an encrypted video room immediately and share the link.
            </p>
          </div>
        </div>
        <ArrowUpRight
          className="relative z-10 size-5 shrink-0 text-primary transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </motion.button>

      {/* Secondary: Schedule */}
      <motion.button
        type="button"
        onClick={onSchedule}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.99 }}
        transition={TRANSITION_SPRING}
        className="group flex items-center justify-between gap-3 rounded-2xl border border-subtle bg-surface p-5 text-left shadow-xs transition-all hover:border-strong hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 md:col-span-3"
      >
        <div className="flex items-center gap-3.5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-subtle bg-surface-muted text-ink-primary transition-colors group-hover:border-primary/25 group-hover:bg-accent-soft group-hover:text-primary">
            <CalendarClock className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <span className="block text-sm font-semibold text-ink-primary">
              Schedule
            </span>
            <span className="mt-0.5 block text-xs text-ink-secondary">
              Plan &amp; invite
            </span>
          </div>
        </div>
        <ArrowUpRight
          className="size-4 shrink-0 text-ink-muted transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink-primary"
          aria-hidden="true"
        />
      </motion.button>

      {/* Tertiary: Join with link/code */}
      <motion.button
        type="button"
        onClick={onJoinWithCode}
        whileHover={{ y: -2 }}
        whileTap={{ scale: 0.99 }}
        transition={TRANSITION_SPRING}
        className="group flex items-center justify-between gap-3 rounded-2xl border border-subtle bg-surface p-5 text-left shadow-xs transition-all hover:border-strong hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 md:col-span-3"
      >
        <div className="flex items-center gap-3.5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-subtle bg-surface-muted text-ink-primary transition-colors group-hover:border-info/30 group-hover:bg-info-soft group-hover:text-info">
            <Link2 className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <span className="block text-sm font-semibold text-ink-primary">
              Join room
            </span>
            <span className="mt-0.5 block text-xs text-ink-secondary">
              Link or code
            </span>
          </div>
        </div>
        <ArrowUpRight
          className="size-4 shrink-0 text-ink-muted transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink-primary"
          aria-hidden="true"
        />
      </motion.button>
    </section>
  )
}
