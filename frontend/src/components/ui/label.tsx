'use client'

import * as React from 'react'
import * as LabelPrimitive from '@radix-ui/react-label'
import { cn } from '@/lib/utils/cn'

export const Label = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root> & {
    requiredMark?: boolean
  }
>(({ className, requiredMark, children, ...props }, ref) => (
  <LabelPrimitive.Root
    ref={ref}
    className={cn(
      'text-sm font-medium leading-none text-ink-primary peer-disabled:cursor-not-allowed peer-disabled:opacity-60',
      className
    )}
    {...props}
  >
    {children}
    {requiredMark ? (
      <span className="ml-0.5 text-danger" aria-hidden="true">
        *
      </span>
    ) : null}
  </LabelPrimitive.Root>
))

Label.displayName = LabelPrimitive.Root.displayName
