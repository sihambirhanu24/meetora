'use client'

import * as React from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Video,
  Mic,
  MonitorUp,
  Hand,
  MessageSquare,
  Users,
  PhoneOff,
  Calendar,
  Layers,
  Send,
  ShieldCheck,
  Clock,
} from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { MOTION_EASE, TRANSITION_SPRING } from '@/lib/motion'

type PreviewTab = 'meeting' | 'workspace' | 'messaging'

const PREVIEW_TABS: ReadonlyArray<{
  id: PreviewTab
  label: string
  icon: React.ComponentType<{ className?: string }>
}> = [
  { id: 'meeting', label: 'Meeting Room', icon: Video },
  { id: 'workspace', label: 'Workspace Hub', icon: Layers },
  { id: 'messaging', label: 'Team Messaging', icon: MessageSquare },
]

function MeetingPreview() {
  return (
    <div className="dark rounded-xl border border-subtle bg-canvas p-3 sm:p-4 text-ink-primary">
      {/* Top bar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-danger-soft px-2.5 py-0.5 text-[11px] font-semibold text-danger-foreground border border-danger/25">
            <span className="size-1.5 rounded-full bg-danger animate-pulse-soft" />
            Live
          </span>
          <span className="truncate text-sm font-semibold text-ink-primary">
            Quarterly Planning Sync
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs text-ink-muted font-mono tabular-nums">
          <Clock className="size-3.5" aria-hidden="true" />
          <span>24:18</span>
        </div>
      </div>

      {/* Stage + right chat drawer */}
      <div className="grid gap-3 lg:grid-cols-[1fr_240px]">
        {/* Adaptive video tiles */}
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
          <div className="relative flex aspect-[16/10] flex-col items-center justify-center rounded-xl border-2 border-primary bg-surface-muted overflow-hidden">
            <div className="flex size-12 sm:size-14 items-center justify-center rounded-full bg-accent-gradient text-sm sm:text-base font-semibold text-white shadow-glow">
              HO
            </div>
            <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between">
              <span className="rounded-md bg-navy/80 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
                Host · Speaking
              </span>
              <span className="inline-flex size-6 items-center justify-center rounded-md bg-navy/80 text-success backdrop-blur-sm">
                <Mic className="size-3" aria-hidden="true" />
              </span>
            </div>
          </div>

          <div className="relative flex aspect-[16/10] flex-col items-center justify-center rounded-xl border border-subtle bg-surface overflow-hidden">
            <div className="flex size-12 sm:size-14 items-center justify-center rounded-full bg-accent-soft text-sm sm:text-base font-semibold text-accent-soft-foreground border border-primary/20">
              DE
            </div>
            <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between">
              <span className="rounded-md bg-navy/80 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
                Design Lead
              </span>
              <span className="inline-flex size-6 items-center justify-center rounded-md bg-navy/80 text-ink-secondary backdrop-blur-sm">
                <Mic className="size-3" aria-hidden="true" />
              </span>
            </div>
          </div>

          <div className="relative flex aspect-[16/10] flex-col items-center justify-center rounded-xl border border-subtle bg-surface overflow-hidden">
            <div className="flex size-12 sm:size-14 items-center justify-center rounded-full bg-info-soft text-sm sm:text-base font-semibold text-info-foreground border border-info/20">
              EN
            </div>
            <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between">
              <span className="rounded-md bg-navy/80 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
                Engineering
              </span>
              <span className="inline-flex size-6 items-center justify-center rounded-md bg-warning-soft text-warning backdrop-blur-sm">
                <Hand className="size-3" aria-hidden="true" />
              </span>
            </div>
          </div>

          <div className="relative flex aspect-[16/10] flex-col items-center justify-center rounded-xl border border-subtle bg-surface overflow-hidden">
            <div className="flex size-12 sm:size-14 items-center justify-center rounded-full bg-success-soft text-sm sm:text-base font-semibold text-success-foreground border border-success/20">
              OP
            </div>
            <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between">
              <span className="rounded-md bg-navy/80 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
                Operations
              </span>
              <span className="inline-flex size-6 items-center justify-center rounded-md bg-navy/80 text-ink-secondary backdrop-blur-sm">
                <Mic className="size-3" aria-hidden="true" />
              </span>
            </div>
          </div>
        </div>

        {/* In-meeting live chat drawer preview */}
        <div className="hidden lg:flex flex-col rounded-xl border border-subtle bg-surface p-3">
          <div className="mb-3 flex items-center justify-between border-b border-subtle pb-2">
            <span className="text-xs font-semibold text-ink-primary">
              In-Meeting Chat
            </span>
            <span className="text-[10px] font-medium text-ink-muted">
              Saved
            </span>
          </div>
          <div className="flex flex-1 flex-col gap-2.5 text-left text-xs">
            <div className="rounded-lg bg-surface-muted p-2.5">
              <div className="mb-0.5 font-semibold text-ink-primary">Host</div>
              <p className="text-ink-secondary leading-relaxed">
                Sharing the roadmap priorities for next sprint.
              </p>
            </div>
            <div className="rounded-lg bg-surface-muted p-2.5">
              <div className="mb-0.5 font-semibold text-ink-primary">Design</div>
              <p className="text-ink-secondary leading-relaxed">
                Updated theme contrast notes are ready in the workspace.
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-subtle bg-surface-muted px-2.5 py-1.5 text-[11px] text-ink-muted">
            <span className="flex-1 truncate">Write a message...</span>
            <Send className="size-3.5 text-primary" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* Floating pill toolbar */}
      <div className="mt-3 flex items-center justify-center">
        <div className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full border border-subtle bg-surface-muted px-3 py-1.5 shadow-lg">
          <span className="inline-flex size-8 items-center justify-center rounded-full bg-surface-elevated text-ink-primary">
            <Mic className="size-3.5" aria-hidden="true" />
          </span>
          <span className="inline-flex size-8 items-center justify-center rounded-full bg-surface-elevated text-ink-primary">
            <Video className="size-3.5" aria-hidden="true" />
          </span>
          <span className="inline-flex size-8 items-center justify-center rounded-full bg-surface-elevated text-primary">
            <MonitorUp className="size-3.5" aria-hidden="true" />
          </span>
          <span className="inline-flex size-8 items-center justify-center rounded-full bg-surface-elevated text-ink-primary">
            <Hand className="size-3.5" aria-hidden="true" />
          </span>
          <span className="inline-flex size-8 items-center justify-center rounded-full bg-surface-elevated text-ink-primary">
            <Users className="size-3.5" aria-hidden="true" />
          </span>
          <span className="mx-0.5 h-5 w-px bg-subtle" />
          <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-danger px-3 text-xs font-medium text-white">
            <PhoneOff className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Leave</span>
          </span>
        </div>
      </div>
    </div>
  )
}

function WorkspacePreview() {
  return (
    <div className="rounded-xl border border-subtle bg-surface p-4 sm:p-5 text-left">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle pb-4">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-accent-soft text-primary font-semibold text-sm border border-primary/15">
            PT
          </div>
          <div>
            <div className="text-sm font-semibold text-ink-primary">
              Product Team Workspace
            </div>
            <div className="text-xs text-ink-muted">
              Role-based access · Owner, Admin &amp; Member permissions
            </div>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent-soft-foreground">
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          RBAC Enabled
        </span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-subtle bg-canvas p-3.5">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-muted">
            <Calendar className="size-3.5 text-primary" aria-hidden="true" />
            <span>Upcoming Calls</span>
          </div>
          <div className="mt-2 text-sm font-semibold text-ink-primary">
            Weekly Architecture Review
          </div>
          <div className="mt-0.5 text-xs text-ink-secondary">
            Timezone-aware invite sent
          </div>
        </div>

        <div className="rounded-xl border border-subtle bg-canvas p-3.5">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-muted">
            <Users className="size-3.5 text-accent" aria-hidden="true" />
            <span>Team Members</span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            {['Owner', 'Admin', 'Member'].map((role) => (
              <span
                key={role}
                className="rounded-full border border-subtle bg-surface px-2 py-0.5 text-[11px] font-medium text-ink-secondary"
              >
                {role}
              </span>
            ))}
          </div>
          <div className="mt-2 text-xs text-ink-secondary">
            Email invite acceptance flow
          </div>
        </div>

        <div className="rounded-xl border border-subtle bg-canvas p-3.5">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-muted">
            <Video className="size-3.5 text-success" aria-hidden="true" />
            <span>Personal Room</span>
          </div>
          <div className="mt-2 font-mono text-xs font-medium text-ink-primary truncate">
            /meetings/room/your-slug
          </div>
          <div className="mt-1 text-xs text-ink-secondary">
            Reusable instant meeting link
          </div>
        </div>
      </div>
    </div>
  )
}

function MessagingPreview() {
  return (
    <div className="grid gap-3 rounded-xl border border-subtle bg-surface p-4 sm:grid-cols-[210px_1fr] text-left">
      <div className="flex flex-col gap-1.5 border-b border-subtle pb-3 sm:border-b-0 sm:border-r sm:pb-0 sm:pr-3">
        <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          Conversations
        </div>
        {[
          { name: 'Design Feedback', meta: 'Group · 4 members', active: true },
          { name: 'Sprint Kickoff', meta: 'Direct thread', active: false },
          { name: 'Launch Checklist', meta: 'Group · 3 members', active: false },
        ].map((item) => (
          <div
            key={item.name}
            className={cn(
              'rounded-lg px-2.5 py-2 transition-colors',
              item.active
                ? 'bg-accent-soft border border-primary/15'
                : 'hover:bg-surface-muted'
            )}
          >
            <div className="text-xs font-semibold text-ink-primary">
              {item.name}
            </div>
            <div className="text-[11px] text-ink-muted">{item.meta}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-col justify-between gap-3">
        <div className="flex flex-col gap-2.5">
          <div className="max-w-[85%] rounded-xl rounded-tl-sm bg-surface-muted px-3.5 py-2.5 text-xs text-ink-primary">
            <div className="mb-1 font-semibold text-ink-secondary">
              Thread persisted in PostgreSQL
            </div>
            Before we start the call, let&apos;s confirm the updated agenda items.
          </div>
          <div className="ml-auto max-w-[85%] rounded-xl rounded-tr-sm bg-primary px-3.5 py-2.5 text-xs text-primary-foreground">
            Confirmed — opening the meeting room in a minute so we can walk through it together.
          </div>
        </div>
        <div className="flex items-center justify-between rounded-lg border border-subtle bg-canvas px-3 py-2 text-xs text-ink-muted">
          <span>Reply to Design Feedback...</span>
          <Send className="size-3.5 text-primary" aria-hidden="true" />
        </div>
      </div>
    </div>
  )
}

export function ProductPreview() {
  const [activeTab, setActiveTab] = React.useState<PreviewTab>('meeting')

  return (
    <div className="mx-auto mt-12 w-full max-w-5xl sm:mt-16">
      <div className="rounded-2xl border border-subtle bg-surface/90 p-2 sm:p-3 shadow-xl">
        {/* Window chrome + interactive view tabs */}
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-3 px-2 pt-1">
          <div className="hidden sm:flex items-center gap-1.5" aria-hidden="true">
            <span className="size-2.5 rounded-full bg-strong" />
            <span className="size-2.5 rounded-full bg-strong" />
            <span className="size-2.5 rounded-full bg-strong" />
          </div>

          <div
            role="tablist"
            aria-label="Product interface previews"
            className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-subtle bg-surface-muted p-1"
          >
            {PREVIEW_TABS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id
              return (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setActiveTab(id)}
                  className={cn(
                    'relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                    active ? 'text-ink-primary' : 'text-ink-secondary hover:text-ink-primary'
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="preview-active-tab"
                      transition={TRANSITION_SPRING}
                      className="absolute inset-0 rounded-lg bg-surface shadow-xs border border-subtle"
                    />
                  ) : null}
                  <Icon className="relative z-10 size-3.5" aria-hidden="true" />
                  <span className="relative z-10">{label}</span>
                </button>
              )
            })}
          </div>

          <span className="text-[11px] font-medium text-ink-muted">
            Interactive UI preview
          </span>
        </div>

        {/* Active preview panel */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            role="tabpanel"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2, ease: MOTION_EASE }}
          >
            {activeTab === 'meeting' ? (
              <MeetingPreview />
            ) : activeTab === 'workspace' ? (
              <WorkspacePreview />
            ) : (
              <MessagingPreview />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}
