'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { notificationsApi } from '../api/notifications-api'
import { useNotificationsSocket } from '@/hooks/use-notifications-socket'
import type { UpdateNotificationPreferencesInput } from '../types'

export const useNotifications = (
  unreadOnly = false,
  options?: { enableSocket?: boolean; type?: string }
) => {
  const queryClient = useQueryClient()
  const enableSocket = options?.enableSocket ?? true
  const typeFilter = options?.type

  // Live real-time updates (eliminates aggressive 30s polling)
  useNotificationsSocket(enableSocket)

  const {
    data: notifications = [],
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['notifications', 'list', unreadOnly, typeFilter ?? 'all'],
    queryFn: () => notificationsApi.getAll(unreadOnly, typeFilter),
    staleTime: 60 * 1000,
  })

  const { data: unreadCount = 0 } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: notificationsApi.getUnreadCount,
    staleTime: 60 * 1000,
  })

  const markAsReadMutation = useMutation({
    mutationFn: notificationsApi.markAsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    },
  })

  const markAllAsReadMutation = useMutation({
    mutationFn: notificationsApi.markAllAsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    },
  })

  const deleteNotificationMutation = useMutation({
    mutationFn: notificationsApi.deleteNotification,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    },
  })

  const deleteAllReadMutation = useMutation({
    mutationFn: notificationsApi.deleteAllRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    },
  })

  return {
    notifications,
    unreadCount,
    isLoading,
    error,
    refetch,
    markAsRead: markAsReadMutation.mutateAsync,
    markAllAsRead: markAllAsReadMutation.mutateAsync,
    deleteNotification: deleteNotificationMutation.mutateAsync,
    deleteAllRead: deleteAllReadMutation.mutateAsync,
    isMarkingAll: markAllAsReadMutation.isPending,
    isDeletingRead: deleteAllReadMutation.isPending,
  }
}

export const useNotificationPreferences = () => {
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: ['notifications', 'preferences'],
    queryFn: notificationsApi.getPreferences,
    staleTime: 5 * 60 * 1000,
  })

  const mutation = useMutation({
    mutationFn: (input: UpdateNotificationPreferencesInput) =>
      notificationsApi.updatePreferences(input),
    onSuccess: (updated) => {
      queryClient.setQueryData(['notifications', 'preferences'], updated)
    },
  })

  return {
    preferences: query.data,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
    updatePreferences: mutation.mutateAsync,
    isSaving: mutation.isPending,
  }
}
