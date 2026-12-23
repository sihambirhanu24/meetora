'use client'

import * as React from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Settings } from 'lucide-react'
import { AppShell } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { SkeletonCard, SkeletonPageHeader } from '@/components/ui/skeleton'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { toast } from '@/components/ui/toaster'
import { AuthGuard } from '@/features/auth/components/auth-guard'
import { UnverifiedEmailBanner } from '@/features/auth/components/unverified-email-banner'
import { AUTH_QUERY_KEY, useAuth } from '@/features/auth/hooks/use-auth'
import {
  usePendingInvites,
  useTodayCount,
} from '@/features/meetings/hooks/use-meetings'
import { useConversations } from '@/features/messages/hooks/use-messages'
import NotificationBell from '@/features/notifications/components/NotificationBell'
import { useNotifications } from '@/features/notifications/hooks/use-notifications'
import { useWorkspaces } from '@/features/workspaces/hooks/use-workspaces'
import { fadeUpVariants, staggerContainerVariants } from '@/lib/motion'

import { ActivityFeedPanel } from '@/components/dashboard/v2/activity-feed-panel'
import { DashboardHero } from '@/components/dashboard/v2/dashboard-hero'
import { DashboardUserMenu } from '@/components/dashboard/v2/dashboard-user-menu'
import { DashboardWorkspaceSwitcher } from '@/components/dashboard/v2/dashboard-workspace-switcher'
import { GlobalSearchDialog } from '@/components/dashboard/v2/global-search-dialog'
import { MeetingCommandStrip } from '@/components/dashboard/v2/meeting-command-strip'
import {
  InstantMeetingModal,
  JoinMeetingModal,
  ScheduleMeetingModal,
} from '@/components/dashboard/v2/meeting-dialogs'
import { PersonalRoomCard } from '@/components/dashboard/v2/personal-room-card'
import { UpcomingMeetingsPanel } from '@/components/dashboard/v2/upcoming-meetings-panel'
import { WorkspacePulseCard } from '@/components/dashboard/v2/workspace-pulse-card'

function GoogleLoginHandler() {
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const router = useRouter()
  const handledRef = React.useRef(false)

  React.useEffect(() => {
    if (searchParams.get('google_login') === 'success' && !handledRef.current) {
      handledRef.current = true
      queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY })
      toast.success('Signed in with Google')
      router.replace('/dashboard', { scroll: false })
    }
  }, [searchParams, queryClient, router])

  return null
}

function DashboardContent() {
  const { user, logout, logoutMutation } = useAuth()
  const { data: workspaces = [], isLoading: workspacesLoading } = useWorkspaces()
  const { data: todayData } = useTodayCount()
  const { data: pendingInvites = [] } = usePendingInvites()
  const { data: conversations = [] } = useConversations()
  const { unreadCount: unreadNotifications } = useNotifications(false, {
    enableSocket: false,
  })

  const [selectedWorkspaceId, setSelectedWorkspaceId] = React.useState<
    string | null
  >(null)
  const [searchOpen, setSearchOpen] = React.useState(false)
  const [instantOpen, setInstantOpen] = React.useState(false)
  const [scheduleOpen, setScheduleOpen] = React.useState(false)
  const [joinOpen, setJoinOpen] = React.useState(false)

  React.useEffect(() => {
    if (!selectedWorkspaceId && workspaces.length > 0) {
      setSelectedWorkspaceId(workspaces[0].id)
    } else if (
      selectedWorkspaceId &&
      workspaces.length > 0 &&
      !workspaces.some((w) => w.id === selectedWorkspaceId)
    ) {
      setSelectedWorkspaceId(workspaces[0].id)
    }
  }, [workspaces, selectedWorkspaceId])

  // Global Cmd+K / Ctrl+K command palette shortcut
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
      conversations.reduce(
        (sum, conv) => sum + (conv.unreadCount ?? 0),
        0
      ),
    [conversations]
  )

  if (!user) {
    return (
      <div className="flex flex-col gap-6">
        <SkeletonPageHeader />
        <SkeletonCard />
      </div>
    )
  }

  return (
    <AppShell
      unreadMessages={unreadMessages}
      onOpenSearch={() => setSearchOpen(true)}
      sidebarTopSlot={
        <DashboardWorkspaceSwitcher
          workspaces={workspaces}
          selectedId={selectedWorkspaceId}
          onSelect={setSelectedWorkspaceId}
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
        <DashboardUserMenu
          user={user}
          onSignOut={() => {
            logout().catch(() => undefined)
          }}
          signingOut={logoutMutation.isPending}
        />
      }
    >
      <React.Suspense fallback={null}>
        <GoogleLoginHandler />
      </React.Suspense>

      <motion.div
        variants={staggerContainerVariants}
        initial="hidden"
        animate="visible"
        className="flex flex-col gap-6"
      >
        {!user.emailVerified ? (
          <motion.div variants={fadeUpVariants}>
            <UnverifiedEmailBanner email={user.email} />
          </motion.div>
        ) : null}

        {/* Centerpiece Hero */}
        <motion.div variants={fadeUpVariants}>
          <DashboardHero
            firstName={user.firstName}
            todayMeetingsCount={todayData?.count ?? 0}
            pendingInvitesCount={pendingInvites.length}
            unreadNotificationsCount={unreadNotifications}
            onCreateMeeting={() => setInstantOpen(true)}
            onJoinMeeting={() => setJoinOpen(true)}
          />
        </motion.div>

        {/* Refined 3-slot Meeting Command Strip */}
        <motion.div variants={fadeUpVariants}>
          <MeetingCommandStrip
            onStartInstant={() => setInstantOpen(true)}
            onSchedule={() => setScheduleOpen(true)}
            onJoinWithCode={() => setJoinOpen(true)}
          />
        </motion.div>

        {/* Main Asymmetric 8 / 4 Content Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <motion.div
            variants={fadeUpVariants}
            className="flex flex-col gap-6 lg:col-span-8"
          >
            <UpcomingMeetingsPanel onSchedule={() => setScheduleOpen(true)} />
            <ActivityFeedPanel currentUserId={user.id} />
          </motion.div>

          <motion.div
            variants={fadeUpVariants}
            className="flex flex-col gap-6 lg:col-span-4"
          >
            <PersonalRoomCard user={user} />
            <WorkspacePulseCard
              workspaces={workspaces}
              selectedId={selectedWorkspaceId}
              isLoading={workspacesLoading}
            />
          </motion.div>
        </div>
      </motion.div>

      {/* Command-Palette Global Search & Accessible Radix Meeting Dialogs */}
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
      <JoinMeetingModal open={joinOpen} onOpenChange={setJoinOpen} />
    </AppShell>
  )
}

export default function DashboardPage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
          <SkeletonPageHeader />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        </div>
      }
    >
      <AuthGuard>
        <DashboardContent />
      </AuthGuard>
    </React.Suspense>
  )
}
