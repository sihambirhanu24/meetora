'use client'

import * as React from 'react'
import * as TooltipPrimitive from '@radix-ui/react-tooltip'
import { cn } from '@/lib/utils/cn'

export const TooltipProvider = TooltipPrimitive.Provider
export const Tooltip = TooltipPrimitive.Root
export const TooltipTrigger = TooltipPrimitive.Trigger

export const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 6, ...props }, ref) => (
  <TooltipPrimitive.Portal>
    <TooltipPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      className={cn(
        'z-50 overflow-hidden rounded-lg bg-navy px-2.5 py-1.5 text-xs font-medium text-white shadow-md',
        'dark:border dark:border-strong dark:bg-surface-elevated dark:text-ink-primary',
        'animate-radix-pop-in data-[state=closed]:animate-radix-pop-out',
        className
      )}
      {...props}
    />
  </TooltipPrimitive.Portal>
))
TooltipContent.displayName = TooltipPrimitive.Content.displayName

/**
 * Shorthand tooltip wrapper for icon buttons and collapsed sidebar items.
 */
export function SimpleTooltip({
  label,
  side = 'top',
  disabled = false,
  children,
}: {
  label: string
  side?: 'top' | 'right' | 'bottom' | 'left'
  disabled?: boolean
  children: React.ReactElement
}) {
  if (disabled) return children

  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  )
}
