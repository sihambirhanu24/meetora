import Link from 'next/link'
import { BrandLogo } from '@/components/layout/brand-logo'

const FOOTER_COLUMNS = [
  {
    heading: 'Product',
    links: [
      { label: 'Features', href: '/#features' },
      { label: 'How it works', href: '/#how-it-works' },
      { label: 'Benefits', href: '/#benefits' },
      { label: 'Security', href: '/#security' },
    ],
  },
  {
    heading: 'Account',
    links: [
      { label: 'Get Started', href: '/auth/sign-up' },
      { label: 'Sign in', href: '/auth/sign-in' },
    ],
  },
  {
    heading: 'Legal',
    links: [
      { label: 'Terms of Service', href: '/terms' },
      { label: 'Privacy Policy', href: '/privacy' },
    ],
  },
] as const

export function LandingFooter() {
  return (
    <footer className="border-t border-[#B3CFE5]/15 bg-[#0A1931] text-[#F6FAFD]">
      <div className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_repeat(3,1fr)]">
          <div>
            <Link
              href="/"
              aria-label="Meetora home"
              className="inline-flex rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B3CFE5]/50"
            >
              <BrandLogo inverted />
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#B3CFE5]/80">
              Calm, workspace-centric video conferencing and persistent team
              messaging.
            </p>
          </div>

          {FOOTER_COLUMNS.map((col) => (
            <div key={col.heading}>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#B3CFE5]/65">
                {col.heading}
              </h3>
              <ul className="mt-4 flex flex-col gap-2.5">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="rounded text-sm text-[#B3CFE5]/85 transition-colors hover:text-[#F6FAFD] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B3CFE5]/50"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-[#B3CFE5]/15 pt-6 text-xs text-[#B3CFE5]/65 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} Meetora. All rights reserved.</p>
          <p>Built with Next.js, NestJS, PostgreSQL, and LiveKit.</p>
        </div>
      </div>
    </footer>
  )
}
