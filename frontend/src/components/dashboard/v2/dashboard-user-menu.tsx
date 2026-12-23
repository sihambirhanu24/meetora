'use client'

import Link from 'next/link'
import { ChevronDown, LogOut, Palette, Settings, User as UserIcon } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { User } from '@/features/auth/types'

export interface DashboardUserMenuProps {
  user: User
  onSignOut: () => void
  signingOut?: boolean
}

export function DashboardUserMenu({
  user,
  onSignOut,
  signingOut = false,
}: DashboardUserMenuProps) {
  const fullName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Open profile menu"
          className="group inline-flex h-9 items-center gap-2 rounded-full border border-transparent p-0.5 pr-2 transition-colors hover:border-subtle hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          <Avatar src={user.profileImage} name={fullName} size="sm" />
          <span className="hidden max-w-[110px] truncate text-xs font-medium text-ink-primary md:inline">
            {user.firstName || fullName}
          </span>
          <ChevronDown
            className="hidden size-3.5 text-ink-muted transition-transform duration-150 group-data-[state=open]:rotate-180 md:inline"
            aria-hidden="true"
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col gap-0.5">
            <span className="truncate text-sm font-semibold text-ink-primary">
              {fullName}
            </span>
            <span className="truncate text-xs text-ink-muted">{user.email}</span>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/profile">
            <UserIcon aria-hidden="true" />
            <span>Profile</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings aria-hidden="true" />
            <span>Settings</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings?tab=appearance">
            <Palette aria-hidden="true" />
            <span>Appearance</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={signingOut}
          onSelect={(e) => {
            e.preventDefault()
            onSignOut()
          }}
          className="text-danger-foreground focus:bg-danger-soft focus:text-danger-foreground"
        >
          <LogOut aria-hidden="true" />
          <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
