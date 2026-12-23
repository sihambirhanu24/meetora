export interface User {
  id: string
  firstName: string
  lastName: string
  email?: string
  profileImage?: string | null
  jobTitle?: string | null
}

export type ContactSearchScope = 'all' | 'teammates' | 'people'

export interface ContactPendingInvitation {
  id: string
  workspaceId: string
  workspaceName: string
  direction: 'sent' | 'received'
}

export interface ContactUser {
  id: string
  firstName: string
  lastName: string
  email?: string
  emailMasked?: boolean
  isVerified?: boolean
  isOnline?: boolean
  jobTitle?: string | null
  profileImage?: string | null
  relationship?: 'teammate' | 'discoverable'
  mutualWorkspaces?: Array<{ id: string; name: string }>
  existingDirectConversationId?: string | null
  pendingInvitation?: ContactPendingInvitation | null
}

export interface Message {
  id: string
  conversationId: string
  senderId: string
  sender: User
  content: string
  type: 'text' | 'file' | 'image' | 'system'
  parentMessageId?: string | null
  parentMessage?: {
    id: string
    content: string
    sender: {
      id: string
      firstName: string
      lastName: string
    }
  } | null
  metadata?: Record<string, unknown> | null
  isEdited: boolean
  editedAt?: string | null
  isDeleted: boolean
  deletedAt?: string | null
  createdAt: string
  updatedAt: string
  clientTempId?: string
  pending?: boolean
  failed?: boolean
}

export interface ConversationParticipant {
  id: string
  conversationId: string
  userId: string
  user: User
  role: 'admin' | 'member'
  lastReadAt?: string | null
  isMuted: boolean
  isPinned: boolean
  joinedAt: string
  leftAt?: string | null
  createdAt: string
  updatedAt: string
}

export interface Conversation {
  id: string
  type: 'direct' | 'group' | 'channel'
  workspaceId?: string | null
  name?: string | null
  description?: string | null
  isPrivate: boolean
  createdById: string
  createdBy?: {
    id: string
    firstName: string
    lastName: string
  }
  participants: ConversationParticipant[]
  messages?: Message[]
  lastMessageAt?: string | null
  unreadCount?: number
  currentUserParticipant?: ConversationParticipant
  createdAt: string
  updatedAt: string
}

export interface CreateConversationData {
  type: 'direct' | 'group' | 'channel'
  workspaceId?: string
  name?: string
  description?: string
  isPrivate?: boolean
  participantIds: string[]
}

export interface UpdateConversationData {
  name?: string
  description?: string
  isPrivate?: boolean
}

export interface SendMessageData {
  content: string
  type?: 'text' | 'file' | 'image' | 'system'
  parentMessageId?: string
  metadata?: Record<string, unknown>
  clientTempId?: string
}

export interface UpdateParticipantData {
  role?: 'admin' | 'member'
  isMuted?: boolean
  isPinned?: boolean
  lastReadAt?: string
}

export interface AddParticipantsData {
  userIds: string[]
}

export interface ReadReceiptResponse {
  message: string
  conversationId: string
  userId: string
  lastReadAt: string
}

export interface TypingEvent {
  conversationId: string
  userId: string
  displayName: string
  isTyping: boolean
  timestamp: string
}
