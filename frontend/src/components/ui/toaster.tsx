'use client'

import { useTheme } from 'next-themes'
import { Toaster as SonnerToaster, toast } from 'sonner'

export { toast }

/**
 * Calm Precision toast notification container backed by semantic CSS tokens.
 * Replaces native alert() and uncleaned inline setTimeout banners.
 */
export function Toaster() {
  const { resolvedTheme } = useTheme()

  return (
    <SonnerToaster
      theme={resolvedTheme === 'dark' ? 'dark' : 'light'}
      position="bottom-right"
      closeButton
      richColors={false}
      toastOptions={{
        duration: 4200,
        classNames: {
          toast:
            'group flex items-start gap-3 rounded-xl border border-subtle bg-surface-elevated p-4 text-ink-primary shadow-lg font-sans',
          title: 'text-sm font-semibold text-ink-primary',
          description: 'text-xs text-ink-secondary leading-relaxed',
          actionButton:
            'rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary-hover transition-colors',
          cancelButton:
            'rounded-md bg-surface-muted px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink-primary transition-colors',
          closeButton:
            'border border-subtle bg-surface text-ink-muted hover:text-ink-primary hover:bg-surface-muted',
          success: 'border-success/30 [&_[data-icon]]:text-success',
          error: 'border-danger/30 [&_[data-icon]]:text-danger',
          warning: 'border-warning/35 [&_[data-icon]]:text-warning',
          info: 'border-info/30 [&_[data-icon]]:text-info',
        },
      }}
    />
  )
}
