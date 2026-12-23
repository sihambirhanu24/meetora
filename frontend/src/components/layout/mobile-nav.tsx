'use client'

import * as React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { motion, AnimatePresence } from 'framer-motion'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { drawerSlideVariants, modalOverlayVariants } from '@/lib/motion'
import { BrandLogo } from './brand-logo'
import {
  PRIMARY_NAV_ITEMS,
  SECONDARY_NAV_ITEMS,
  isNavItemActive,
} from './navigation-config'
import { useSidebar } from './sidebar-context'

export interface MobileNavProps {
  unreadMessages?: number
  topSlot?: React.ReactNode
  footerSlot?: React.ReactNode
}

/**
 * Accessible slide-over mobile navigation drawer (< lg).
 * Uses Radix Dialog for focus trapping, scroll locking, and Escape close.
 * Includes every primary & secondary link (fixes omitted routes on mobile).
 */
export function MobileNav({
  unreadMessages = 0,
  topSlot,
  footerSlot,
}: MobileNavProps) {
  const pathname = usePathname()
  const { mobileOpen, setMobileOpen } = useSidebar()

  React.useEffect(() => {
    setMobileOpen(false)
  }, [pathname, setMobileOpen])

  return (
    <DialogPrimitive.Root open={mobileOpen} onOpenChange={setMobileOpen}>
      <AnimatePresence>
        {mobileOpen ? (
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Overlay asChild forceMount>
              <motion.div
                variants={modalOverlayVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="fixed inset-0 z-50 bg-navy/60 backdrop-blur-[2px] lg:hidden"
              />
            </DialogPrimitive.Overlay>
            <DialogPrimitive.Content
              asChild
              forceMount
              aria-describedby={undefined}
            >
              <motion.aside
                variants={drawerSlideVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="fixed inset-y-0 left-0 z-50 flex w-[280px] max-w-[85vw] flex-col border-r border-ice/15 surface-nav-rail text-cloud shadow-xl focus:outline-none lg:hidden"
              >
                <div className="flex h-[var(--header-height)] items-center justify-between border-b border-ice/10 px-4">
                  <DialogPrimitive.Title asChild>
                    <Link
                      href="/dashboard"
                      onClick={() => setMobileOpen(false)}
                      className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice/50"
                    >
                      <BrandLogo inverted />
                    </Link>
                  </DialogPrimitive.Title>
                  <DialogPrimitive.Close
                    aria-label="Close navigation menu"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ice/75 transition-colors hover:bg-white/[0.08] hover:text-cloud focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice/50"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </DialogPrimitive.Close>
                </div>

                {topSlot ? (
                  <div className="shrink-0 border-b border-ice/10 px-3 py-2.5">
                    {topSlot}
                  </div>
                ) : null}

                <nav
                  aria-label="Mobile navigation"
                  className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4 scrollbar-thin"
                >
                  {PRIMARY_NAV_ITEMS.map((item) => {
                    const Icon = item.icon
                    const active = isNavItemActive(pathname, item.href)
                    const count =
                      item.badgeKey === 'unreadMessages' ? unreadMessages : 0

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                          active
                            ? 'border border-ice/25 bg-[linear-gradient(135deg,rgba(74,127,167,0.42)_0%,rgba(26,61,99,0.72)_100%)] text-cloud'
                            : 'text-ice/80 hover:bg-white/[0.08] hover:text-cloud'
                        )}
                      >
                        <Icon
                          aria-hidden="true"
                          className={cn(
                            'size-[18px] shrink-0',
                            active ? 'text-ice' : 'text-ice/65'
                          )}
                        />
                        <span>{item.label}</span>
                        {count > 0 ? (
                          <span className="ml-auto inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-ocean px-1.5 text-[11px] font-semibold text-cloud tabular-nums">
                            {count > 99 ? '99+' : count}
                          </span>
                        ) : null}
                      </Link>
                    )
                  })}

                  <div className="my-3 h-px bg-ice/15" role="separator" />

                  {SECONDARY_NAV_ITEMS.map((item) => {
                    const Icon = item.icon
                    const active = isNavItemActive(pathname, item.href)

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                          active
                            ? 'border border-ice/25 bg-[linear-gradient(135deg,rgba(74,127,167,0.42)_0%,rgba(26,61,99,0.72)_100%)] text-cloud'
                            : 'text-ice/80 hover:bg-white/[0.08] hover:text-cloud'
                        )}
                      >
                        <Icon
                          aria-hidden="true"
                          className={cn(
                            'size-[18px] shrink-0',
                            active ? 'text-ice' : 'text-ice/65'
                          )}
                        />
                        <span>{item.label}</span>
                      </Link>
                    )
                  })}
                </nav>

                {footerSlot ? (
                  <div className="border-t border-ice/10 p-3">{footerSlot}</div>
                ) : null}
              </motion.aside>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        ) : null}
      </AnimatePresence>
    </DialogPrimitive.Root>
  )
}
