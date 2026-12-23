'use client'

import * as React from 'react'
import { motion } from 'framer-motion'
import { CalendarDays, Link2, Plus, Sparkles, Bell } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MOTION_EASE } from '@/lib/motion'

export interface DashboardHeroProps {
  firstName?: string | null
  todayMeetingsCount: number
  pendingInvitesCount: number
  unreadNotificationsCount: number
  onCreateMeeting: () => void
  onJoinMeeting: () => void
}

function getGreeting(hour: number): string {
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

export function DashboardHero({
  firstName,
  todayMeetingsCount,
  pendingInvitesCount,
  unreadNotificationsCount,
  onCreateMeeting,
  onJoinMeeting,
}: DashboardHeroProps) {
  const [dateInfo, setDateInfo] = React.useState<{
    greeting: string
    formattedDate: string
  }>({
    greeting: 'Welcome back',
    formattedDate: '',
  })

  React.useEffect(() => {
    const now = new Date()
    setDateInfo({
      greeting: getGreeting(now.getHours()),
      formattedDate: new Intl.DateTimeFormat(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }).format(now),
    })
  }, [])

  const displayName = firstName?.trim() || 'there'

  return (
    <section
      aria-labelledby="dashboard-hero-heading"
      className="relative overflow-hidden rounded-2xl border border-[#B3CFE5]/20 surface-navy-hero px-6 py-7 text-[#F6FAFD] shadow-lg sm:px-8 sm:py-9 lg:px-10 lg:py-10"
    >
      {/* Official Midnight Navy -> Deep Blue -> Ocean / Ice illumination */}
      <motion.div
        aria-hidden="true"
        animate={{ opacity: [0.38, 0.62, 0.38], scale: [1, 1.06, 1] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#4A7FA7]/35 blur-[84px]"
      />
      <motion.div
        aria-hidden="true"
        animate={{ opacity: [0.22, 0.4, 0.22], scale: [1, 1.08, 1] }}
        transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut', delay: 1.5 }}
        className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-[#B3CFE5]/25 blur-[90px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(179,207,229,0.12)_1px,transparent_1px)] [background-size:22px_22px] opacity-35"
      />

      <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium text-[#B3CFE5]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B3CFE5]/25 bg-[#F6FAFD]/10 px-3 py-1 backdrop-blur-sm">
              <Sparkles className="size-3.5 text-[#B3CFE5]" aria-hidden="true" />
              {dateInfo.formattedDate || 'Meetora Workspace'}
            </span>
            {todayMeetingsCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B3CFE5]/20 bg-[#1A3D63]/60 px-3 py-1 tabular-nums text-[#F6FAFD]">
                <CalendarDays className="size-3.5 text-[#B3CFE5]" aria-hidden="true" />
                {todayMeetingsCount} today
              </span>
            ) : null}
            {pendingInvitesCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-amber-400/15 px-3 py-1 tabular-nums text-amber-200">
                {pendingInvitesCount} pending invite
                {pendingInvitesCount === 1 ? '' : 's'}
              </span>
            ) : null}
            {unreadNotificationsCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B3CFE5]/30 bg-[#4A7FA7]/30 px-3 py-1 tabular-nums text-[#F6FAFD]">
                <Bell className="size-3 text-[#B3CFE5]" aria-hidden="true" />
                {unreadNotificationsCount} unread
              </span>
            ) : null}
          </div>

          <motion.h1
            id="dashboard-hero-heading"
            initial={{ opacity: 0.92, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: MOTION_EASE }}
            className="mt-4 text-3xl font-bold tracking-[-0.03em] text-[#F6FAFD] sm:text-4xl lg:text-[2.65rem] lg:leading-[1.1]"
          >
            {dateInfo.greeting},{' '}
            <span className="bg-gradient-to-r from-[#B3CFE5] via-[#F6FAFD] to-[#B3CFE5] bg-clip-text text-transparent">
              {displayName}.
            </span>
          </motion.h1>

          <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-[#B3CFE5]/90 sm:text-[15px]">
            Your space for meaningful conversations and better collaboration.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center lg:shrink-0">
          <Button
            type="button"
            size="lg"
            onClick={onCreateMeeting}
            className="bg-[#F6FAFD] text-[#0A1931] shadow-md hover:bg-[#B3CFE5] focus-visible:ring-[#B3CFE5]/60"
          >
            <Plus className="size-4" aria-hidden="true" />
            Create meeting
          </Button>
          <Button
            type="button"
            size="lg"
            variant="ghost"
            onClick={onJoinMeeting}
            className="border border-[#B3CFE5]/30 bg-[#1A3D63]/55 text-[#F6FAFD] backdrop-blur-sm hover:border-[#B3CFE5]/55 hover:bg-[#4A7FA7]/45 hover:text-[#F6FAFD] focus-visible:ring-[#B3CFE5]/60"
          >
            <Link2 className="size-4" aria-hidden="true" />
            Join meeting
          </Button>
        </div>
      </div>
    </section>
  )
}
