'use client'

import * as React from 'react'
import { useTheme } from 'next-themes'
import { Monitor, Moon, Sun } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { Button } from './button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './dropdown-menu'

const THEME_OPTIONS = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
] as const

/**
 * Compact header theme switcher dropdown supporting Light / Dark / System (D6).
 * Uses a mounted guard to prevent SSR/CSR hydration mismatches.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme, resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = React.useState(false)

  React.useEffect(() => {
    setMounted(true)
  }, [])

  const activeIcon =
    !mounted ? (
      <Sun className="size-4 opacity-0" aria-hidden="true" />
    ) : resolvedTheme === 'dark' ? (
      <Moon className="size-4" aria-hidden="true" />
    ) : (
      <Sun className="size-4" aria-hidden="true" />
    )

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Toggle color theme"
          className={cn('text-ink-secondary hover:text-ink-primary', className)}
        >
          {activeIcon}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[9.5rem]">
        {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
          const selected = mounted && theme === value
          return (
            <DropdownMenuItem
              key={value}
              onClick={() => setTheme(value)}
              className={cn(
                selected && 'bg-accent-soft font-medium text-accent-soft-foreground'
              )}
            >
              <Icon aria-hidden="true" />
              <span>{label}</span>
              {selected ? (
                <span className="ml-auto size-1.5 rounded-full bg-primary" aria-hidden="true" />
              ) : null}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * Segmented Light / Dark / System theme selector for Settings pages.
 */
export function ThemeSelector({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = React.useState(false)

  React.useEffect(() => {
    setMounted(true)
  }, [])

  return (
    <div
      role="radiogroup"
      aria-label="Color theme preference"
      className={cn(
        'inline-flex items-center gap-1 rounded-xl border border-subtle bg-surface-muted p-1',
        className
      )}
    >
      {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
        const selected = mounted && theme === value
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => setTheme(value)}
            className={cn(
              'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-all duration-150',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
              selected
                ? 'bg-surface text-ink-primary shadow-xs'
                : 'text-ink-secondary hover:text-ink-primary'
            )}
          >
            <Icon className="size-3.5" aria-hidden="true" />
            <span>{label}</span>
          </button>
        )
      })}
    </div>
  )
}
