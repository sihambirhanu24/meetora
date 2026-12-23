import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function FinalCtaSection() {
  return (
    <section
      aria-labelledby="final-cta-heading"
      className="border-t border-subtle bg-canvas py-20 sm:py-24"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-2xl border border-[#B3CFE5]/25 surface-navy-hero px-6 py-14 text-center text-[#F6FAFD] shadow-lg sm:px-12 sm:py-16">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 left-1/2 h-56 w-[560px] -translate-x-1/2 rounded-full bg-[#4A7FA7]/30 blur-[90px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(179,207,229,0.12)_1px,transparent_1px)] [background-size:24px_24px] opacity-30"
          />
          <div className="relative z-10 mx-auto max-w-2xl">
            <h2
              id="final-cta-heading"
              className="text-3xl font-bold tracking-[-0.025em] text-[#F6FAFD] sm:text-4xl"
            >
              Ready for calmer team collaboration?
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#B3CFE5]/90">
              Create your Meetora account, set up a workspace, and run your
              first meeting with everything your team needs in one place.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button
                size="lg"
                className="w-full bg-[#F6FAFD] text-[#0A1931] shadow-md hover:bg-[#B3CFE5] focus-visible:ring-[#B3CFE5]/60 sm:w-auto"
                asChild
              >
                <Link href="/auth/sign-up">
                  Get Started
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              <Button
                variant="ghost"
                size="lg"
                className="w-full border border-[#B3CFE5]/30 bg-[#1A3D63]/55 text-[#F6FAFD] hover:border-[#B3CFE5]/55 hover:bg-[#4A7FA7]/45 hover:text-[#F6FAFD] focus-visible:ring-[#B3CFE5]/60 sm:w-auto"
                asChild
              >
                <Link href="/auth/sign-in">Sign in</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
