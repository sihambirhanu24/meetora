'use client'

import * as React from 'react'
import { cn } from '@/lib/utils/cn'
import { SidebarProvider, useSidebar } from './sidebar-context'
import { AppSidebar } from './app-sidebar'
import { AppHeader } from './app-header'
import { MobileNav } from './mobile-nav'

export interface AppShellProps {
  children: React.ReactNode
  unreadMessages?: number
  onOpenSearch?: () => void
  quickActionsSlot?: React.ReactNode
  notificationSlot?: React.ReactNode
  userMenuSlot?: React.ReactNode
  sidebarTopSlot?: React.ReactNode
  sidebarFooterSlot?: React.ReactNode
  fullBleed?: boolean
}

function AppShellInner({
  children,
  unreadMessages,
  onOpenSearch,
  quickActionsSlot,
  notificationSlot,
  userMenuSlot,
  sidebarTopSlot,
  sidebarFooterSlot,
  fullBleed = false,
}: AppShellProps) {
  const { collapsed } = useSidebar()

  return (
    <div className="h-screen overflow-hidden bg-canvas text-ink-primary">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-lg"
      >
        Skip to main content
      </a>

      <AppSidebar
        unreadMessages={unreadMessages}
        topSlot={sidebarTopSlot}
        footerSlot={sidebarFooterSlot}
      />
      <MobileNav
        unreadMessages={unreadMessages}
        topSlot={sidebarTopSlot}
        footerSlot={sidebarFooterSlot}
      />

      <div
        className={cn(
          'flex h-screen flex-col transition-[padding-left] duration-200 ease-out',
          collapsed
            ? 'lg:pl-[var(--sidebar-width-collapsed)]'
            : 'lg:pl-[var(--sidebar-width)]'
        )}
      >
        <AppHeader
          onOpenSearch={onOpenSearch}
          quickActionsSlot={quickActionsSlot}
          notificationSlot={notificationSlot}
          userMenuSlot={userMenuSlot}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className={cn(
            'relative flex-1 min-h-0 focus:outline-none',
            fullBleed
              ? 'overflow-hidden'
              : 'mx-auto w-full max-w-[1440px] overflow-y-auto px-4 py-6 sm:px-6 lg:px-8'
          )}
        >
          {children}
        </main>
      </div>
    </div>
  )
}

/**
 * Unified responsive authenticated application shell (Calm Precision).
 */
export function AppShell(props: AppShellProps) {
  return (
    <SidebarProvider>
      <AppShellInner {...props} />
    </SidebarProvider>
  )
}
