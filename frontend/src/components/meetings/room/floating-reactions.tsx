'use client'

import { AnimatePresence, motion } from 'framer-motion'
import type { EmojiReaction } from '@/hooks/use-meeting-socket'

export interface FloatingReactionsProps {
  reactions: EmojiReaction[]
}

/**
 * Restrained floating reaction overlay (GPU transform + opacity only).
 */
export function FloatingReactions({ reactions }: FloatingReactionsProps) {
  return (
    <div
      aria-live="polite"
      aria-label="Meeting reactions"
      className="pointer-events-none fixed bottom-24 left-6 z-30 flex flex-col-reverse gap-2 sm:left-8"
    >
      <AnimatePresence initial={false}>
        {reactions.map((reaction) => (
          <motion.div
            key={reaction.id}
            initial={{ opacity: 0, y: 16, scale: 0.85 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -48, scale: 0.95 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="inline-flex items-center gap-2 rounded-full border border-subtle bg-surface/90 px-3 py-1.5 text-sm shadow-lg backdrop-blur-md"
          >
            <span className="text-lg leading-none" aria-hidden="true">
              {reaction.emoji}
            </span>
            <span className="max-w-[140px] truncate text-xs font-medium text-ink-primary">
              {reaction.displayName || reaction.userName || 'Participant'}
            </span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
