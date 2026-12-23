import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { BrandLogo } from '@/components/layout/brand-logo'
import { LandingFooter } from '@/components/marketing/landing-footer'

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'Terms governing use of the Meetora collaboration platform.',
}

const SECTIONS = [
  {
    title: '1. Acceptance of Terms',
    body: 'By creating an account or accessing Meetora, you agree to use the platform in compliance with these terms and applicable laws.',
  },
  {
    title: '2. Accounts & Security',
    body: 'You are responsible for maintaining the confidentiality of your account credentials and for reviewing your active sessions in account settings. Accounts must provide a valid email address; sensitive creation and invitation actions require email verification.',
  },
  {
    title: '3. Acceptable Use',
    body: 'You may not use Meetora to distribute unlawful content, impersonate others, attempt unauthorized access to other workspaces or meetings, interfere with real-time infrastructure, or bypass rate limits and security controls.',
  },
  {
    title: '4. Workspaces & Permissions',
    body: 'Workspace Owners and Administrators control membership and role assignments within their workspaces. Meeting hosts manage meeting schedules, invitations, and room participation.',
  },
  {
    title: '5. Service Availability',
    body: 'Meetora is actively developed and provided on an "as is" and "as available" basis. Features, limits, and integrations may evolve as the platform progresses.',
  },
  {
    title: '6. Changes to These Terms',
    body: 'We may update these terms as Meetora evolves. Material updates will be reflected by updating the effective date on this page.',
  },
] as const

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink-primary flex flex-col">
      <header className="sticky top-0 z-30 h-[var(--header-height)] border-b border-subtle surface-glass">
        <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
            <BrandLogo />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button variant="ghost" size="sm" asChild>
              <Link href="/">
                <ArrowLeft aria-hidden="true" />
                Back to Home
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-14 sm:px-6 sm:py-20">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Legal
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-[-0.025em] text-ink-primary sm:text-4xl">
          Terms of Service
        </h1>
        <p className="mt-2 text-sm text-ink-muted">
          Effective date: December 19, 2026
        </p>

        <div className="mt-10 flex flex-col gap-8">
          {SECTIONS.map((section) => (
            <section key={section.title} className="border-t border-subtle pt-6 first:border-t-0 first:pt-0">
              <h2 className="text-lg font-semibold text-ink-primary">
                {section.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                {section.body}
              </p>
            </section>
          ))}
        </div>
      </main>

      <LandingFooter />
    </div>
  )
}
