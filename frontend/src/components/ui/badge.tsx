import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils/cn'

export const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-micro whitespace-nowrap transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-surface-muted text-ink-secondary border border-subtle',
        primary: 'bg-accent-soft text-accent-soft-foreground border border-primary/15',
        accent: 'bg-accent-soft text-accent border border-accent/20',
        success: 'bg-success-soft text-success-foreground border border-success/20',
        warning: 'bg-warning-soft text-warning-foreground border border-warning/25',
        danger: 'bg-danger-soft text-danger-foreground border border-danger/20',
        info: 'bg-info-soft text-info-foreground border border-info/20',
        outline: 'bg-transparent text-ink-secondary border border-strong',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  dot?: boolean
  pulse?: boolean
}

export function Badge({
  className,
  variant,
  dot = false,
  pulse = false,
  children,
  ...props
}: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {dot ? (
        <span
          aria-hidden="true"
          className={cn(
            'size-1.5 rounded-full bg-current',
            pulse && 'animate-pulse-soft'
          )}
        />
      ) : null}
      {children}
    </span>
  )
}

export function AccountStatusBadge({ status }: { status?: string | null }) {
  switch (status?.toUpperCase()) {
    case 'ACTIVE':
      return <Badge variant="success" dot>Active</Badge>
    case 'UNVERIFIED':
      return <Badge variant="warning" dot>Unverified</Badge>
    case 'SUSPENDED':
      return <Badge variant="danger" dot>Suspended</Badge>
    case 'DISABLED':
      return <Badge variant="default" dot>Disabled</Badge>
    default:
      return <Badge variant="default">Unknown</Badge>
  }
}

export function MeetingStatusBadge({ status }: { status?: string | null }) {
  switch (status?.toLowerCase()) {
    case 'in_progress':
    case 'live':
      return <Badge variant="danger" dot pulse>Live</Badge>
    case 'scheduled':
      return <Badge variant="info" dot>Scheduled</Badge>
    case 'completed':
      return <Badge variant="success">Completed</Badge>
    case 'cancelled':
      return <Badge variant="default">Cancelled</Badge>
    default:
      return <Badge variant="default">{status || 'Scheduled'}</Badge>
  }
}

export function RoleBadge({ role }: { role?: string | null }) {
  switch (role?.toLowerCase()) {
    case 'owner':
      return <Badge variant="primary">Owner</Badge>
    case 'admin':
      return <Badge variant="accent">Admin</Badge>
    case 'member':
      return <Badge variant="default">Member</Badge>
    case 'host':
      return <Badge variant="primary">Host</Badge>
    default:
      return <Badge variant="outline">{role || 'Participant'}</Badge>
  }
}
