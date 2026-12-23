'use client'

import * as React from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { MeetoraShell } from '@/components/layout/meetora-shell'
import { PageHeader } from '@/components/layout/page-header'
import { WorkspaceSettingsPanel } from '@/components/settings/v2/workspace-settings-panel'
import { SkeletonCard, SkeletonPageHeader } from '@/components/ui/skeleton'
import { AuthGuard } from '@/features/auth/components/auth-guard'
import { useAuth } from '@/features/auth/hooks/use-auth'

function WorkspaceSettingsContent() {
  const params = useParams()
  const workspaceId = params?.id as string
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
    <MeetoraShell selectedWorkspaceId={workspaceId}>
      <div className="flex flex-col gap-6">
        <Link
          href={`/workspaces/${workspaceId}`}
          className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to Workspace
        </Link>
        <PageHeader
          title="Workspace Settings"
          description="Manage workspace details, members, invitations, roles, and ownership."
        />
        <WorkspaceSettingsPanel user={user} initialWorkspaceId={workspaceId} />
      </div>
    </MeetoraShell>
  )
}

export default function WorkspaceSettingsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
          <SkeletonPageHeader />
          <SkeletonCard />
        </div>
      }
    >
      <AuthGuard>
        <WorkspaceSettingsContent />
      </AuthGuard>
    </React.Suspense>
  )
}
