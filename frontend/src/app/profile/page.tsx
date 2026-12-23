'use client'

import * as React from 'react'
import Link from 'next/link'
import { Shield } from 'lucide-react'
import { MeetoraShell } from '@/components/layout/meetora-shell'
import { PageHeader } from '@/components/layout/page-header'
import { ProfileSettingsPanel } from '@/components/settings/v2/profile-settings-panel'
import { Button } from '@/components/ui/button'
import { SkeletonCard, SkeletonPageHeader } from '@/components/ui/skeleton'
import { AuthGuard } from '@/features/auth/components/auth-guard'
import { useAuth } from '@/features/auth/hooks/use-auth'

function ProfileContent() {
  const { user } = useAuth()

  if (!user) {
    return (
      <div className="flex flex-col gap-6">
        <SkeletonPageHeader />
        <SkeletonCard />
      </div>
    )
  }

  return (
    <MeetoraShell>
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        <PageHeader
          title="My Profile"
          description="Manage your personal information, avatar, and how teammates see you across Meetora."
          actions={
            <Button variant="secondary" size="sm" asChild>
              <Link href="/settings?tab=security">
                <Shield className="size-3.5" aria-hidden="true" />
                Security &amp; Sessions
              </Link>
            </Button>
          }
        />
        <ProfileSettingsPanel user={user} />
      </div>
    </MeetoraShell>
  )
}

export default function ProfilePage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
          <SkeletonPageHeader />
          <SkeletonCard />
        </div>
      }
    >
      <AuthGuard>
        <ProfileContent />
      </AuthGuard>
    </React.Suspense>
  )
}
