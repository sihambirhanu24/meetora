'use client'

import * as React from 'react'
import { FileIcon, Image, Video, Music } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

export interface RepliedMessageData {
  id: string
  content: string
  senderName: string
  attachments?: Array<{
    id: string
    fileName: string
    kind: 'image' | 'video' | 'audio' | 'document'
  }>
}

interface RepliedMessageProps {
  repliedMessage: RepliedMessageData
  onClickReply?: () => void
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

export function RepliedMessage({ 
  repliedMessage, 
  onClickReply, 
  className 
}: RepliedMessageProps) {
  const attachments = repliedMessage.attachments ?? []
  const hasAttachments = attachments.length > 0
  const firstAttachment = hasAttachments ? attachments[0] : null
  const AttachmentIcon = firstAttachment ? getAttachmentIcon(firstAttachment.kind) : null

  return (
    <div
      onClick={onClickReply}
      className={cn(
        'mb-2 cursor-pointer rounded-lg border-l-2 border-[#4A7FA7] bg-[#0A1931]/40 p-2 transition-colors hover:bg-[#0A1931]/60',
        className
      )}
    >
      <p className="text-xs font-medium text-[#4A7FA7]">
        {repliedMessage.senderName}
      </p>
      <div className="mt-0.5 flex items-center gap-2">
        {hasAttachments && AttachmentIcon && (
          <div className="flex shrink-0 items-center gap-1 text-[#B3CFE5]/70">
            <AttachmentIcon className="size-3" />
            <span className="text-xs">{truncateText(firstAttachment?.fileName || '', 30)}</span>
          </div>
        )}
        {!hasAttachments && repliedMessage.content && (
          <p className="text-xs text-[#B3CFE5]/80">
            {truncateText(repliedMessage.content, 80)}
          </p>
        )}
      </div>
    </div>
  )
}
