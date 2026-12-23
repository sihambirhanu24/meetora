import * as React from 'react'
import { cn } from '@/lib/utils/cn'

export interface EmptyStateProps {
  icon?: React.ReactNode
  title: string
  description: string
  action?: React.ReactNode
  secondaryAction?: React.ReactNode
  compact?: boolean
  className?: string
}

/**
 * Calm Precision empty state with icon medallion, clear headline,
 * concise explanation, and single primary action.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  compact = false,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-strong bg-surface/60 text-center',
        compact ? 'px-5 py-8' : 'px-6 py-14',
        className
      )}
    >
      {icon ? (
        <div
          aria-hidden="true"
          className={cn(
            'mb-4 flex items-center justify-center rounded-2xl border border-subtle bg-accent-soft text-primary shadow-xs',
            compact ? 'size-11 [&_svg]:size-5' : 'size-14 [&_svg]:size-6'
          )}
        >
          {icon}
        </div>
      ) : null}
      <h3 className={cn('font-semibold text-ink-primary', compact ? 'text-sm' : 'text-base')}>
        {title}
      </h3>
      <p
        className={cn(
          'mt-1.5 max-w-sm text-ink-secondary',
          compact ? 'text-xs' : 'text-sm leading-relaxed'
        )}
      >
        {description}
      </p>
      {action || secondaryAction ? (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          {action}
          {secondaryAction}
        </div>
      ) : null}
    </div>
  )
}
