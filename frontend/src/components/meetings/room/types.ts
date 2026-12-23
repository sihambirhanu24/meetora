/**
 * Allowed reaction emojis — MUST match backend ALLOWED_EMOJIS in
 * `backend/src/meetings/meetings.gateway.ts`.
 */
export const ALLOWED_REACTIONS = ['👍', '👏', '❤️', '😂', '🎉', '😮', '🔥'] as const

export type ActiveDrawer = 'chat' | 'participants' | null

export interface RoomParticipantMeta {
  userId: string
  displayName: string
  profileImage?: string | null
  role: 'host' | 'participant' | 'co-host'
  isHandRaised: boolean
  isMuted: boolean
  isCameraOff: boolean
  isOnline: boolean
}

export type MeetingExitReason =
  | 'left'
  | 'ended_by_host'
  | 'removed'
  | 'cancelled'
  | 'completed'
