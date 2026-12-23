import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

export const buttonVariants = cva(
  [
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg',
    'text-sm font-medium select-none',
    'transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out',
    'active:scale-[0.985] disabled:pointer-events-none disabled:opacity-50',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
    '[&_svg]:pointer-events-none [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        primary:
        'bg-primary text-primary-foreground shadow-xs hover:-translate-y-px hover:bg-primary-hover hover:shadow-md',
        secondary:
        'bg-surface text-ink-primary border border-subtle shadow-xs hover:-translate-y-px hover:bg-surface-muted hover:border-strong hover:shadow-sm',
        outline:
        'bg-transparent text-ink-primary border border-strong hover:-translate-y-px hover:bg-surface-muted hover:shadow-xs',
        ghost:
        'bg-transparent text-ink-secondary hover:-translate-y-px hover:bg-surface-muted hover:text-ink-primary',
        destructive:
        'bg-danger text-white shadow-xs hover:-translate-y-px hover:bg-danger-hover hover:shadow-md focus-visible:ring-danger/40',
        'destructive-soft':
        'bg-danger-soft text-danger-foreground hover:-translate-y-px hover:bg-danger hover:text-white focus-visible:ring-danger/40',
        link: 'h-auto p-0 text-primary underline-offset-4 hover:underline active:scale-100',
        accent:
        'bg-accent-gradient text-white shadow-xs hover:-translate-y-px hover:opacity-95 hover:shadow-glow',
      },
      size: {
        sm: 'h-8 px-3 text-xs rounded-md [&_svg]:size-3.5',
        md: 'h-10 px-4 text-sm [&_svg]:size-4',
        lg: 'h-11 px-5 text-sm font-semibold [&_svg]:size-4',
        icon: 'h-10 w-10 p-0 [&_svg]:size-4',
        'icon-sm': 'h-8 w-8 p-0 rounded-md [&_svg]:size-4',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  isLoading?: boolean
  loadingText?: string
}

/**
 * Core Meetora button primitive (server-component friendly).
 * Preserves width when `isLoading` is true by overlaying the spinner.
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      asChild = false,
      isLoading = false,
      loadingText,
      disabled,
      children,
      type = 'button',
      ...props
    },
    ref
  ) => {
    if (asChild) {
      return (
        <Slot
          ref={ref}
          className={cn(buttonVariants({ variant, size }), className)}
          {...props}
        >
          {children}
        </Slot>
      )
    }

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || isLoading}
        aria-busy={isLoading || undefined}
        className={cn(
          buttonVariants({ variant, size }),
          isLoading && 'relative cursor-wait',
          className
        )}
        {...props}
      >
        {isLoading ? (
          loadingText ? (
            <>
              <Loader2 className="animate-spin" aria-hidden="true" />
              <span>{loadingText}</span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-2 opacity-0">
                {children}
              </span>
              <span className="absolute inset-0 inline-flex items-center justify-center">
                <Loader2 className="animate-spin" aria-hidden="true" />
                <span className="sr-only">Loading</span>
              </span>
            </>
          )
        ) : (
          children
        )}
      </button>
    )
  }
)

Button.displayName = 'Button'
