'use client'

import * as React from 'react'
import { useTheme } from 'next-themes'
import { Check, Monitor, Moon, Sun } from 'lucide-react'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { ThemeSelector } from '@/components/ui/theme-toggle'
import { cn } from '@/lib/utils/cn'

const THEME_CARDS = [
  {
    id: 'light',
    title: 'Light',
    description: 'Layered Ice Blue canvas with Deep Blue navigation.',
    icon: Sun,
    previewBg: 'bg-[#DDE9F4]',
    previewSurface: 'bg-[#F6FAFD] border-[#B3CFE5]',
    previewAccent: 'bg-[#4A7FA7]',
    previewLine: 'bg-[#1A3D63]/35',
  },
  {
    id: 'dark',
    title: 'Dark',
    description: 'Midnight Navy & Deep Blue — primary showcase.',
    icon: Moon,
    previewBg: 'bg-[#0A1931]',
    previewSurface: 'bg-[#1A3D63] border-[#4A7FA7]/50',
    previewAccent: 'bg-[#B3CFE5]',
    previewLine: 'bg-[#B3CFE5]/45',
  },
  {
    id: 'system',
    title: 'System',
    description: 'Matches your operating system setting.',
    icon: Monitor,
    previewBg: 'bg-gradient-to-r from-[#DDE9F4] from-50% to-[#0A1931] to-50%',
    previewSurface: 'bg-[#1A3D63]/85 border-[#B3CFE5]/45',
    previewAccent: 'bg-[#4A7FA7]',
    previewLine: 'bg-[#B3CFE5]/60',
  },
] as const

export function AppearanceSettingsPanel() {
  const { theme, resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = React.useState(false)

  React.useEffect(() => {
    setMounted(true)
  }, [])

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader>
          <CardTitle>Theme</CardTitle>
          <CardDescription>
            Choose how Meetora looks on this device. Your preference is saved
            automatically and respects your system setting when set to System.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ThemeSelector />
            {mounted ? (
              <span className="text-xs text-ink-muted">
                Currently displaying{' '}
                <span className="font-medium capitalize text-ink-primary">
                  {resolvedTheme || 'light'}
                </span>{' '}
                mode
              </span>
            ) : null}
          </div>

          <div
            role="radiogroup"
            aria-label="Theme preview options"
            className="grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            {THEME_CARDS.map((option) => {
              const Icon = option.icon
              const selected = mounted && theme === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setTheme(option.id)}
                  className={cn(
                    'group flex flex-col overflow-hidden rounded-xl border text-left transition-all duration-150',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                    selected
                      ? 'border-primary bg-accent-soft/40 ring-1 ring-primary/30'
                      : 'border-subtle bg-surface hover:border-strong'
                  )}
                >
                  <div
                    aria-hidden="true"
                    className={cn(
                      'flex h-24 items-end justify-center p-3',
                      option.previewBg
                    )}
                  >
                    <div
                      className={cn(
                        'flex h-14 w-full flex-col justify-between rounded-lg border p-2 shadow-sm',
                        option.previewSurface
                      )}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className={cn('size-2 rounded-full', option.previewAccent)} />
                        <span className={cn('h-1.5 w-12 rounded-full', option.previewLine)} />
                      </div>
                      <div className="flex flex-col gap-1">
                        <span className={cn('h-1.5 w-full rounded-full opacity-70', option.previewLine)} />
                        <span className={cn('h-1.5 w-2/3 rounded-full opacity-50', option.previewLine)} />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start justify-between gap-2 p-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-sm font-medium text-ink-primary">
                        <Icon className="size-3.5 text-ink-secondary" aria-hidden="true" />
                        <span>{option.title}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-ink-secondary">
                        {option.description}
                      </p>
                    </div>
                    {selected ? (
                      <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Check className="size-3" aria-hidden="true" />
                      </span>
                    ) : null}
                  </div>
                </button>
              )
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
