'use client'

import * as React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { motion } from 'framer-motion'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { TRANSITION_SPRING } from '@/lib/motion'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { BrandLogo } from './brand-logo'
import {
  PRIMARY_NAV_ITEMS,
  SECONDARY_NAV_ITEMS,
  isNavItemActive,
  type NavItem,
} from './navigation-config'
import { useSidebar } from './sidebar-context'

export interface AppSidebarProps {
  unreadMessages?: number
  topSlot?: React.ReactNode
  footerSlot?: React.ReactNode
}

function SidebarLink({
  item,
  active,
  collapsed,
  badgeCount,
}: {
  item: NavItem
  active: boolean
  collapsed: boolean
  badgeCount?: number
}) {
  const Icon = item.icon

  const linkEl = (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium',
        'transition-[color,background-color,transform] duration-150',
        'hover:translate-x-0.5',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice/60',
        collapsed && 'justify-center px-0',
        active
          ? 'text-cloud'
          : 'text-ice/80 hover:bg-white/[0.08] hover:text-cloud'
      )}
    >
      {active ? (
        <motion.span
          layoutId="sidebar-active-pill"
          transition={TRANSITION_SPRING}
          aria-hidden="true"
          className="absolute inset-0 rounded-lg border border-ice/25 bg-[linear-gradient(135deg,rgba(74,127,167,0.42)_0%,rgba(26,61,99,0.72)_100%)] shadow-xs"
        />
      ) : null}
      <Icon
        aria-hidden="true"
        className={cn(
          'relative z-10 size-[18px] shrink-0 transition-colors',
          active ? 'text-ice' : 'text-ice/65 group-hover:text-cloud'
        )}
      />
      {!collapsed ? (
        <span className="relative z-10 truncate">{item.label}</span>
      ) : null}
      {!collapsed && badgeCount && badgeCount > 0 ? (
        <span
          aria-label={`${badgeCount} unread`}
          className="relative z-10 ml-auto inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-ocean px-1.5 text-[11px] font-semibold text-cloud tabular-nums"
        >
          {badgeCount > 99 ? '99+' : badgeCount}
        </span>
      ) : null}
      {collapsed && badgeCount && badgeCount > 0 ? (
        <span
          aria-label={`${badgeCount} unread`}
          className="absolute right-2 top-2 z-10 size-2 rounded-full bg-ice ring-2 ring-midnight"
        />
      ) : null}
    </Link>
  )

  return (
    <SimpleTooltip label={item.label} side="right" disabled={!collapsed}>
      {linkEl}
    </SimpleTooltip>
  )
}

export function AppSidebar({
  unreadMessages = 0,
  topSlot,
  footerSlot,
}: AppSidebarProps) {
  const pathname = usePathname()
  const { collapsed, toggleCollapsed } = useSidebar()

  return (
    <aside
      aria-label="Primary navigation"
      className={cn(
        'fixed inset-y-0 left-0 z-30 hidden lg:flex flex-col border-r border-ice/15 surface-nav-rail text-cloud shadow-lg',
        'transition-[width] duration-200 ease-out',
        collapsed ? 'w-[var(--sidebar-width-collapsed)]' : 'w-[var(--sidebar-width)]'
      )}
    >
      {/* Brand header */}
      <div
        className={cn(
          'flex h-[var(--header-height)] shrink-0 items-center border-b border-ice/10',
          collapsed ? 'justify-center px-2' : 'justify-between px-4'
        )}
      >
        <Link
          href="/dashboard"
          aria-label="Meetora home"
          className="inline-flex items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice/50"
        >
          <BrandLogo collapsed={collapsed} inverted />
        </Link>
        {!collapsed ? (
          <SimpleTooltip label="Collapse sidebar" side="right">
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label="Collapse sidebar"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ice/70 transition-colors hover:bg-white/[0.08] hover:text-cloud focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice/50"
            >
              <PanelLeftClose className="size-4" aria-hidden="true" />
            </button>
          </SimpleTooltip>
        ) : null}
      </div>

      {/* Optional workspace switcher slot */}
      {topSlot ? (
        <div
          className={cn(
            'shrink-0 border-b border-ice/10 py-2.5',
            collapsed ? 'px-2' : 'px-3'
          )}
        >
          {topSlot}
        </div>
      ) : null}

      {/* Navigation lists */}
      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4 scrollbar-thin">
        <div className="flex flex-col gap-1">
          {PRIMARY_NAV_ITEMS.map((item) => (
            <SidebarLink
              key={item.href}
              item={item}
              active={isNavItemActive(pathname, item.href)}
              collapsed={collapsed}
              badgeCount={item.badgeKey === 'unreadMessages' ? unreadMessages : undefined}
            />
          ))}
        </div>

        <div className="my-3 h-px bg-ice/15" role="separator" />

        <div className="flex flex-col gap-1">
          {SECONDARY_NAV_ITEMS.map((item) => (
            <SidebarLink
              key={item.href}
              item={item}
              active={isNavItemActive(pathname, item.href)}
              collapsed={collapsed}
            />
          ))}
        </div>
      </nav>

      {/* Expand button (collapsed mode) & optional user footer */}
      <div className="flex flex-col gap-2 border-t border-ice/10 p-3">
        {collapsed ? (
          <SimpleTooltip label="Expand sidebar" side="right">
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label="Expand sidebar"
              className="mx-auto inline-flex h-9 w-9 items-center justify-center rounded-lg text-ice/70 transition-colors hover:bg-white/[0.08] hover:text-cloud focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice/50"
            >
              <PanelLeftOpen className="size-4" aria-hidden="true" />
            </button>
          </SimpleTooltip>
        ) : null}
        {footerSlot}
      </div>
    </aside>
  )
}
