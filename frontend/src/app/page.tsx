import type { Metadata } from 'next'
import { LandingNavbar } from '@/components/marketing/landing-navbar'
import { HeroSection } from '@/components/marketing/hero-section'
import { FeaturesSection } from '@/components/marketing/features-section'
import { HowItWorksSection } from '@/components/marketing/how-it-works-section'
import { BenefitsSection } from '@/components/marketing/benefits-section'
import { SecuritySection } from '@/components/marketing/security-section'
import { FinalCtaSection } from '@/components/marketing/final-cta-section'
import { LandingFooter } from '@/components/marketing/landing-footer'

export const metadata: Metadata = {
  title: 'Meetora — Calm, Modern Video Collaboration',
  description:
    'Workspace-centric video conferencing, timezone-aware scheduling, real-time LiveKit meetings, and persistent team messaging built with calm precision.',
}

export default function HomePage() {
  return (
    <div className="min-h-screen bg-canvas text-ink-primary">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-lg"
      >
        Skip to main content
      </a>

      <LandingNavbar />

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <HeroSection />
        <FeaturesSection />
        <HowItWorksSection />
        <BenefitsSection />
        <SecuritySection />
        <FinalCtaSection />
      </main>

      <LandingFooter />
    </div>
  )
}
