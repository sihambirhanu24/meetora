'use client'

import * as React from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  Check,
  Layers,
  Mail,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react'
import { MeetoraShell } from '@/components/layout/meetora-shell'
import { PageHeader } from '@/components/layout/page-header'
import { Badge, RoleBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState, InlineErrorBanner } from '@/components/ui/error-state'
import { Input } from '@/components/ui/input'
import { SkeletonCard, SkeletonPageHeader } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/toaster'
import { AuthGuard } from '@/features/auth/components/auth-guard'
import { useAuth } from '@/features/auth/hooks/use-auth'
import {
  useCreateWorkspace,
  useMyInvitations,
  useRespondToInvitation,
  useWorkspaces,
} from '@/features/workspaces/hooks/use-workspaces'
import { extractApiError } from '@/lib/api/error'
import { cn } from '@/lib/utils/cn'

function monogram(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'W'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

function WorkspacesContent() {
  const { user } = useAuth()
  const {
    data: workspaces = [],
    isLoading,
    error,
    refetch,
  } = useWorkspaces()
  const { data: myInvitations = [] } = useMyInvitations()
  const respondInvitation = useRespondToInvitation()
  const createWorkspace = useCreateWorkspace()

  const [query, setQuery] = React.useState('')
  const [createOpen, setCreateOpen] = React.useState(false)
  const [name, setName] = React.useState('')
  const [description, setDescription] = React.useState('')
  const [isPublic, setIsPublic] = React.useState(false)
  const [formError, setFormError] = React.useState<string | null>(null)
  const [busyInvId, setBusyInvId] = React.useState<string | null>(null)

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return workspaces
    return workspaces.filter(
      (ws) =>
        ws.name.toLowerCase().includes(q) ||
        (ws.description || '').toLowerCase().includes(q) ||
        ws.slug.toLowerCase().includes(q)
    )
  }, [workspaces, query])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (!name.trim()) {
      setFormError('Workspace name is required.')
      return
    }
    try {
      await createWorkspace.mutateAsync({
        name: name.trim(),
        description: description.trim() || undefined,
        isPublic,
      })
      setName('')
      setDescription('')
      setIsPublic(false)
      setCreateOpen(false)
      toast.success('Workspace created')
    } catch (err) {
      const parsed = extractApiError(err, 'Could not create workspace')
      if (parsed.code === 'EMAIL_NOT_VERIFIED') {
        setFormError(
          'Verify your email address in Settings → Security before creating a workspace.'
        )
      } else {
        setFormError(parsed.message)
      }
    }
  }

  const handleRespond = async (
    invitationId: string,
    status: 'accepted' | 'declined'
  ) => {
    setBusyInvId(invitationId)
    try {
      await respondInvitation.mutateAsync({
        invitationId,
        data: { status },
      })
      toast.success(
        status === 'accepted'
          ? 'Joined workspace'
          : 'Workspace invitation declined'
      )
    } catch (err) {
      toast.error(
        extractApiError(err, 'Could not respond to invitation').message
      )
    } finally {
      setBusyInvId(null)
    }
  }

  return (
    <MeetoraShell>
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Workspaces"
          description="Organize your teams, manage roles and invitations, and collaborate in dedicated spaces."
          actions={
            <Button
              type="button"
              size="sm"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="size-4" aria-hidden="true" />
              Create workspace
            </Button>
          }
        />

        {/* Pending Invitations Received */}
        {myInvitations.length > 0 ? (
          <Card className="border-primary/25 bg-accent-soft/25">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Mail className="size-4 text-primary" aria-hidden="true" />
                Pending workspace invitations
                <Badge variant="primary">{myInvitations.length}</Badge>
              </CardTitle>
              <CardDescription>
                Accept an invitation to join your teammates&apos; workspace.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-subtle overflow-hidden rounded-xl border border-subtle bg-surface">
                {myInvitations.map((inv) => {
                  const busy = busyInvId === inv.id
                  return (
                    <li
                      key={inv.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-semibold text-ink-primary">
                            {inv.workspace?.name || 'Workspace'}
                          </span>
                          <RoleBadge role={inv.role} />
                        </div>
                        <p className="mt-0.5 text-xs text-ink-secondary">
                          Invited by {inv.inviter.firstName}{' '}
                          {inv.inviter.lastName}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 self-end sm:self-center">
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy}
                          onClick={() => handleRespond(inv.id, 'accepted')}
                        >
                          <Check className="size-3.5" aria-hidden="true" />
                          Accept
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          className="text-danger-foreground hover:bg-danger-soft hover:text-danger-foreground"
                          onClick={() => handleRespond(inv.id, 'declined')}
                        >
                          <X className="size-3.5" aria-hidden="true" />
                          Decline
                        </Button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </CardContent>
          </Card>
        ) : null}

        {/* Search */}
        <div className="relative max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search workspaces..."
            aria-label="Search workspaces"
            className="h-9 w-full rounded-lg border border-subtle bg-surface pl-9 pr-3 text-xs text-ink-primary placeholder:text-ink-muted transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/25"
          />
        </div>

        {/* Grid */}
        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : error ? (
          <ErrorState
            title="Could not load workspaces"
            onRetry={() => refetch()}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Layers className="size-5" aria-hidden="true" />}
            title={query ? 'No matching workspaces' : 'No workspaces yet'}
            description={
              query
                ? `No workspaces matched "${query}".`
                : 'Create your first workspace to invite teammates and manage roles.'
            }
            action={
              !query ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Create workspace
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((ws) => (
              <Link
                key={ws.id}
                href={`/workspaces/${ws.id}`}
                className="group focus-visible:outline-none"
              >
                <Card className="flex h-full flex-col transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-primary/35 group-hover:shadow-md group-focus-visible:ring-2 group-focus-visible:ring-ring/40">
                  <CardContent className="flex flex-1 flex-col gap-4 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <span
                        aria-hidden="true"
                        className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-gradient text-xs font-bold text-white shadow-sm"
                      >
                        {monogram(ws.name)}
                      </span>
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <RoleBadge role={ws.myRole || 'member'} />
                        <Badge variant={ws.isPublic ? 'info' : 'default'}>
                          {ws.isPublic ? 'Public' : 'Private'}
                        </Badge>
                      </div>
                    </div>

                    <div className="min-w-0">
                      <h2 className="truncate text-base font-semibold text-ink-primary transition-colors group-hover:text-primary">
                        {ws.name}
                      </h2>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                        {ws.description || 'Team collaboration workspace'}
                      </p>
                    </div>

                    <div className="mt-auto flex items-center justify-between border-t border-subtle pt-3.5 text-xs text-ink-secondary">
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <Users className="size-3.5 text-ink-muted" aria-hidden="true" />
                        {ws.memberCount ?? 1} member
                        {(ws.memberCount ?? 1) === 1 ? '' : 's'}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-primary">
                        Open
                        <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Create Workspace Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent size="sm">
          <form onSubmit={handleCreate} noValidate>
            <DialogHeader>
              <DialogTitle>Create workspace</DialogTitle>
              <DialogDescription>
                Give your team a dedicated space for meetings and messaging.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-4">
              {formError ? <InlineErrorBanner message={formError} /> : null}
              {!user?.emailVerified ? (
                <p className="rounded-lg border border-warning/25 bg-warning-soft/60 px-3 py-2 text-xs text-warning-foreground">
                  Verify your email in Settings → Security to unlock workspace
                  creation.
                </p>
              ) : null}
              <Input
                label="Workspace name"
                placeholder="e.g. Product Design"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={100}
                required
                autoFocus
              />
              <Textarea
                label="Description (optional)"
                placeholder="What is this workspace for?"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                maxLength={500}
              />
              <div className="flex items-start justify-between gap-4 rounded-xl border border-subtle bg-surface-muted/50 p-3">
                <div>
                  <div className="text-xs font-medium text-ink-primary">
                    Public workspace
                  </div>
                  <p className="mt-0.5 text-[11px] text-ink-secondary">
                    Private workspaces are visible only to invited members.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isPublic}
                  aria-label="Public workspace"
                  onClick={() => setIsPublic((v) => !v)}
                  className={cn(
                    'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                    isPublic ? 'bg-primary' : 'bg-strong'
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'inline-block size-5 rounded-full bg-white shadow-xs transition-transform',
                      isPublic ? 'translate-x-5' : 'translate-x-0'
                    )}
                  />
                </button>
              </div>
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                disabled={createWorkspace.isPending}
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                isLoading={createWorkspace.isPending}
                disabled={!user?.emailVerified}
              >
                Create workspace
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </MeetoraShell>
  )
}

export default function WorkspacesPage() {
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
        <WorkspacesContent />
      </AuthGuard>
    </React.Suspense>
  )
}
