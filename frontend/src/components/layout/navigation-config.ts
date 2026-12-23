import type { LucideIcon } from 'lucide-react'
import {
  LayoutDashboard,
  Video,
  Layers,
  MessageSquare,
  Bell,
  UserCircle2,
  Settings,
} from 'lucide-react'

export interface NavItem {
  label: string
  href: string
  icon: LucideIcon
  badgeKey?: 'unreadMessages'
}

/**
 * Single source of truth for authenticated navigation.
 * Note: Cloud meeting recording is not supported in the current version.
 */
export const PRIMARY_NAV_ITEMS: readonly NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Meetings', href: '/meetings', icon: Video },
  { label: 'Workspaces', href: '/workspaces', icon: Layers },
  {
    label: 'Messages',
    href: '/messages',
    icon: MessageSquare,
    badgeKey: 'unreadMessages',
  },
]

export const SECONDARY_NAV_ITEMS: readonly NavItem[] = [
  { label: 'Notifications', href: '/notifications', icon: Bell },
  { label: 'Profile', href: '/profile', icon: UserCircle2 },
  { label: 'Settings', href: '/settings', icon: Settings },
]

export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === '/dashboard') {
    return pathname === '/dashboard'
  }
  return pathname === href || pathname.startsWith(`${href}/`)
}

export interface BreadcrumbItem {
  label: string
  href: string
}

const SEGMENT_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  meetings: 'Meetings',
  workspaces: 'Workspaces',
  messages: 'Messages',
  notifications: 'Notifications',
  profile: 'Profile',
  settings: 'Settings',
  invitations: 'Invitations',
  room: 'Room',
}

/**
 * Derives clean, route-accurate breadcrumbs from the active pathname.
 */
export function buildBreadcrumbs(pathname: string): BreadcrumbItem[] {
  const segments = pathname.split('/').filter(Boolean)
  if (segments.length === 0) {
    return [{ label: 'Home', href: '/' }]
  }

  const crumbs: BreadcrumbItem[] = []
  let acc = ''

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]
    acc += `/${seg}`

    const known = SEGMENT_LABELS[seg]
    const looksLikeId = /^[0-9a-f-]{8,}$/i.test(seg) || seg.length > 20
    const label = known ?? (looksLikeId ? 'Details' : seg.charAt(0).toUpperCase() + seg.slice(1))

    crumbs.push({ label, href: acc })
  }

  return crumbs
}
