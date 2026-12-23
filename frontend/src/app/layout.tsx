import type { Metadata } from 'next'
import './globals.css'
import { Providers } from './providers'

export const metadata: Metadata = {
  title: {
    default: 'Meetora — Calm, Modern Video Collaboration',
    template: '%s | Meetora',
  },
  description:
    'Professional video conferencing, unified workspaces, and persistent messaging built with calm precision.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className="scroll-smooth"
    >
      <body className="min-h-screen bg-canvas font-sans text-ink-primary antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
