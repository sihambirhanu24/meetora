'use client'

import Link from 'next/link'
import { ArrowRight, Layers, Plus, Users } from 'lucide-react'
import { Badge, RoleBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { Workspace } from '@/features/workspaces/types'

export interface WorkspacePulseCardProps {
  workspaces: Workspace[]
  selectedId: string | null
  isLoading: boolean
}

export function WorkspacePulseCard({
  workspaces,
  selectedId,
  isLoading,
}: WorkspacePulseCardProps) {
  const active =
    workspaces.find((w) => w.id === selectedId) ?? workspaces[0] ?? null

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <Layers className="size-4 text-primary" aria-hidden="true" />
          Workspace
        </CardTitle>
        <Badge variant="default" className="tabular-nums">
          {workspaces.length} total
        </Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-3.5">
        {isLoading ? (
          <Skeleton className="h-20 w-full rounded-xl" />
        ) : !active ? (
          <div className="rounded-xl border border-dashed border-strong bg-surface-muted/40 p-4 text-center">
            <p className="text-xs text-ink-secondary">
              Create a workspace to organize team members, invites, and shared
              channels.
            </p>
            <Button asChild size="sm" className="mt-3">
              <Link href="/workspaces">
                <Plus className="size-3.5" aria-hidden="true" />
                Create workspace
              </Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="rounded-xl border border-subtle bg-surface-muted/50 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink-primary">
                    {active.name}
                  </p>
                  {active.description ? (
                    <p className="mt-0.5 line-clamp-2 text-xs text-ink-secondary">
                      {active.description}
                    </p>
                  ) : null}
                </div>
                <RoleBadge role={active.myRole || 'member'} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Users className="size-3.5 text-ink-muted" aria-hidden="true" />
                  {active.memberCount ?? 1} member
                  {(active.memberCount ?? 1) === 1 ? '' : 's'}
                </span>
                <span aria-hidden="true" className="text-ink-muted">
                  ·
                </span>
                <span>{active.isPublic ? 'Public' : 'Private'}</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button asChild variant="secondary" size="sm" className="flex-1">
                <Link href={`/workspaces/${active.id}`}>
                  Manage workspace
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="ghost" size="sm">
                <Link href="/workspaces">All</Link>
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
