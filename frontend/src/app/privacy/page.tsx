import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { BrandLogo } from '@/components/layout/brand-logo'
import { LandingFooter } from '@/components/marketing/landing-footer'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'How Meetora collects, protects, and handles your data.',
}

const SECTIONS = [
  {
    title: '1. Information We Collect',
    body: 'When you use Meetora, we store account details you provide (name, email, optional profile bio and job title), hashed password credentials, optional linked Google account identifiers, workspace memberships, meeting metadata, and persistent messages you send within conversations or meetings.',
  },
  {
    title: '2. Sessions & Cookies',
    body: 'Meetora uses strictly necessary HTTP-only session cookies for authentication and a readable CSRF cookie for state-changing request protection. We do not store authentication tokens in browser localStorage.',
  },
  {
    title: '3. Real-Time Audio & Video',
    body: 'Live meetings are powered by LiveKit WebRTC infrastructure using short-lived, server-issued access tokens scoped strictly to authorized rooms and participants.',
  },
  {
    title: '4. How We Protect Data',
    body: 'Passwords are hashed with bcrypt, refresh and verification tokens are stored as SHA-256 hashes, APIs enforce server-side authorization checks and rate limits, and email templates escape user-provided content.',
  },
  {
    title: '5. Your Controls',
    body: 'You can update your profile, switch color themes, change your password, manage explicit Google account linking, view signed-in devices, and revoke individual or all active sessions directly from your account settings.',
  },
  {
    title: '6. Policy Updates',
    body: 'Cloud meeting recording is not supported in the current version of Meetora. If optional recording features are ever added in a future release, this policy will be updated to explain retention, storage, and access controls before they are enabled.',
  },
] as const

export default function PrivacyPage() {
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
          Privacy Policy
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
