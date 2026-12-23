'use client'

import Link from 'next/link'
import { motion } from 'framer-motion'
import { ArrowRight, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MOTION_EASE } from '@/lib/motion'
import { ProductPreview } from './product-preview'

export function HeroSection() {
  const handleExploreClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const target = document.getElementById('features')
    if (!target) return
    e.preventDefault()
    target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    window.history.replaceState(null, '', '#features')
  }

  return (
    <section
      aria-labelledby="hero-heading"
      className="relative overflow-hidden surface-navy-hero pt-14 pb-20 text-[#F6FAFD] sm:pt-20 sm:pb-24 lg:pt-24 lg:pb-28"
    >
      {/* Atmospheric Ocean Blue & Ice Blue ambient lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-[420px] w-[780px] -translate-x-1/2 rounded-full bg-[#4A7FA7]/30 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(179,207,229,0.12)_1px,transparent_1px)] [background-size:28px_28px] opacity-30"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#B3CFE5]/35 to-transparent"
      />

      <div className="relative z-10 mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#B3CFE5]/25 bg-[#1A3D63]/65 px-3.5 py-1.5 text-xs font-medium text-[#B3CFE5] backdrop-blur-sm">
          <Sparkles className="size-3.5 text-[#B3CFE5]" aria-hidden="true" />
          <span>Workspace-first video collaboration built on LiveKit</span>
        </div>

        <h1
          id="hero-heading"
          className="mx-auto mt-6 max-w-4xl text-4xl font-bold tracking-[-0.035em] leading-[1.08] text-[#F6FAFD] sm:text-5xl lg:text-6xl"
        >
          Every meeting, workspace, and conversation in{' '}
          <span className="bg-gradient-to-r from-[#B3CFE5] via-[#F6FAFD] to-[#7FB0D4] bg-clip-text text-transparent">
            one calm place.
          </span>
        </h1>

        <p className="mx-auto mt-5 max-w-2xl text-base sm:text-lg leading-relaxed text-[#B3CFE5]/90">
          Meetora brings instant video calls, timezone-aware scheduling,
          role-based workspaces, and persistent messaging together—engineered for
          clarity, speed, and security from the ground up.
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
            className="w-full border border-[#B3CFE5]/30 bg-[#1A3D63]/55 text-[#F6FAFD] backdrop-blur-sm hover:border-[#B3CFE5]/55 hover:bg-[#4A7FA7]/45 hover:text-[#F6FAFD] focus-visible:ring-[#B3CFE5]/60 sm:w-auto"
            asChild
          >
            <a href="#features" onClick={handleExploreClick}>
              Explore Features
            </a>
          </Button>
        </div>

        <motion.div
          initial={{ y: 12 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.35, ease: MOTION_EASE }}
          className="dark text-left"
        >
          <ProductPreview />
        </motion.div>
      </div>
    </section>
  )
}
