import * as React from 'react'
import { cn } from '@/lib/utils/cn'

export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn('skeleton-shimmer rounded-lg', className)}
      {...props}
    />
  )
}

export function SkeletonText({
  lines = 3,
  className,
}: {
  lines?: number
  className?: string
}) {
  return (
    <div className={cn('flex flex-col gap-2', className)} aria-hidden="true">
      {Array.from({ length: lines }).map((_, idx) => (
        <Skeleton
          key={idx}
          className={cn('h-3.5', idx === lines - 1 ? 'w-2/3' : 'w-full')}
        />
      ))}
    </div>
  )
}

export function SkeletonAvatar({
  size = 'md',
}: {
  size?: 'sm' | 'md' | 'lg'
}) {
  const dims =
    size === 'sm' ? 'size-8' : size === 'lg' ? 'size-11' : 'size-9'
  return <Skeleton className={cn('shrink-0 rounded-full', dims)} />
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div
      role="status"
      aria-label="Loading content"
      className={cn(
        'flex flex-col gap-4 rounded-xl border border-subtle bg-surface p-5 sm:p-6',
        className
      )}
    >
      <div className="flex items-center gap-3">
        <SkeletonAvatar />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      </div>
      <SkeletonText lines={2} />
      <span className="sr-only">Loading...</span>
    </div>
  )
}

export function SkeletonMeetingRow() {
  return (
    <div
      role="status"
      aria-label="Loading meeting"
      className="flex items-center justify-between gap-4 rounded-xl border border-subtle bg-surface p-4"
    >
      <div className="flex items-center gap-3.5 min-w-0 flex-1">
        <Skeleton className="size-10 shrink-0 rounded-lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Skeleton className="h-4 w-48 max-w-full" />
          <Skeleton className="h-3 w-32 max-w-full" />
        </div>
      </div>
      <Skeleton className="h-8 w-20 shrink-0 rounded-lg" />
      <span className="sr-only">Loading meeting...</span>
    </div>
  )
}

export function SkeletonPageHeader() {
  return (
    <div
      role="status"
      aria-label="Loading page header"
      className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className="flex items-center gap-2">
        <Skeleton className="h-10 w-28 rounded-lg" />
        <Skeleton className="h-10 w-36 rounded-lg" />
      </div>
      <span className="sr-only">Loading header...</span>
    </div>
  )
}
