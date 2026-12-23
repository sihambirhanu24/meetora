'use client'

import { ReactNode } from 'react'
import Link from 'next/link'

export interface AuthLayoutProps {
  children: ReactNode
  title: string
  subtitle?: string
  backLink?: {
    href: string
    label: string
  }
  showBranding?: boolean
}

const VideoIcon = ({ className = "w-6 h-6" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
    />
  </svg>
)

const BackIcon = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
  </svg>
)

export function AuthLayout({ children, title, subtitle, backLink, showBranding = true }: AuthLayoutProps) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#FAFBFD] via-[#F8FAFC] to-[#EEF2F6] px-4 py-8">
      {/* Decorative elements */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-blue-400/5 rounded-full blur-3xl" />
        <div className="absolute top-1/2 -left-40 w-96 h-96 bg-indigo-400/5 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 right-1/4 w-80 h-80 bg-purple-400/5 rounded-full blur-3xl" />
      </div>

      <div className="relative w-full max-w-[440px] space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
        {/* Back Link */}
        {backLink && (
          <Link
            href={backLink.href}
            className="inline-flex items-center gap-2 text-sm text-[#64748B] hover:text-[#172033] transition-colors group"
          >
            <BackIcon />
            <span className="group-hover:underline">{backLink.label}</span>
          </Link>
        )}

        {/* Branding */}
        {showBranding && (
          <div className="text-center space-y-3">
            <Link href="/" className="inline-flex items-center justify-center gap-3 group">
              <div className="w-12 h-12 bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/20 group-hover:shadow-xl group-hover:shadow-blue-500/30 transition-all duration-300 group-hover:scale-105">
                <VideoIcon className="text-white" />
              </div>
              <div className="text-left">
                <h1 className="text-2xl font-bold text-[#172033] group-hover:text-[#2563EB] transition-colors">
                  Meetora
                </h1>
                <p className="text-xs text-[#64748B] font-medium tracking-wide">
                  Team Collaboration
                </p>
              </div>
            </Link>
          </div>
        )}

        {/* Main Card */}
        <div className="bg-white/80 backdrop-blur-xl rounded-2xl shadow-xl shadow-black/5 border border-white/20">
          <div className="p-8 space-y-6">
            {/* Header */}
            <div className="space-y-2 text-center">
              <h2 className="text-2xl font-bold text-[#172033]">{title}</h2>
              {subtitle && <p className="text-[#64748B] text-sm">{subtitle}</p>}
            </div>

            {/* Content */}
            <div>{children}</div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-center gap-4 text-xs text-[#94A3B8]">
          <a href="#" className="hover:text-[#64748B] transition-colors hover:underline">
            Terms of Service
          </a>
          <span>•</span>
          <a href="#" className="hover:text-[#64748B] transition-colors hover:underline">
            Privacy Policy
          </a>
          <span>•</span>
          <a href="#" className="hover:text-[#64748B] transition-colors hover:underline">
            Support
          </a>
        </div>
      </div>
    </div>
  )
}
