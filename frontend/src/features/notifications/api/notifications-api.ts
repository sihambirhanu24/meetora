import apiClient from '@/lib/api/axios'
import type {
  Notification,
  NotificationPreferences,
  UpdateNotificationPreferencesInput,
} from '../types'

export const notificationsApi = {
  getAll: async (unreadOnly = false, type?: string): Promise<Notification[]> => {
    const response = await apiClient.get('/notifications', {
      params: {
        unreadOnly,
        ...(type ? { type } : {}),
      },
    })
    return response.data
  },

  getUnreadCount: async (): Promise<number> => {
    const response = await apiClient.get('/notifications/unread-count')
    return response.data.count
  },

  getPreferences: async (): Promise<NotificationPreferences> => {
    const response = await apiClient.get('/notifications/preferences')
    return response.data
  },

  updatePreferences: async (
    input: UpdateNotificationPreferencesInput
  ): Promise<NotificationPreferences> => {
    const response = await apiClient.put('/notifications/preferences', input)
    return response.data
  },

  markAsRead: async (notificationIds: string[]): Promise<void> => {
    await apiClient.post('/notifications/mark-read', { notificationIds })
  },

  markAllAsRead: async (): Promise<void> => {
    await apiClient.post('/notifications/mark-all-read')
  },

  deleteNotification: async (id: string): Promise<void> => {
    await apiClient.delete(`/notifications/${id}`)
  },

  deleteAllRead: async (): Promise<void> => {
    await apiClient.delete('/notifications/read/all')
  },
}
