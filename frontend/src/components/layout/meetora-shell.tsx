'use client'

import * as React from 'react'
import Link from 'next/link'
import { Settings } from 'lucide-react'
import { AppShell } from '@/components/layout/app-shell'
import { Button } from '@/components/ui/button'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { DashboardUserMenu } from '@/components/dashboard/v2/dashboard-user-menu'
import { DashboardWorkspaceSwitcher } from '@/components/dashboard/v2/dashboard-workspace-switcher'
import { GlobalSearchDialog } from '@/components/dashboard/v2/global-search-dialog'
import {
  InstantMeetingModal,
  ScheduleMeetingModal,
} from '@/components/dashboard/v2/meeting-dialogs'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { useConversations } from '@/features/messages/hooks/use-messages'
import NotificationBell from '@/features/notifications/components/NotificationBell'
import { useWorkspaces } from '@/features/workspaces/hooks/use-workspaces'
import { useNotificationsSocket } from '@/hooks/use-notifications-socket'

export interface MeetoraShellProps {
  children: React.ReactNode
  selectedWorkspaceId?: string | null
  onSelectWorkspace?: (workspaceId: string) => void
  fullBleed?: boolean
}

/**
 * Unified Calm Precision authenticated shell used across Meetora routes.
 * Provides consistent Workspace Switcher, Cmd+K Global Search, Quick Settings,
 * Notifications Bell, Theme Toggle, Profile Menu, and live unread badge counts.
 */
export function MeetoraShell({
  children,
  selectedWorkspaceId,
  onSelectWorkspace,
  fullBleed = false,
}: MeetoraShellProps) {
  const { user, logout, logoutMutation } = useAuth()
  const { data: workspaces = [], isLoading: workspacesLoading } = useWorkspaces()
  const { data: conversations = [] } = useConversations()
  useNotificationsSocket(Boolean(user))

  const [internalWorkspaceId, setInternalWorkspaceId] = React.useState<
    string | null
  >(null)
  const [searchOpen, setSearchOpen] = React.useState(false)
  const [instantOpen, setInstantOpen] = React.useState(false)
  const [scheduleOpen, setScheduleOpen] = React.useState(false)

  const activeWorkspaceId = selectedWorkspaceId ?? internalWorkspaceId
  const handleSelectWorkspace = onSelectWorkspace ?? setInternalWorkspaceId

  React.useEffect(() => {
    if (!activeWorkspaceId && workspaces.length > 0) {
      handleSelectWorkspace(workspaces[0].id)
    }
  }, [activeWorkspaceId, workspaces, handleSelectWorkspace])

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const unreadMessages = React.useMemo(
    () =>
      conversations.reduce((sum, conv) => sum + (conv.unreadCount ?? 0), 0),
    [conversations]
  )

  return (
    <AppShell
      fullBleed={fullBleed}
      unreadMessages={unreadMessages}
      onOpenSearch={() => setSearchOpen(true)}
      sidebarTopSlot={
        <DashboardWorkspaceSwitcher
          workspaces={workspaces}
          selectedId={activeWorkspaceId}
          onSelect={handleSelectWorkspace}
          isLoading={workspacesLoading}
        />
      }
      quickActionsSlot={
        <SimpleTooltip label="Settings" side="bottom">
          <Button
            asChild
            variant="ghost"
            size="icon-sm"
            aria-label="Open settings"
            className="text-ink-secondary hover:text-ink-primary"
          >
            <Link href="/settings">
              <Settings className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </SimpleTooltip>
      }
      notificationSlot={<NotificationBell />}
      userMenuSlot={
        user ? (
          <DashboardUserMenu
            user={user}
            onSignOut={() => {
              logout().catch(() => undefined)
            }}
            signingOut={logoutMutation.isPending}
          />
        ) : null
      }
    >
      {children}

      <GlobalSearchDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        onStartInstantMeeting={() => setInstantOpen(true)}
        onScheduleMeeting={() => setScheduleOpen(true)}
      />
      <InstantMeetingModal open={instantOpen} onOpenChange={setInstantOpen} />
      <ScheduleMeetingModal
        open={scheduleOpen}
        onOpenChange={setScheduleOpen}
      />
    </AppShell>
  )
}
