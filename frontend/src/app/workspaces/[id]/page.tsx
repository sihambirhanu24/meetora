'use client'

import * as React from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { motion } from 'framer-motion'
import {
  Activity,
  ArrowLeft,
  Settings,
  Users,
  Layers,
  Mail,
} from 'lucide-react'
import { MeetoraShell } from '@/components/layout/meetora-shell'
import { WorkspaceSettingsPanel } from '@/components/settings/v2/workspace-settings-panel'
import { Avatar } from '@/components/ui/avatar'
import { Badge, RoleBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Skeleton, SkeletonCard, SkeletonPageHeader } from '@/components/ui/skeleton'
import { AuthGuard } from '@/features/auth/components/auth-guard'
import { useAuth } from '@/features/auth/hooks/use-auth'
import {
  useWorkspace,
  useWorkspaceActivity,
  useWorkspaceMembers,
} from '@/features/workspaces/hooks/use-workspaces'
import { TRANSITION_SPRING } from '@/lib/motion'
import { cn } from '@/lib/utils/cn'

type TabId = 'overview' | 'members' | 'activity' | 'manage'

function WorkspaceDetailContent() {
  const params = useParams()
  const { user } = useAuth()
  const workspaceId = params?.id as string

  const {
    data: workspace,
    isLoading,
    error,
    refetch,
  } = useWorkspace(workspaceId)
  const { data: members = [], isLoading: membersLoading } =
    useWorkspaceMembers(workspaceId)
  const { data: activities = [], isLoading: activityLoading } =
    useWorkspaceActivity(workspaceId)

  const [activeTab, setActiveTab] = React.useState<TabId>('overview')

  if (isLoading) {
    return (
      <MeetoraShell selectedWorkspaceId={workspaceId}>
        <SkeletonPageHeader />
        <div className="mt-6">
          <SkeletonCard />
        </div>
      </MeetoraShell>
    )
  }

  if (error || !workspace || !user) {
    return (
      <MeetoraShell>
        <ErrorState
          title="Workspace unavailable"
          description="This workspace may not exist or you may not have permission to view it."
          onRetry={() => refetch()}
        />
      </MeetoraShell>
    )
  }

  const tabs: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: Layers },
    { id: 'members', label: 'Members', icon: Users },
    { id: 'activity', label: 'Activity', icon: Activity },
    { id: 'manage', label: 'Manage & Settings', icon: Settings },
  ]

  return (
    <MeetoraShell selectedWorkspaceId={workspace.id}>
      <div className="flex flex-col gap-6">
        <Link
          href="/workspaces"
          className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to Workspaces
        </Link>

        {/* Workspace Hero Banner */}
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <RoleBadge role={workspace.myRole || 'member'} />
                <Badge variant={workspace.isPublic ? 'info' : 'default'}>
                  {workspace.isPublic ? 'Public' : 'Private'}
                </Badge>
              </div>
              <h1 className="mt-2.5 truncate text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
                {workspace.name}
              </h1>
              {workspace.description ? (
                <p className="mt-1.5 max-w-2xl text-sm text-ink-secondary">
                  {workspace.description}
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button asChild variant="secondary" size="sm">
                <Link href="/messages">Open Messages</Link>
              </Button>
              <Button asChild size="sm">
                <Link href={`/settings?tab=workspaces&workspaceId=${encodeURIComponent(workspace.id)}`}>
                  <Settings className="size-3.5" aria-hidden="true" />
                  Settings
                </Link>
              </Button>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Workspace sections"
            className="flex gap-1 overflow-x-auto border-t border-subtle bg-surface-muted/40 px-4 py-2"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon
              const active = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                    active
                      ? 'text-ink-primary'
                      : 'text-ink-secondary hover:text-ink-primary'
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="workspace-detail-tab"
                      transition={TRANSITION_SPRING}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-lg bg-surface shadow-xs"
                    />
                  ) : null}
                  <Icon
                    className={cn(
                      'relative z-10 size-3.5',
                      active ? 'text-primary' : 'text-ink-muted'
                    )}
                    aria-hidden="true"
                  />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              )
            })}
          </div>
        </Card>

        {activeTab === 'overview' ? (
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardContent className="p-5">
                <p className="text-xs font-medium text-ink-muted">Members</p>
                <p className="mt-1.5 text-3xl font-bold tabular-nums text-ink-primary">
                  {members.length || workspace.memberCount || 1}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <p className="text-xs font-medium text-ink-muted">Your role</p>
                <div className="mt-2.5">
                  <RoleBadge role={workspace.myRole || 'member'} />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <p className="text-xs font-medium text-ink-muted">Visibility</p>
                <p className="mt-1.5 text-lg font-semibold text-ink-primary">
                  {workspace.isPublic ? 'Public' : 'Private'}
                </p>
              </CardContent>
            </Card>
          </div>
        ) : activeTab === 'members' ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Workspace members</CardTitle>
              <CardDescription>
                Everyone who currently has access to {workspace.name}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {membersLoading ? (
                <div className="flex flex-col gap-2.5">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-14 w-full rounded-xl" />
                  ))}
                </div>
              ) : members.length === 0 ? (
                <EmptyState
                  icon={<Users className="size-5" aria-hidden="true" />}
                  title="No members yet"
                  description="Invite teammates from the Manage & Settings tab."
                />
              ) : (
                <ul className="divide-y divide-subtle rounded-xl border border-subtle">
                  {members.map((member) => {
                    const name =
                      `${member.user.firstName} ${member.user.lastName}`.trim() ||
                      member.user.email
                    return (
                      <li
                        key={member.id}
                        className="flex items-center justify-between gap-3 p-3.5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar
                            src={member.user.profileImage}
                            name={name}
                            size="md"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink-primary">
                              {name}
                            </p>
                            <p className="truncate text-xs text-ink-secondary">
                              {member.user.email}
                            </p>
                          </div>
                        </div>
                        <RoleBadge role={member.role} />
                      </li>
                    )
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        ) : activeTab === 'activity' ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recent activity</CardTitle>
              <CardDescription>
                Member joins and invitation updates for {workspace.name}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {activityLoading ? (
                <Skeleton className="h-32 w-full rounded-xl" />
              ) : activities.length === 0 ? (
                <EmptyState
                  icon={<Activity className="size-5" aria-hidden="true" />}
                  title="No activity yet"
                  description="Membership and invitation events will appear here."
                />
              ) : (
                <ul className="divide-y divide-subtle rounded-xl border border-subtle">
                  {activities.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 p-3.5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-ink-secondary">
                          {item.type.includes('invitation') ? (
                            <Mail className="size-4" aria-hidden="true" />
                          ) : (
                            <Users className="size-4" aria-hidden="true" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink-primary capitalize">
                            {item.type.replace(/_/g, ' ')}
                          </p>
                          <p className="truncate text-xs text-ink-secondary">
                            {item.user
                              ? `${item.user.firstName} ${item.user.lastName}`
                              : item.metadata?.email || ''}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] text-ink-muted">
                        {new Date(item.timestamp).toLocaleDateString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ) : (
          <WorkspaceSettingsPanel user={user} initialWorkspaceId={workspace.id} />
        )}
      </div>
    </MeetoraShell>
  )
}

export default function WorkspaceDetailPage() {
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
        <WorkspaceDetailContent />
      </AuthGuard>
    </React.Suspense>
  )
}
