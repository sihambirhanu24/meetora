import apiClient from '@/lib/api/axios'
import { getApiBaseUrl } from '@/lib/config/env'
import type {
  AddParticipantsData,
  ContactUser,
  Conversation,
  ConversationParticipant,
  CreateConversationData,
  Message,
  ReadReceiptResponse,
  SendMessageData,
  UpdateConversationData,
  UpdateParticipantData,
} from '../types'

// Unified through the shared hardened `apiClient` (HttpOnly cookies + X-CSRF-Token + refresh queue)

// ==================== CONTACTS ====================

export const searchContacts = async (
  query = '',
  scope: 'all' | 'teammates' | 'people' = 'all'
): Promise<ContactUser[]> => {
  const params: Record<string, string> = {}
  if (query.trim()) params.q = query.trim()
  if (scope !== 'all') params.scope = scope
  const response = await apiClient.get('/messages/users', {
    params: Object.keys(params).length > 0 ? params : undefined,
  })
  return response.data
}

// ==================== CONVERSATIONS ====================

export const createConversation = async (
  data: CreateConversationData
): Promise<Conversation> => {
  const response = await apiClient.post('/messages/conversations', data)
  return response.data
}

export const getUserConversations = async (
  workspaceId?: string
): Promise<Conversation[]> => {
  const response = await apiClient.get('/messages/conversations', {
    params: workspaceId ? { workspaceId } : undefined,
  })
  return response.data
}

export const getConversation = async (
  conversationId: string
): Promise<Conversation> => {
  const response = await apiClient.get(
    `/messages/conversations/${conversationId}`
  )
  return response.data
}

export const updateConversation = async (
  conversationId: string,
  data: UpdateConversationData
): Promise<Conversation> => {
  const response = await apiClient.put(
    `/messages/conversations/${conversationId}`,
    data
  )
  return response.data
}

export const deleteConversation = async (
  conversationId: string
): Promise<{ message: string }> => {
  const response = await apiClient.delete(
    `/messages/conversations/${conversationId}`
  )
  return response.data
}

// ==================== PARTICIPANTS ====================

export const addParticipants = async (
  conversationId: string,
  data: AddParticipantsData
): Promise<ConversationParticipant[]> => {
  const response = await apiClient.post(
    `/messages/conversations/${conversationId}/participants`,
    data
  )
  return response.data
}

export const removeParticipant = async (
  conversationId: string,
  userId: string
): Promise<{ message: string }> => {
  const response = await apiClient.delete(
    `/messages/conversations/${conversationId}/participants/${userId}`
  )
  return response.data
}

export const updateParticipant = async (
  conversationId: string,
  userId: string,
  data: UpdateParticipantData
): Promise<ConversationParticipant> => {
  const response = await apiClient.put(
    `/messages/conversations/${conversationId}/participants/${userId}`,
    data
  )
  return response.data
}

// ==================== MESSAGES ====================

export const sendMessage = async (
  conversationId: string,
  data: SendMessageData
): Promise<Message> => {
  const response = await apiClient.post(
    `/messages/conversations/${conversationId}/messages`,
    data
  )
  return response.data
}

export const getMessages = async (
  conversationId: string,
  limit?: number,
  before?: string,
  after?: string
): Promise<Message[]> => {
  const response = await apiClient.get(
    `/messages/conversations/${conversationId}/messages`,
    {
      params: {
        ...(limit ? { limit } : {}),
        ...(before ? { before } : {}),
        ...(after ? { after } : {}),
      },
    }
  )
  return response.data
}

export const deleteMessage = async (
  messageId: string
): Promise<{ message: string; messageId?: string }> => {
  const response = await apiClient.delete(`/messages/messages/${messageId}`)
  return response.data
}

// ==================== PHASE 2: EDIT MESSAGE ====================

export const editMessage = async (
  messageId: string,
  content: string
): Promise<Message> => {
  const response = await apiClient.put(`/messages/messages/${messageId}`, {
    content,
  })
  return response.data
}

// ==================== PHASE 2: REACTIONS ====================

export const toggleReaction = async (
  messageId: string,
  emoji: string
): Promise<{ message: string; action: 'added' | 'removed'; reaction?: any }> => {
  const response = await apiClient.post(
    `/messages/messages/${messageId}/reactions`,
    { emoji }
  )
  return response.data
}

// ==================== PHASE 5: FORWARD MESSAGE ====================

export const forwardMessage = async (
  messageId: string,
  targetConversationIds: string[]
): Promise<{ message: string; forwardedMessages: Message[] }> => {
  const response = await apiClient.post(
    `/messages/messages/${messageId}/forward`,
    { targetConversationIds }
  )
  return response.data
}

// ==================== PHASE 7: PIN MESSAGE ====================

export const pinMessage = async (
  conversationId: string,
  messageId: string
): Promise<{ message: string; pinned: boolean; data?: any }> => {
  const response = await apiClient.post(
    `/messages/conversations/${conversationId}/pins/${messageId}`
  )
  return response.data
}

export const unpinMessage = async (
  conversationId: string,
  messageId: string
): Promise<{ message: string; pinned: boolean }> => {
  const response = await apiClient.delete(
    `/messages/conversations/${conversationId}/pins/${messageId}`
  )
  return response.data
}

export const markAsRead = async (
  conversationId: string
): Promise<ReadReceiptResponse> => {
  const response = await apiClient.post(
    `/messages/conversations/${conversationId}/read`
  )
  return response.data
}

// ==================== PHASE 4: FILE ATTACHMENTS ====================

export interface AttachmentUploadResult {
  id: string
  fileName: string
  fileSize: number
  mimeType: string
  kind: 'image' | 'video' | 'audio' | 'document'
  url: string
}

export const uploadAttachments = async (
  conversationId: string,
  files: File[]
): Promise<{ message?: Message; attachments: AttachmentUploadResult[] }> => {
  const formData = new FormData()
  files.forEach((file) => {
    formData.append('files', file)
  })

  // Omit explicit Content-Type so Axios/browser sets the multipart boundary
  const response = await apiClient.post(
    `/messages/conversations/${conversationId}/attachments`,
    formData
  )
  return response.data
}

export const getAttachmentDownloadUrl = (attachmentId: string): string => {
  return `${getApiBaseUrl()}/messages/attachments/${attachmentId}`
}
