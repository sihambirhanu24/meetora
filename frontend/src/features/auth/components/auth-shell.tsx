'use client'

import * as React from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { ArrowLeft, Lock, RefreshCw, Laptop } from 'lucide-react'
import { BrandLogo } from '@/components/layout/brand-logo'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { MOTION_EASE } from '@/lib/motion'

const SECURITY_HIGHLIGHTS = [
  {
    icon: Lock,
    title: 'HTTP-only cookie sessions',
    description: 'Zero authentication tokens stored in browser localStorage.',
  },
  {
    icon: RefreshCw,
    title: 'Rotating refresh tokens',
    description: 'SHA-256 hashed tokens with atomic rotation and reuse detection.',
  },
  {
    icon: Laptop,
    title: 'Active session control',
    description: 'Review signed-in devices and revoke access anytime in Settings.',
  },
] as const

export interface AuthShellProps {
  eyebrow?: string
  title: string
  description: string
  children: React.ReactNode
  footer?: React.ReactNode
}

/**
 * Unified Calm Precision 50/50 split-screen shell shared across all auth views.
 */
export function AuthShell({
  eyebrow,
  title,
  description,
  children,
  footer,
}: AuthShellProps) {
  return (
    <div className="min-h-screen bg-canvas text-ink-primary lg:grid lg:grid-cols-[1.08fr_1fr]">
      {/* Left panel — midnight navy brand anchor (desktop) */}
      <aside
        aria-label="Meetora security highlights"
        className="relative hidden lg:flex flex-col justify-between overflow-hidden surface-navy-hero p-10 xl:p-14 text-[#F6FAFD]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#4A7FA7]/35 blur-[100px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-[#B3CFE5]/20 blur-[100px]"
        />

        <div className="relative z-10 flex items-center justify-between">
          <Link
            href="/"
            aria-label="Meetora home"
            className="inline-flex rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          >
            <BrandLogo inverted size="lg" />
          </Link>
        </div>

        <div className="relative z-10 my-auto max-w-lg py-10">
          <span className="inline-flex items-center rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-white/90">
            Workspace-First Video Collaboration
          </span>

          <h2 className="mt-5 text-4xl font-bold tracking-[-0.03em] leading-[1.12] text-white xl:text-[42px]">
            Better conversations.
            <br />
            Calmly organized.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-white/75">
            One unified place for LiveKit video meetings, role-based team
            workspaces, and persistent messaging—secured from day one.
          </p>

          <ul className="mt-10 flex flex-col gap-3.5">
            {SECURITY_HIGHLIGHTS.map(({ icon: Icon, title: itemTitle, description: itemDesc }) => (
              <li
                key={itemTitle}
                className="flex items-start gap-3.5 rounded-xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-sm"
              >
                <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <div className="text-sm font-semibold text-white">
                    {itemTitle}
                  </div>
                  <div className="mt-0.5 text-xs leading-relaxed text-white/70">
                    {itemDesc}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-white/55">
          <span>© {new Date().getFullYear()} Meetora</span>
          <span>LiveKit · PostgreSQL · NestJS</span>
        </div>
      </aside>

      {/* Right panel — form surface */}
      <div className="flex min-h-screen flex-col">
        <header className="flex h-[var(--header-height)] items-center justify-between px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              aria-label="Meetora home"
              className="lg:hidden inline-flex rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <BrandLogo size="sm" />
            </Link>
            <Link
              href="/"
              className="hidden lg:inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Back to home
            </Link>
          </div>
          <ThemeToggle />
        </header>

        <main
          id="main-content"
          className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-8"
        >
          <motion.div
            initial={{ y: 8 }}
            animate={{ y: 0 }}
            transition={{ duration: 0.22, ease: MOTION_EASE }}
            className="w-full max-w-[440px]"
          >
            <div className="rounded-2xl border border-subtle bg-surface p-6 shadow-sm sm:p-8">
              <div className="mb-6">
                {eyebrow ? (
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-primary">
                    {eyebrow}
                  </p>
                ) : null}
                <h1 className="mt-1.5 text-2xl font-bold tracking-[-0.025em] text-ink-primary">
                  {title}
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                  {description}
                </p>
              </div>

              {children}
            </div>

            {footer ? (
              <div className="mt-5 text-center text-sm text-ink-secondary">
                {footer}
              </div>
            ) : null}

            <div className="mt-6 flex items-center justify-center gap-4 text-xs text-ink-muted">
              <Link
                href="/terms"
                className="transition-colors hover:text-ink-primary rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                Terms of Service
              </Link>
              <span aria-hidden="true">·</span>
              <Link
                href="/privacy"
                className="transition-colors hover:text-ink-primary rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                Privacy Policy
              </Link>
            </div>
          </motion.div>
        </main>
      </div>
    </div>
  )
}
