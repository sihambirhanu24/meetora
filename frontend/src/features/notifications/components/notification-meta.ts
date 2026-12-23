import type { LucideIcon } from 'lucide-react'
import {
  Bell,
  Calendar,
  CalendarX2,
  Clock,
  MessageSquare,
  ShieldAlert,
  UserPlus,
  Users,
} from 'lucide-react'

export interface NotificationVisualMeta {
  icon: LucideIcon
  toneClass: string
  category: 'meetings' | 'workspaces' | 'security' | 'general'
}

export function getNotificationVisualMeta(type: string): NotificationVisualMeta {
  switch (type) {
    case 'meeting_invitation':
      return {
        icon: Calendar,
        toneClass: 'bg-info-soft text-info border-info/20',
        category: 'meetings',
      }
    case 'meeting_reminder':
    case 'meeting_starting':
      return {
        icon: Clock,
        toneClass: 'bg-warning-soft text-warning border-warning/25',
        category: 'meetings',
      }
    case 'meeting_cancelled':
      return {
        icon: CalendarX2,
        toneClass: 'bg-danger-soft text-danger border-danger/20',
        category: 'meetings',
      }
    case 'workspace_invitation':
      return {
        icon: Users,
        toneClass: 'bg-accent-soft text-primary border-primary/20',
        category: 'workspaces',
      }
    case 'workspace_member_joined':
      return {
        icon: UserPlus,
        toneClass: 'bg-success-soft text-success border-success/20',
        category: 'workspaces',
      }
    case 'security_alert':
      return {
        icon: ShieldAlert,
        toneClass: 'bg-danger-soft text-danger border-danger/25',
        category: 'security',
      }
    case 'message_mention':
      return {
        icon: MessageSquare,
        toneClass: 'bg-accent-soft text-accent border-accent/20',
        category: 'general',
      }
    default:
      return {
        icon: Bell,
        toneClass: 'bg-surface-muted text-ink-secondary border-subtle',
        category: 'general',
      }
  }
}
