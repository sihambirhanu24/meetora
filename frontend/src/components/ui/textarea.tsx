import * as React from 'react'
import { AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { Label } from './label'

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string
  hint?: string
  error?: string
  containerClassName?: string
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      className,
      containerClassName,
      id,
      label,
      hint,
      error,
      required,
      rows = 3,
      'aria-describedby': ariaDescribedBy,
      ...props
    },
    ref
  ) => {
    const generatedId = React.useId()
    const textareaId = id ?? generatedId
    const hintId = hint ? `${textareaId}-hint` : undefined
    const errorId = error ? `${textareaId}-error` : undefined
    const describedBy =
      [ariaDescribedBy, errorId, hintId].filter(Boolean).join(' ') || undefined

    return (
      <div className={cn('flex w-full flex-col gap-1.5', containerClassName)}>
        {label ? (
          <Label htmlFor={textareaId} requiredMark={required}>
            {label}
          </Label>
        ) : null}
        <textarea
          ref={ref}
          id={textareaId}
          rows={rows}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'flex min-h-[88px] w-full resize-y rounded-lg border bg-surface px-3 py-2.5 text-sm text-ink-primary shadow-xs',
            'placeholder:text-ink-muted',
            'transition-[border-color,box-shadow,background-color] duration-150 ease-out',
            'hover:border-strong',
            'focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25 focus-visible:ring-offset-0',
            'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-60',
            error
              ? 'border-danger hover:border-danger focus-visible:border-danger focus-visible:ring-danger/25'
              : 'border-subtle',
            className
          )}
          {...props}
        />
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

Textarea.displayName = 'Textarea'
