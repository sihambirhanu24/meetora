export interface Notification {
  id: string
  userId: string
  type: string
  title: string
  message: string
  relatedEntityType?: string | null
  relatedEntityId?: string | null
  actionUrl?: string | null
  metadata?: Record<string, unknown> | null
  isRead: boolean
  readAt?: string | null
  createdAt: string
  updatedAt: string
}

export interface NotificationPreferences {
  userId?: string
  meetingInvitations: boolean
  meetingReminders: boolean
  meetingUpdates: boolean
  workspaceInvitations: boolean
  memberActivity: boolean
  securityAlerts: boolean
  inAppEnabled: boolean
  emailEnabled: boolean
  reminderMinutesBefore: number
}

export type UpdateNotificationPreferencesInput = Partial<
  Omit<NotificationPreferences, 'userId' | 'securityAlerts'>
>
