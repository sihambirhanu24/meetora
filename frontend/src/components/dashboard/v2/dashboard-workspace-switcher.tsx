'use client'

import * as React from 'react'
import Link from 'next/link'
import { Check, ChevronsUpDown, Layers, Plus } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { useSidebar } from '@/components/layout/sidebar-context'
import type { Workspace } from '@/features/workspaces/types'
import { cn } from '@/lib/utils/cn'

export interface DashboardWorkspaceSwitcherProps {
  workspaces: Workspace[]
  selectedId: string | null
  onSelect: (workspaceId: string) => void
  isLoading?: boolean
  inMobileDrawer?: boolean
}

function getWorkspaceMonogram(name?: string): string {
  if (!name) return 'W'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

export function DashboardWorkspaceSwitcher({
  workspaces,
  selectedId,
  onSelect,
  isLoading = false,
  inMobileDrawer = false,
}: DashboardWorkspaceSwitcherProps) {
  const { collapsed: sidebarCollapsed } = useSidebar()
  const collapsed = !inMobileDrawer && sidebarCollapsed

  const activeWorkspace = React.useMemo(
    () =>
      workspaces.find((w) => w.id === selectedId) ?? workspaces[0] ?? null,
    [workspaces, selectedId]
  )

  const trigger = (
    <DropdownMenuTrigger asChild>
      <button
        type="button"
        aria-label="Switch workspace"
        className={cn(
          'group flex w-full items-center gap-2.5 rounded-xl border border-ice/15 bg-white/[0.07] text-left transition-all duration-150',
          'hover:border-ice/30 hover:bg-white/[0.12]',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ice/50',
          collapsed ? 'px-2.5 py-2 lg:justify-center lg:p-1.5' : 'px-2.5 py-2'
        )}
      >
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[linear-gradient(135deg,#1A3D63_0%,#4A7FA7_100%)] text-[11px] font-bold text-cloud ring-1 ring-ice/30 shadow-xs"
        >
          {activeWorkspace ? (
            getWorkspaceMonogram(activeWorkspace.name)
          ) : (
            <Layers className="size-3.5" />
          )}
        </span>
        <span
          className={cn('min-w-0 flex-1', collapsed && 'lg:hidden')}
        >
          <span className="block truncate text-xs font-semibold text-cloud">
            {isLoading
              ? 'Loading spaces...'
              : activeWorkspace?.name || 'Personal space'}
          </span>
          <span className="block truncate text-[11px] text-ice/75">
            {activeWorkspace
              ? `${activeWorkspace.memberCount ?? 1} member${(activeWorkspace.memberCount ?? 1) === 1 ? '' : 's'}${activeWorkspace.myRole ? ` · ${activeWorkspace.myRole}` : ''}`
              : 'Create a workspace'}
          </span>
        </span>
        <ChevronsUpDown
          className={cn(
            'size-3.5 shrink-0 text-ice/65 transition-colors group-hover:text-cloud',
            collapsed && 'lg:hidden'
          )}
          aria-hidden="true"
        />
      </button>
    </DropdownMenuTrigger>
  )

  return (
    <DropdownMenu>
      {collapsed ? (
        <SimpleTooltip
          label={activeWorkspace?.name || 'Switch workspace'}
          side="right"
        >
          {trigger}
        </SimpleTooltip>
      ) : (
        trigger
      )}
      <DropdownMenuContent
        align={collapsed ? 'center' : 'start'}
        side={collapsed ? 'right' : 'bottom'}
        className="w-60"
      >
        <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-ink-muted">
          Workspaces
        </DropdownMenuLabel>
        {workspaces.length === 0 ? (
          <div className="px-2.5 py-2 text-xs text-ink-secondary">
            No team workspaces yet.
          </div>
        ) : (
          workspaces.map((ws) => {
            const isSelected = ws.id === activeWorkspace?.id
            return (
              <DropdownMenuItem
                key={ws.id}
                onSelect={() => onSelect(ws.id)}
                className="flex items-center gap-2.5"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-6 shrink-0 items-center justify-center rounded-md text-[10px] font-semibold',
                    isSelected
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-surface-muted text-ink-secondary'
                  )}
                >
                  {getWorkspaceMonogram(ws.name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-ink-primary">
                    {ws.name}
                  </span>
                  {ws.myRole ? (
                    <span className="block text-[10px] capitalize text-ink-muted">
                      {ws.myRole}
                    </span>
                  ) : null}
                </span>
                {isSelected ? (
                  <Check className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                ) : null}
              </DropdownMenuItem>
            )
          })
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/workspaces" className="flex items-center gap-2 text-xs">
            <Plus className="size-3.5" aria-hidden="true" />
            <span>Manage or create workspace</span>
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
