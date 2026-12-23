'use client'

import * as React from 'react'
import { motion } from 'framer-motion'
import { X, Reply, FileIcon, Image, Video, Music } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils/cn'

export interface ReplyTarget {
  id: string
  content: string
  senderName: string
  attachments?: Array<{
    id: string
    fileName: string
    kind: 'image' | 'video' | 'audio' | 'document'
  }>
}

interface ReplyPreviewProps {
  replyTarget: ReplyTarget | null
  onCancelReply: () => void
  className?: string
}

function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text
  return text.slice(0, maxLength) + '...'
}

function getAttachmentIcon(kind: string) {
  switch (kind) {
    case 'image':
      return Image
    case 'video':
      return Video
    case 'audio':
      return Music
    default:
      return FileIcon
  }
}

export function ReplyPreview({ replyTarget, onCancelReply, className }: ReplyPreviewProps) {
  if (!replyTarget) return null

  const attachments = replyTarget.attachments ?? []
  const hasAttachments = attachments.length > 0
  const firstAttachment = hasAttachments ? attachments[0] : null
  const AttachmentIcon = firstAttachment ? getAttachmentIcon(firstAttachment.kind) : null

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 10 }}
      className={cn(
        'flex items-start gap-3 rounded-lg border border-[#4A7FA7]/30 bg-[#1A3D63]/40 p-3 backdrop-blur-sm',
        className
      )}
    >
      {/* Reply Icon */}
      <div className="shrink-0 pt-0.5">
        <Reply className="size-4 text-[#4A7FA7]" />
      </div>

      {/* Reply Content */}
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-[#4A7FA7]">
          Replying to {replyTarget.senderName}
        </p>
        <div className="mt-1 flex items-center gap-2">
          {hasAttachments && AttachmentIcon && (
            <div className="flex shrink-0 items-center gap-1 text-[#B3CFE5]/70">
              <AttachmentIcon className="size-3" />
              <span className="text-xs">{firstAttachment?.fileName}</span>
            </div>
          )}
          {!hasAttachments && replyTarget.content && (
            <p className="text-sm text-[#B3CFE5]/90">
              {truncateText(replyTarget.content, 60)}
            </p>
          )}
        </div>
      </div>

      {/* Cancel Button */}
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={onCancelReply}
        className="shrink-0 text-[#B3CFE5] hover:bg-white/10 hover:text-[#F6FAFD]"
        aria-label="Cancel reply"
      >
        <X className="size-4" />
      </Button>
    </motion.div>
  )
}
