import type { Conversation, User } from '@/features/messages/types'

/**
 * Resolves the display title, avatar, and peer user for a conversation.
 * Fixes the legacy `createdById` bug so direct messages ALWAYS display the
 * OTHER participant regardless of who started the conversation.
 */
export function getConversationDisplay(
  conversation: Conversation,
  currentUserId: string
): {
  title: string
  subtitle: string
  avatarUrl?: string | null
  peer?: User
} {
  if (conversation.type === 'direct') {
    const otherParticipant = conversation.participants.find(
      (p) => p.userId !== currentUserId && !p.leftAt
    )
    const peer = otherParticipant?.user
    if (peer) {
      return {
        title: `${peer.firstName} ${peer.lastName}`.trim(),
        subtitle: peer.jobTitle || 'Direct message',
        avatarUrl: peer.profileImage,
        peer,
      }
    }
    return {
      title: 'Direct message',
      subtitle: 'Conversation',
    }
  }

  const activeCount = conversation.participants.filter((p) => !p.leftAt).length
  if (conversation.name?.trim()) {
    return {
      title: conversation.name.trim(),
      subtitle:
        conversation.type === 'channel'
          ? `Channel · ${activeCount} member${activeCount === 1 ? '' : 's'}`
          : `Group · ${activeCount} member${activeCount === 1 ? '' : 's'}`,
    }
  }

  const others = conversation.participants
    .filter((p) => p.userId !== currentUserId && !p.leftAt)
    .map((p) => p.user.firstName)
    .filter(Boolean)

  return {
    title: others.length > 0 ? others.slice(0, 3).join(', ') : 'Group chat',
    subtitle: `Group · ${activeCount} member${activeCount === 1 ? '' : 's'}`,
  }
}

export function formatMessageTime(iso?: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export function formatSidebarTime(iso?: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''

  const now = new Date()
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()

  if (sameDay) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate()
  ) {
    return 'Yesterday'
  }

  return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

export function formatDateSeparator(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''

  const now = new Date()
  if (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  ) {
    return 'Today'
  }

  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate()
  ) {
    return 'Yesterday'
  }

  return date.toLocaleDateString([], {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  })
}
