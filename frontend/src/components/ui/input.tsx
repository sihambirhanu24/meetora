import * as React from 'react'
import { AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { Label } from './label'

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  hint?: string
  error?: string
  leftIcon?: React.ReactNode
  rightSlot?: React.ReactNode
  containerClassName?: string
}

/**
 * Accessible form input primitive with automatic id/htmlFor/aria-describedby wiring.
 */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      containerClassName,
      type = 'text',
      id,
      label,
      hint,
      error,
      required,
      leftIcon,
      rightSlot,
      'aria-describedby': ariaDescribedBy,
      ...props
    },
    ref
  ) => {
    const generatedId = React.useId()
    const inputId = id ?? generatedId
    const hintId = hint ? `${inputId}-hint` : undefined
    const errorId = error ? `${inputId}-error` : undefined
    const describedBy =
      [ariaDescribedBy, errorId, hintId].filter(Boolean).join(' ') || undefined

    return (
      <div className={cn('flex w-full flex-col gap-1.5', containerClassName)}>
        {label ? (
          <Label htmlFor={inputId} requiredMark={required}>
            {label}
          </Label>
        ) : null}
        <div className="relative flex items-center">
          {leftIcon ? (
            <span
              className="pointer-events-none absolute left-3 inline-flex items-center text-ink-muted [&_svg]:size-4"
              aria-hidden="true"
            >
              {leftIcon}
            </span>
          ) : null}
          <input
            ref={ref}
            id={inputId}
            type={type}
            required={required}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className={cn(
              'flex h-10 w-full rounded-lg border bg-surface px-3 text-sm text-ink-primary shadow-xs',
              'placeholder:text-ink-muted',
              'transition-[border-color,box-shadow,background-color,transform] duration-150 ease-out',
              'hover:border-strong hover:shadow-sm',
              'focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:shadow-glow',
              'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-60',
              error
                ? 'border-danger hover:border-danger focus-visible:border-danger focus-visible:ring-danger/25'
                : 'border-subtle',
              leftIcon && 'pl-9',
              rightSlot && 'pr-10',
              className
            )}
            {...props}
          />
          {rightSlot ? (
            <span className="absolute right-2 inline-flex items-center">
              {rightSlot}
            </span>
          ) : null}
        </div>
        {error ? (
          <p
            id={errorId}
            role="alert"
            className="flex items-center gap-1.5 text-xs font-medium text-danger-foreground"
          >
            <AlertCircle className="size-3.5 shrink-0 text-danger" aria-hidden="true" />
            <span>{error}</span>
          </p>
        ) : hint ? (
          <p id={hintId} className="text-xs text-ink-muted">
            {hint}
          </p>
        ) : null}
      </div>
    )
  }
)

Input.displayName = 'Input'
