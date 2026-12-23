'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { Check, Copy, Video } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { toast } from '@/components/ui/toaster'
import { getPublicAppUrl } from '@/lib/config/env'
import type { User } from '@/features/auth/types'

export function PersonalRoomCard({ user }: { user: User }) {
  const router = useRouter()
  const [copied, setCopied] = React.useState(false)
  const [origin, setOrigin] = React.useState('')

  React.useEffect(() => {
    setOrigin(getPublicAppUrl())
  }, [])

  const emailPrefix = user.email?.split('@')[0] || 'room'
  const roomSlug = `${emailPrefix}-${user.id.slice(0, 6)}`
  const roomPath = `/meetings/personal-${roomSlug}`
  const fullUrl = origin ? `${origin}${roomPath}` : roomPath
  const fullName =
    `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullUrl)
      setCopied(true)
      toast.success('Personal room link copied')
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Could not copy link')
    }
  }

  return (
    <Card className="overflow-hidden">
      {/* Stylish mini room preview */}
      <div className="relative flex h-36 flex-col justify-between overflow-hidden surface-navy-hero p-4 text-[#F6FAFD]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 size-36 rounded-full bg-[#4A7FA7]/35 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(179,207,229,0.14)_1px,transparent_1px)] [background-size:16px_16px] opacity-30"
        />

        <div className="relative z-10 flex items-center justify-between gap-2">
          <Badge className="border-emerald-400/30 bg-emerald-500/20 text-emerald-200">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-emerald-400 animate-pulse-soft"
            />
            Available
          </Badge>
          <span className="font-mono text-[10px] text-[#B3CFE5]/85">
            ID · {roomSlug}
          </span>
        </div>

        <div className="relative z-10 flex items-center gap-3">
          <Avatar
            src={user.profileImage}
            name={fullName}
            size="lg"
            className="ring-2 ring-[#B3CFE5]/35"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#F6FAFD]">
              {user.firstName ? `${user.firstName}'s Room` : 'Personal Room'}
            </p>
            <p className="truncate text-[11px] text-[#B3CFE5]/85">
              Always-on instant space
            </p>
          </div>
        </div>
      </div>

      <CardContent className="flex flex-col gap-3.5 p-4">
        <div className="flex items-center gap-2 rounded-lg border border-subtle bg-surface-muted/70 px-3 py-2">
          <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink-secondary">
            {fullUrl}
          </span>
          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copy personal meeting room link"
            className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-ink-primary transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            {copied ? (
              <motion.span
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="inline-flex items-center gap-1 text-success"
              >
                <Check className="size-3.5" aria-hidden="true" />
                Copied
              </motion.span>
            ) : (
              <>
                <Copy className="size-3.5 text-ink-muted" aria-hidden="true" />
                Copy
              </>
            )}
          </button>
        </div>

        <Button
          type="button"
          className="w-full"
          onClick={() => router.push(roomPath)}
        >
          <Video className="size-4" aria-hidden="true" />
          Start meeting
        </Button>
      </CardContent>
    </Card>
  )
}
