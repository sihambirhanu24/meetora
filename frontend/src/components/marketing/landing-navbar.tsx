'use client'

import * as React from 'react'
import Link from 'next/link'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowRight, Menu, X } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { drawerSlideVariants, modalOverlayVariants } from '@/lib/motion'
import { Button } from '@/components/ui/button'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { BrandLogo } from '@/components/layout/brand-logo'

const NAV_LINKS = [
  { label: 'Features', href: '#features' },
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Benefits', href: '#benefits' },
  { label: 'Security', href: '#security' },
] as const

export function LandingNavbar() {
  const [scrolled, setScrolled] = React.useState(false)
  const [mobileOpen, setMobileOpen] = React.useState(false)
  const [isAuthenticated, setIsAuthenticated] = React.useState(false)

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Non-blocking, redirect-free session check so authenticated users see
  // "Go to Dashboard" while visitors never experience an automatic redirect.
  React.useEffect(() => {
    let active = true
    const apiBase =
      process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api'

    fetch(`${apiBase}/auth/me`, {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json' },
    })
      .then((res) => {
        if (active && res.ok) setIsAuthenticated(true)
      })
      .catch(() => {
        // Silently treat unreachable/offline API as unauthenticated on public landing
      })

    return () => {
      active = false
    }
  }, [])

  const handleSectionClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
    if (!href.startsWith('#')) return
    const target = document.getElementById(href.slice(1))
    if (!target) return
    e.preventDefault()
    setMobileOpen(false)
    target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    window.history.replaceState(null, '', href)
  }

  return (
    <header
      className={cn(
        'sticky top-0 z-40 h-[var(--header-height)] w-full transition-[background-color,border-color,backdrop-filter] duration-200',
        scrolled
          ? 'border-b border-[#B3CFE5]/20 bg-[#0A1931]/90 text-[#F6FAFD] backdrop-blur-md shadow-md'
          : 'border-b border-transparent bg-[#0A1931] text-[#F6FAFD]'
      )}
    >
      <div className="mx-auto flex h-full w-full max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label="Meetora home"
          className="inline-flex shrink-0 items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B3CFE5]/50"
        >
          <BrandLogo inverted />
        </Link>

        {/* Desktop section navigation */}
        <nav
          aria-label="Landing page sections"
          className="hidden lg:flex items-center gap-1"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={(e) => handleSectionClick(e, link.href)}
              className="whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-[#B3CFE5] transition-colors hover:bg-[#1A3D63]/70 hover:text-[#F6FAFD] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B3CFE5]/50"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Right actions */}
        <div className="flex shrink-0 items-center gap-2">
          <div className="dark">
            <ThemeToggle />
          </div>

          <div className="hidden lg:flex items-center gap-2">
            {isAuthenticated ? (
              <Button
                size="sm"
                className="bg-[#F6FAFD] text-[#0A1931] hover:bg-[#B3CFE5]"
                asChild
              >
                <Link href="/dashboard">
                  Go to Dashboard
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            ) : (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-[#B3CFE5] hover:bg-[#1A3D63]/70 hover:text-[#F6FAFD]"
                  asChild
                >
                  <Link href="/auth/sign-in">Sign in</Link>
                </Button>
                <Button
                  size="sm"
                  className="bg-[#4A7FA7] text-[#F6FAFD] hover:bg-[#346890] ring-1 ring-[#B3CFE5]/30"
                  asChild
                >
                  <Link href="/auth/sign-up">
                    Get Started
                    <ArrowRight aria-hidden="true" />
                  </Link>
                </Button>
              </>
            )}
          </div>

          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Open menu"
            onClick={() => setMobileOpen(true)}
            className="text-[#B3CFE5] hover:bg-[#1A3D63]/70 hover:text-[#F6FAFD] lg:hidden"
          >
            <Menu aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Mobile slide-over menu */}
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
                  className="fixed inset-y-0 left-0 z-50 flex w-[280px] max-w-[85vw] flex-col border-r border-[#B3CFE5]/15 surface-nav-rail text-[#F6FAFD] shadow-xl focus:outline-none lg:hidden"
                >
                  <div className="flex h-[var(--header-height)] items-center justify-between border-b border-[#B3CFE5]/15 px-4">
                    <DialogPrimitive.Title asChild>
                      <Link
                        href="/"
                        onClick={() => setMobileOpen(false)}
                        className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B3CFE5]/50"
                      >
                        <BrandLogo inverted />
                      </Link>
                    </DialogPrimitive.Title>
                    <DialogPrimitive.Close
                      aria-label="Close menu"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#B3CFE5] transition-colors hover:bg-[#1A3D63]/70 hover:text-[#F6FAFD] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B3CFE5]/50"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </DialogPrimitive.Close>
                  </div>

                  <nav
                    aria-label="Mobile landing navigation"
                    className="flex flex-1 flex-col gap-1 px-3 py-4"
                  >
                    {NAV_LINKS.map((link) => (
                      <a
                        key={link.href}
                        href={link.href}
                        onClick={(e) => handleSectionClick(e, link.href)}
                        className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#B3CFE5] transition-colors hover:bg-[#1A3D63]/70 hover:text-[#F6FAFD]"
                      >
                        {link.label}
                      </a>
                    ))}
                  </nav>

                  <div className="flex flex-col gap-2 border-t border-[#B3CFE5]/15 p-4">
                    {isAuthenticated ? (
                      <Button
                        className="w-full bg-[#F6FAFD] text-[#0A1931] hover:bg-[#B3CFE5]"
                        asChild
                      >
                        <Link href="/dashboard" onClick={() => setMobileOpen(false)}>
                          Go to Dashboard
                          <ArrowRight aria-hidden="true" />
                        </Link>
                      </Button>
                    ) : (
                      <>
                        <Button
                          className="w-full bg-[#F6FAFD] text-[#0A1931] hover:bg-[#B3CFE5]"
                          asChild
                        >
                          <Link href="/auth/sign-up" onClick={() => setMobileOpen(false)}>
                            Get Started
                            <ArrowRight aria-hidden="true" />
                          </Link>
                        </Button>
                        <Button
                          variant="ghost"
                          className="w-full border border-[#B3CFE5]/30 bg-[#1A3D63]/55 text-[#F6FAFD] hover:bg-[#4A7FA7]/45 hover:text-[#F6FAFD]"
                          asChild
                        >
                          <Link href="/auth/sign-in" onClick={() => setMobileOpen(false)}>
                            Sign in
                          </Link>
                        </Button>
                      </>
                    )}
                  </div>
                </motion.aside>
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          ) : null}
        </AnimatePresence>
      </DialogPrimitive.Root>
    </header>
  )
}
