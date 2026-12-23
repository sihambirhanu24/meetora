import * as React from 'react'
import { cn } from '@/lib/utils/cn'

export interface BrandLogoProps {
  collapsed?: boolean
  inverted?: boolean
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const iconDims = {
  sm: 'size-7 rounded-lg',
  md: 'size-8 rounded-lg',
  lg: 'size-9 rounded-xl',
} as const

/**
 * Refined geometric Meetora brand mark & wordmark.
 * Server-component compatible; adapts cleanly across light, dark, and navy panels.
 */
export function BrandLogo({
  collapsed = false,
  inverted = false,
  size = 'md',
  className,
}: BrandLogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <span
        aria-hidden="true"
        className={cn(
          'relative inline-flex shrink-0 items-center justify-center bg-[linear-gradient(135deg,#1A3D63_0%,#4A7FA7_100%)] text-[#F6FAFD] ring-1 ring-[#B3CFE5]/35 shadow-sm',
          iconDims[size]
        )}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="size-[60%]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M4 17.5V7.5L10 13.5L14 9.5V17.5"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="18.2" cy="8.2" r="2.2" fill="currentColor" />
        </svg>
      </span>
      {!collapsed ? (
        <span
          className={cn(
            'font-semibold tracking-[-0.025em]',
            size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-[17px]',
            inverted ? 'text-white' : 'text-ink-primary'
          )}
        >
          Meetora
        </span>
      ) : null}
    </span>
  )
}
