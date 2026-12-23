'use client'

import * as React from 'react'
import dynamic from 'next/dynamic'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  Bell,
  Building2,
  Palette,
  Shield,
  SlidersHorizontal,
  User as UserIcon,
} from 'lucide-react'
import { MeetoraShell, PageHeader } from '@/components/layout'
import { ProfileSettingsPanel } from '@/components/settings/v2/profile-settings-panel'
import { SkeletonCard, SkeletonPageHeader } from '@/components/ui/skeleton'
import { AuthGuard } from '@/features/auth/components/auth-guard'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { cn } from '@/lib/utils/cn'

const TabFallback = () => (
  <div className="flex flex-col gap-5">
    <SkeletonCard />
    <SkeletonCard />
  </div>
)

const AppearanceSettingsPanel = dynamic(
  () =>
    import('@/components/settings/v2/appearance-settings-panel').then(
      (mod) => mod.AppearanceSettingsPanel
    ),
  { loading: TabFallback }
)

const NotificationSettings = dynamic(
  () =>
    import('@/components/settings/NotificationSettings').then(
      (mod) => mod.NotificationSettings
    ),
  { loading: TabFallback }
)

const MeetingPreferencesPanel = dynamic(
  () =>
    import('@/components/settings/v2/meeting-preferences-panel').then(
      (mod) => mod.MeetingPreferencesPanel
    ),
  { loading: TabFallback }
)

const SecuritySettingsPanel = dynamic(
  () =>
    import('@/components/settings/v2/security-settings-panel').then(
      (mod) => mod.SecuritySettingsPanel
    ),
  { loading: TabFallback }
)

const WorkspaceSettingsPanel = dynamic(
  () =>
    import('@/components/settings/v2/workspace-settings-panel').then(
      (mod) => mod.WorkspaceSettingsPanel
    ),
  { loading: TabFallback }
)

type SettingsTab =
  | 'profile'
  | 'appearance'
  | 'notifications'
  | 'meetings'
  | 'security'
  | 'workspaces'

const VALID_TABS = new Set<SettingsTab>([
  'profile',
  'appearance',
  'notifications',
  'meetings',
  'security',
  'workspaces',
])

const TAB_SECTIONS: Array<{
  heading: string
  items: Array<{
    id: SettingsTab
    label: string
    description: string
    icon: React.ComponentType<{ className?: string }>
  }>
}> = [
  {
    heading: 'Account',
    items: [
      {
        id: 'profile',
        label: 'Profile',
        description: 'Name, photo, and bio',
        icon: UserIcon,
      },
      {
        id: 'security',
        label: 'Security',
        description: 'Password, Google & sessions',
        icon: Shield,
      },
    ],
  },
  {
    heading: 'Preferences',
    items: [
      {
        id: 'appearance',
        label: 'Appearance',
        description: 'Light, dark, or system theme',
        icon: Palette,
      },
      {
        id: 'notifications',
        label: 'Notifications',
        description: 'Channels & reminders',
        icon: Bell,
      },
      {
        id: 'meetings',
        label: 'Audio & Video',
        description: 'Browser-local join defaults',
        icon: SlidersHorizontal,
      },
    ],
  },
  {
    heading: 'Organization',
    items: [
      {
        id: 'workspaces',
        label: 'Workspaces',
        description: 'Members, roles & invites',
        icon: Building2,
      },
    ],
  },
]

const ALL_TABS = TAB_SECTIONS.flatMap((section) => section.items)

function SettingsContent() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { user } = useAuth()

  const rawTab = searchParams.get('tab') as SettingsTab | null
  const activeTab: SettingsTab =
    rawTab && VALID_TABS.has(rawTab) ? rawTab : 'profile'

  const handleSelectTab = (tab: SettingsTab) => {
    const next = new URLSearchParams(searchParams.toString())
    next.set('tab', tab)
    // Clear one-time OAuth redirect feedback when navigating away from Security
    if (tab !== 'security') {
      next.delete('google')
      next.delete('error')
    }
    router.replace(`${pathname}?${next.toString()}`, { scroll: false })
  }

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
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Settings"
          description="Manage your account, security, preferences, and workspace settings."
        />

        {/* Mobile / tablet horizontal scrollable tab pills */}
        <nav
          aria-label="Settings sections"
          className="flex gap-1.5 overflow-x-auto pb-1 lg:hidden"
        >
          {ALL_TABS.map((tab) => {
            const Icon = tab.icon
            const selected = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={selected ? 'page' : undefined}
                onClick={() => handleSelectTab(tab.id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                  selected
                    ? 'border-primary/25 bg-accent-soft text-accent-soft-foreground'
                    : 'border-subtle bg-surface text-ink-secondary hover:border-strong hover:text-ink-primary'
                )}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          {/* Desktop vertical rail */}
          <aside className="hidden lg:sticky lg:top-[calc(var(--header-height)+1.5rem)] lg:block lg:w-60 lg:shrink-0">
            <nav
              aria-label="Settings navigation"
              className="flex flex-col gap-5 rounded-2xl border border-subtle bg-surface p-3 shadow-xs"
            >
              {TAB_SECTIONS.map((section) => (
                <div key={section.heading} className="flex flex-col gap-1">
                  <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    {section.heading}
                  </div>
                  {section.items.map((tab) => {
                    const Icon = tab.icon
                    const selected = activeTab === tab.id
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        aria-current={selected ? 'page' : undefined}
                        onClick={() => handleSelectTab(tab.id)}
                        className={cn(
                          'flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                          selected
                            ? 'bg-accent-soft text-accent-soft-foreground'
                            : 'text-ink-secondary hover:bg-surface-muted hover:text-ink-primary'
                        )}
                      >
                        <Icon
                          className={cn(
                            'mt-0.5 size-4 shrink-0',
                            selected ? 'text-primary' : 'text-ink-muted'
                          )}
                          aria-hidden="true"
                        />
                        <span className="min-w-0">
                          <span
                            className={cn(
                              'block text-sm leading-tight',
                              selected ? 'font-semibold' : 'font-medium'
                            )}
                          >
                            {tab.label}
                          </span>
                          <span className="mt-0.5 block truncate text-[11px] text-ink-muted">
                            {tab.description}
                          </span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              ))}
            </nav>
          </aside>

          {/* Active panel */}
          <div className="min-w-0 flex-1">
            {activeTab === 'profile' ? (
              <ProfileSettingsPanel user={user} />
            ) : null}
            {activeTab === 'appearance' ? <AppearanceSettingsPanel /> : null}
            {activeTab === 'notifications' ? <NotificationSettings /> : null}
            {activeTab === 'meetings' ? <MeetingPreferencesPanel /> : null}
            {activeTab === 'security' ? (
              <SecuritySettingsPanel user={user} />
            ) : null}
            {activeTab === 'workspaces' ? (
              <WorkspaceSettingsPanel user={user} />
            ) : null}
          </div>
        </div>
      </div>
    </MeetoraShell>
  )
}

export default function SettingsPage() {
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
        <SettingsContent />
      </AuthGuard>
    </React.Suspense>
  )
}
