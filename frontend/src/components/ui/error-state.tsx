import * as React from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { Button } from './button'

export interface ErrorStateProps {
  title?: string
  description?: string
  errorCode?: string
  onRetry?: () => void
  action?: React.ReactNode
  compact?: boolean
  className?: string
}

/**
 * Accessible error state panel (`role="alert"`) with optional safe error code & retry.
 */
export function ErrorState({
  title = 'Something went wrong',
  description = 'We could not load this content right now. Please try again.',
  errorCode,
  onRetry,
  action,
  compact = false,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-danger/25 bg-danger-soft/50 text-center',
        compact ? 'px-5 py-7' : 'px-6 py-12',
        className
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          'mb-3.5 flex items-center justify-center rounded-2xl border border-danger/20 bg-surface text-danger shadow-xs',
          compact ? 'size-10 [&_svg]:size-5' : 'size-12 [&_svg]:size-6'
        )}
      >
        <AlertTriangle />
      </div>
      <h3 className={cn('font-semibold text-ink-primary', compact ? 'text-sm' : 'text-base')}>
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-sm text-ink-secondary leading-relaxed">
        {description}
      </p>
      {errorCode ? (
        <span className="mt-2.5 rounded-full border border-danger/20 bg-surface px-2.5 py-0.5 font-mono text-[11px] font-medium text-danger-foreground">
          {errorCode}
        </span>
      ) : null}
      {onRetry || action ? (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          {onRetry ? (
            <Button variant="secondary" size="sm" onClick={onRetry}>
              <RotateCcw />
              Try again
            </Button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  )
}

export function InlineErrorBanner({
  message,
  action,
  className,
}: {
  message: string
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger-foreground',
        className
      )}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <AlertTriangle className="size-4 shrink-0 text-danger" aria-hidden="true" />
        <span className="leading-snug">{message}</span>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}
