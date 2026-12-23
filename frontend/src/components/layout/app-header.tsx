'use client'

import * as React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronRight, Menu, Search } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { Button } from '@/components/ui/button'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { BrandLogo } from './brand-logo'
import { buildBreadcrumbs } from './navigation-config'
import { useSidebar } from './sidebar-context'

export interface AppHeaderProps {
  onOpenSearch?: () => void
  quickActionsSlot?: React.ReactNode
  notificationSlot?: React.ReactNode
  userMenuSlot?: React.ReactNode
  className?: string
}

export function AppHeader({
  onOpenSearch,
  quickActionsSlot,
  notificationSlot,
  userMenuSlot,
  className,
}: AppHeaderProps) {
  const pathname = usePathname()
  const { setMobileOpen } = useSidebar()
  const breadcrumbs = React.useMemo(() => buildBreadcrumbs(pathname), [pathname])

  return (
    <header
      className={cn(
        'sticky top-0 z-20 flex h-[var(--header-height)] items-center justify-between gap-3 border-b border-subtle/80 bg-surface/80 px-4 shadow-[0_8px_24px_-20px_rgba(10,25,49,0.45)] backdrop-blur-xl sm:px-6',
        className
      )}
    >
      {/* Left: mobile menu trigger + brand / dynamic breadcrumbs */}
      <div className="flex min-w-0 items-center gap-3">
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
          className="lg:hidden shrink-0"
        >
          <Menu aria-hidden="true" />
        </Button>

        <Link
          href="/dashboard"
          aria-label="Meetora home"
          className="lg:hidden shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          <BrandLogo size="sm" />
        </Link>

        <nav aria-label="Breadcrumb" className="hidden lg:flex items-center gap-1.5 min-w-0">
          {breadcrumbs.map((crumb, index) => {
            const isLast = index === breadcrumbs.length - 1
            return (
              <React.Fragment key={crumb.href}>
                {index > 0 ? (
                  <ChevronRight
                    className="size-3.5 shrink-0 text-ink-muted"
                    aria-hidden="true"
                  />
                ) : null}
                {isLast ? (
                  <span
                    aria-current="page"
                    className="truncate text-sm font-medium text-ink-primary"
                  >
                    {crumb.label}
                  </span>
                ) : (
                  <Link
                    href={crumb.href}
                    className="truncate text-sm text-ink-muted transition-colors hover:text-ink-primary"
                  >
                    {crumb.label}
                  </Link>
                )}
              </React.Fragment>
            )
          })}
        </nav>
      </div>

      {/* Right: search trigger, theme toggle, notifications, user menu */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        {onOpenSearch ? (
          <>
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Open search"
              className="hidden sm:inline-flex h-9 w-48 md:w-60 items-center justify-between gap-2 rounded-lg border border-subtle bg-surface-muted/70 px-3 text-xs text-ink-muted transition-colors hover:border-strong hover:text-ink-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Search className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Search Meetora...</span>
              </span>
              <kbd className="rounded border border-subtle bg-surface px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-muted">
                ⌘K
              </kbd>
            </button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onOpenSearch}
              aria-label="Open search"
              className="sm:hidden"
            >
              <Search aria-hidden="true" />
            </Button>
          </>
        ) : null}

        <ThemeToggle />
        {quickActionsSlot}
        {notificationSlot}
        {userMenuSlot}
      </div>
    </header>
  )
}
