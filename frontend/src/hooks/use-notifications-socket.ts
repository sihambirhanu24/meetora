'use client'

import { useEffect } from 'react'
import { io } from 'socket.io-client'
import { useQueryClient } from '@tanstack/react-query'
import { getApiBaseUrl } from '@/lib/config/env'
import { isSafeInternalPath } from '@/lib/security/url'
import { toast } from '@/components/ui/toaster'
import type { Notification } from '@/features/notifications/types'

function getSocketOrigin(): string {
  return getApiBaseUrl().replace(/\/api\/?$/, '')
}

/**
 * Real-time Socket.IO listener on `/notifications` namespace.
 * Syncs React Query cache & unread counts across tabs using HttpOnly cookies.
 */
export function useNotificationsSocket(enabled = true) {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!enabled) return

    const socket = io(`${getSocketOrigin()}/notifications`, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1500,
    })

    socket.on(
      'notification:new',
      (payload: { notification: Notification; unreadCount: number }) => {
        queryClient.setQueryData(
          ['notifications', 'unread-count'],
          payload.unreadCount
        )
        queryClient.invalidateQueries({ queryKey: ['notifications', 'list'] })

        const n = payload.notification
        if (n?.title) {
          toast.info(n.title, {
            description: n.message,
            action:
              n.actionUrl && isSafeInternalPath(n.actionUrl)
                ? {
                    label: 'View',
                    onClick: () => {
                      window.location.href = n.actionUrl as string
                    },
                  }
                : undefined,
          })
        }
      }
    )

    socket.on('notification:unread-count', (payload: { count: number }) => {
      if (typeof payload?.count === 'number') {
        queryClient.setQueryData(
          ['notifications', 'unread-count'],
          payload.count
        )
      }
    })

    socket.on('notification:read', (payload: { unreadCount: number }) => {
      if (typeof payload?.unreadCount === 'number') {
        queryClient.setQueryData(
          ['notifications', 'unread-count'],
          payload.unreadCount
        )
      }
      queryClient.invalidateQueries({ queryKey: ['notifications', 'list'] })
    })

    socket.on('notification:deleted', (payload: { unreadCount: number }) => {
      if (typeof payload?.unreadCount === 'number') {
        queryClient.setQueryData(
          ['notifications', 'unread-count'],
          payload.unreadCount
        )
      }
      queryClient.invalidateQueries({ queryKey: ['notifications', 'list'] })
    })

    return () => {
      socket.disconnect()
    }
  }, [enabled, queryClient])
}
