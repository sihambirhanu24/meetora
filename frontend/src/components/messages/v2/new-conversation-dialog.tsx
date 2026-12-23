'use client'

import * as React from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { formatDistanceToNow } from 'date-fns'
import {
  Check,
  Clock,
  Layers,
  Loader2,
  Mail,
  MessageSquare,
  Search,
  Send,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { InlineErrorBanner } from '@/components/ui/error-state'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/toaster'
import { useAuth } from '@/features/auth/hooks/use-auth'
import {
  messagesKeys,
  useConversations,
  useCreateConversation,
  useSearchContacts,
} from '@/features/messages/hooks/use-messages'
import type { ContactUser } from '@/features/messages/types'
import {
  workspacesApi,
  type WorkspaceInvitation,
} from '@/features/workspaces/api/workspaces-api'
import { useWorkspaces } from '@/features/workspaces/hooks/use-workspaces'
import { extractApiError } from '@/lib/api/error'
import { cn } from '@/lib/utils/cn'
import { getConversationDisplay } from './conversation-helpers'

type ModalTab = 'people' | 'teammates' | 'existing' | 'invitations'

export interface NewConversationDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (conversationId: string) => void
  workspaceId?: string
}

/**
 * Complete real-data People Discovery, Workspace Invitations, Existing Threads,
 * and Direct/Group Conversation Builder (zero mock users, privacy-safe email masking).
 */
export function NewConversationDialog({
  open,
  onOpenChange,
  onCreated,
  workspaceId,
}: NewConversationDialogProps) {
  const { user: currentUser } = useAuth()
  const queryClient = useQueryClient()

  const [tab, setTab] = React.useState<ModalTab>('people')
  const [search, setSearch] = React.useState('')
  const [groupMode, setGroupMode] = React.useState(false)
  const [groupName, setGroupName] = React.useState('')
  const [selected, setSelected] = React.useState<ContactUser[]>([])
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  // Inline invite controls
  const [inviteTargetUser, setInviteTargetUser] =
    React.useState<ContactUser | null>(null)
  const [inviteWorkspaceId, setInviteWorkspaceId] = React.useState<string>('')
  const [inviteEmail, setInviteEmail] = React.useState('')
  const [inviteRole, setInviteRole] = React.useState<'member' | 'guest' | 'admin'>(
    'member'
  )
  const [busyActionId, setBusyActionId] = React.useState<string | null>(null)

  // Real queries
  const {
    data: allContacts = [],
    isLoading: contactsLoading,
    error: contactsError,
    refetch: refetchContacts,
  } = useSearchContacts(search, open, 'all')

  const { data: conversations = [], isLoading: convsLoading } = useConversations(
    workspaceId
  )
  const { data: workspaces = [] } = useWorkspaces()

  const adminWorkspaces = React.useMemo(
    () =>
      workspaces.filter(
        (w) =>
          w.ownerId === currentUser?.id ||
          w.myRole === 'owner' ||
          w.myRole === 'admin'
      ),
    [workspaces, currentUser?.id]
  )

  React.useEffect(() => {
    if (!inviteWorkspaceId && adminWorkspaces.length > 0) {
      setInviteWorkspaceId(
        workspaceId && adminWorkspaces.some((w) => w.id === workspaceId)
          ? workspaceId
          : adminWorkspaces[0].id
      )
    }
  }, [adminWorkspaces, inviteWorkspaceId, workspaceId])

  const {
    data: receivedInvites = [],
    isLoading: receivedLoading,
    refetch: refetchReceived,
  } = useQuery({
    queryKey: ['my-workspace-invitations'],
    queryFn: workspacesApi.getMyInvitations,
    enabled: open,
  })

  const {
    data: sentInvites = [],
    isLoading: sentLoading,
    refetch: refetchSent,
  } = useQuery({
    queryKey: ['sent-workspace-invitations', adminWorkspaces.map((w) => w.id)],
    queryFn: async (): Promise<
      Array<WorkspaceInvitation & { workspaceName: string; workspaceId: string }>
    > => {
      const lists = await Promise.all(
        adminWorkspaces.map(async (ws) => {
          try {
            const rows = await workspacesApi.getWorkspaceInvitations(ws.id)
            return rows.map((r) => ({
              ...r,
              workspaceId: ws.id,
              workspaceName: ws.name,
            }))
          } catch {
            return []
          }
        })
      )
      return lists.flat().filter((inv) => inv.status === 'pending')
    },
    enabled: open && adminWorkspaces.length > 0,
  })

  const createMutation = useCreateConversation()

  // Reset state on close
  React.useEffect(() => {
    if (!open) {
      setSearch('')
      setGroupMode(false)
      setGroupName('')
      setSelected([])
      setInviteTargetUser(null)
      setInviteEmail('')
      setErrorMessage(null)
    }
  }, [open])

  const teammates = React.useMemo(
    () => allContacts.filter((c) => c.relationship === 'teammate'),
    [allContacts]
  )

  const filteredExisting = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return conversations
    return conversations.filter((conv) => {
      const disp = getConversationDisplay(conv, currentUser?.id ?? '')
      return (
        disp.title.toLowerCase().includes(q) ||
        conv.participants.some((p) =>
          `${p.user.firstName} ${p.user.lastName}`.toLowerCase().includes(q)
        )
      )
    })
  }, [conversations, search, currentUser?.id])

  const pendingInvitesCount = receivedInvites.length + sentInvites.length

  const refreshAfterMutation = async () => {
    await Promise.all([
      refetchContacts(),
      refetchReceived(),
      refetchSent(),
      queryClient.invalidateQueries({ queryKey: ['workspaces'] }),
      queryClient.invalidateQueries({ queryKey: ['my-workspace-invitations'] }),
      queryClient.invalidateQueries({ queryKey: messagesKeys.conversations() }),
    ])
  }

  const startDirectMessage = async (contact: ContactUser) => {
    setErrorMessage(null)
    if (contact.existingDirectConversationId) {
      onCreated(contact.existingDirectConversationId)
      onOpenChange(false)
      return
    }
    setBusyActionId(`dm-${contact.id}`)
    try {
      const conv = await createMutation.mutateAsync({
        type: 'direct',
        participantIds: [contact.id],
      })
      toast.success(
        `Opened chat with ${contact.firstName} ${contact.lastName}`
      )
      onCreated(conv.id)
      onOpenChange(false)
    } catch (err) {
      setErrorMessage(extractApiError(err, 'Could not start conversation.').message)
    } finally {
      setBusyActionId(null)
    }
  }

  const toggleGroupSelection = (contact: ContactUser) => {
    setErrorMessage(null)
    setSelected((prev) =>
      prev.some((u) => u.id === contact.id)
        ? prev.filter((u) => u.id !== contact.id)
        : [...prev, contact]
    )
  }

  const handleCreateGroup = async () => {
    setErrorMessage(null)
    if (selected.length < 2) {
      setErrorMessage('Select at least two teammates for a group chat.')
      return
    }
    const onlyMutualInWorkspace =
      workspaceId &&
      selected.every((s) =>
        s.mutualWorkspaces?.some((w) => w.id === workspaceId)
      )
    try {
      const conv = await createMutation.mutateAsync({
        type: 'group',
        name: groupName.trim() || undefined,
        workspaceId: onlyMutualInWorkspace ? workspaceId : undefined,
        participantIds: selected.map((u) => u.id),
      })
      toast.success('Group conversation created')
      onCreated(conv.id)
      onOpenChange(false)
    } catch (err) {
      setErrorMessage(
        extractApiError(err, 'Could not create group conversation.').message
      )
    }
  }

  const handleInviteUserToWorkspace = async (contact: ContactUser) => {
    if (!inviteWorkspaceId) {
      setErrorMessage('Create a workspace first before sending invitations.')
      return
    }
    setErrorMessage(null)
    setBusyActionId(`inv-${contact.id}`)
    try {
      await workspacesApi.inviteMember(inviteWorkspaceId, {
        userId: contact.id,
        role: inviteRole,
      })
      toast.success(
        `Invited ${contact.firstName} ${contact.lastName} to workspace`
      )
      setInviteTargetUser(null)
      await refreshAfterMutation()
    } catch (err) {
      setErrorMessage(extractApiError(err, 'Could not send invitation.').message)
    } finally {
      setBusyActionId(null)
    }
  }

  const handleInviteByEmail = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inviteWorkspaceId || !inviteEmail.trim()) return
    setErrorMessage(null)
    setBusyActionId('inv-email')
    try {
      await workspacesApi.inviteMember(inviteWorkspaceId, {
        email: inviteEmail.trim(),
        role: inviteRole,
      })
      toast.success(`Invitation sent to ${inviteEmail.trim()}`)
      setInviteEmail('')
      await refreshAfterMutation()
    } catch (err) {
      setErrorMessage(extractApiError(err, 'Could not send invitation.').message)
    } finally {
      setBusyActionId(null)
    }
  }

  const handleRespondInvite = async (
    invitationId: string,
    status: 'accepted' | 'declined'
  ) => {
    setErrorMessage(null)
    setBusyActionId(`resp-${invitationId}`)
    try {
      await workspacesApi.respondToInvitation(invitationId, { status })
      toast.success(
        status === 'accepted'
          ? 'Invitation accepted — you can now message workspace teammates!'
          : 'Invitation declined'
      )
      await refreshAfterMutation()
    } catch (err) {
      setErrorMessage(
        extractApiError(err, 'Could not respond to invitation.').message
      )
    } finally {
      setBusyActionId(null)
    }
  }

  const handleCancelSentInvite = async (wsId: string, invitationId: string) => {
    setErrorMessage(null)
    setBusyActionId(`cancel-${invitationId}`)
    try {
      await workspacesApi.cancelInvitation(wsId, invitationId)
      toast.success('Invitation cancelled')
      await refreshAfterMutation()
    } catch (err) {
      setErrorMessage(extractApiError(err, 'Could not cancel invitation.').message)
    } finally {
      setBusyActionId(null)
    }
  }

  const handleResendSentInvite = async (wsId: string, invitationId: string) => {
    setErrorMessage(null)
    setBusyActionId(`resend-${invitationId}`)
    try {
      await workspacesApi.resendInvitation(wsId, invitationId)
      toast.success('Invitation email resent')
      await refetchSent()
    } catch (err) {
      setErrorMessage(extractApiError(err, 'Could not resend invitation.').message)
    } finally {
      setBusyActionId(null)
    }
  }

  const tabs: Array<{
    id: ModalTab
    label: string
    icon: React.ComponentType<{ className?: string }>
    count?: number
  }> = [
    { id: 'people', label: 'People', icon: UserPlus, count: allContacts.length },
    { id: 'teammates', label: 'Teammates', icon: Users, count: teammates.length },
    {
      id: 'existing',
      label: 'Existing',
      icon: MessageSquare,
      count: conversations.length,
    },
    {
      id: 'invitations',
      label: 'Invitations',
      icon: Mail,
      count: pendingInvitesCount,
    },
  ]

  const renderPersonRow = (contact: ContactUser, allowGroupSelect: boolean) => {
    const fullName = `${contact.firstName} ${contact.lastName}`.trim()
    const isSelected = selected.some((u) => u.id === contact.id)
    const isInvitingThis = inviteTargetUser?.id === contact.id
    const alreadyInAllMyAdminWorkspaces =
      adminWorkspaces.length === 0 ||
      adminWorkspaces.every((ws) =>
        contact.mutualWorkspaces?.some((mw) => mw.id === ws.id)
      )

    return (
      <li
        key={contact.id}
        className={cn(
          'rounded-xl border p-3 transition-colors',
          isSelected
            ? 'border-primary/40 bg-accent-soft/60'
            : 'border-subtle bg-surface hover:border-strong'
        )}
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative shrink-0">
            <Avatar src={contact.profileImage} name={fullName} size="md" />
            <span
              title={contact.isOnline ? 'Online' : 'Offline'}
              aria-label={contact.isOnline ? 'Online' : 'Offline'}
              className={cn(
                'absolute -bottom-0.5 -right-0.5 size-3 rounded-full ring-2 ring-surface',
                contact.isOnline ? 'bg-success' : 'bg-ink-muted/45'
              )}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-sm font-semibold text-ink-primary">
                {fullName}
              </span>
              {contact.relationship === 'teammate' ? (
                <Badge variant="primary">Teammate</Badge>
              ) : (
                <Badge variant="outline">Meetora user</Badge>
              )}
              {contact.isOnline ? (
                <span className="text-[10px] font-medium text-success">
                  Online
                </span>
              ) : null}
            </div>
            <p className="truncate text-xs text-ink-secondary">
              {contact.jobTitle ? `${contact.jobTitle} · ` : ''}
              {contact.email}
            </p>
            {contact.mutualWorkspaces && contact.mutualWorkspaces.length > 0 ? (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {contact.mutualWorkspaces.map((ws) => (
                  <span
                    key={ws.id}
                    className="inline-flex items-center gap-1 rounded-md border border-subtle bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary"
                  >
                    <Layers className="size-2.5 text-primary" aria-hidden="true" />
                    {ws.name}
                  </span>
                ))}
              </div>
            ) : contact.pendingInvitation ? (
              <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-warning-foreground">
                <Clock className="size-3" aria-hidden="true" />
                {contact.pendingInvitation.direction === 'received'
                  ? `Invited you to ${contact.pendingInvitation.workspaceName}`
                  : `Invite pending for ${contact.pendingInvitation.workspaceName}`}
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {allowGroupSelect ? (
              <Button
                type="button"
                variant={isSelected ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => toggleGroupSelection(contact)}
              >
                {isSelected ? (
                  <>
                    <Check className="size-3.5" aria-hidden="true" />
                    Added
                  </>
                ) : (
                  'Select'
                )}
              </Button>
            ) : (
              <>
                {!alreadyInAllMyAdminWorkspaces && !contact.pendingInvitation ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setInviteTargetUser(isInvitingThis ? null : contact)
                    }
                  >
                    <UserPlus className="size-3.5" aria-hidden="true" />
                    Invite
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  isLoading={busyActionId === `dm-${contact.id}`}
                  onClick={() => startDirectMessage(contact)}
                >
                  <MessageSquare className="size-3.5" aria-hidden="true" />
                  {contact.existingDirectConversationId ? 'Open' : 'Message'}
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Inline workspace invite drawer */}
        {isInvitingThis && adminWorkspaces.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-subtle pt-3">
            <select
              aria-label="Select workspace"
              value={inviteWorkspaceId}
              onChange={(e) => setInviteWorkspaceId(e.target.value)}
              className="h-8 flex-1 min-w-[140px] rounded-lg border border-subtle bg-surface-muted px-2.5 text-xs text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              {adminWorkspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Select role"
              value={inviteRole}
              onChange={(e) =>
                setInviteRole(e.target.value as 'member' | 'guest' | 'admin')
              }
              className="h-8 rounded-lg border border-subtle bg-surface-muted px-2.5 text-xs text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <option value="member">Member</option>
              <option value="guest">Guest</option>
              <option value="admin">Admin</option>
            </select>
            <Button
              type="button"
              size="sm"
              isLoading={busyActionId === `inv-${contact.id}`}
              onClick={() => handleInviteUserToWorkspace(contact)}
            >
              <Send className="size-3" aria-hidden="true" />
              Send invite
            </Button>
          </div>
        ) : null}
      </li>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>People &amp; New Conversation</DialogTitle>
          <DialogDescription>
            Discover registered users, manage workspace invitations, open
            existing threads, or create direct and group chats.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="flex flex-col gap-4">
          {errorMessage ? <InlineErrorBanner message={errorMessage} /> : null}

          {/* 4 clearly distinguished tabs */}
          <div
            role="tablist"
            aria-label="People and messaging sections"
            className="grid grid-cols-2 gap-1 rounded-xl border border-subtle bg-surface-muted p-1 sm:grid-cols-4"
          >
            {tabs.map(({ id, label, icon: Icon, count }) => {
              const active = tab === id
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setTab(id)
                    setErrorMessage(null)
                    if (id !== 'teammates') setGroupMode(false)
                  }}
                  className={cn(
                    'inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors',
                    active
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'text-ink-secondary hover:bg-surface hover:text-ink-primary'
                  )}
                >
                  <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{label}</span>
                  {typeof count === 'number' && count > 0 ? (
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-surface text-ink-muted'
                      )}
                    >
                      {count}
                    </span>
                  ) : null}
                </button>
              )
            })}
          </div>

          {/* Search bar (for People / Teammates / Existing) */}
          {tab !== 'invitations' ? (
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-3 size-4 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  tab === 'existing'
                    ? 'Search existing conversations...'
                    : 'Search by name, email, or role...'
                }
                aria-label="Search people or conversations"
                className="h-10 w-full rounded-lg border border-subtle bg-canvas pl-9 pr-3 text-sm text-ink-primary placeholder:text-ink-muted focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
              />
            </div>
          ) : null}

          {/* Group Chat Builder toggle on Teammates tab */}
          {tab === 'teammates' && teammates.length >= 2 ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-ink-secondary">
                {groupMode
                  ? 'Select 2 or more teammates to create a group chat.'
                  : 'Message a teammate directly or start a group chat.'}
              </span>
              <Button
                type="button"
                variant={groupMode ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => {
                  setGroupMode((prev) => !prev)
                  setSelected([])
                }}
              >
                <Users className="size-3.5" aria-hidden="true" />
                {groupMode ? 'Cancel group' : 'New group chat'}
              </Button>
            </div>
          ) : null}

          {tab === 'teammates' && groupMode ? (
            <div className="flex flex-col gap-2">
              <Input
                placeholder="Optional group name (e.g. Launch Sync)"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                maxLength={80}
              />
              {selected.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {selected.map((u) => (
                    <span
                      key={u.id}
                      className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-soft-foreground"
                    >
                      {u.firstName} {u.lastName}
                      <button
                        type="button"
                        aria-label={`Remove ${u.firstName}`}
                        onClick={() => toggleGroupSelection(u)}
                      >
                        <X className="size-3" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Scrollable tab body */}
          <div className="max-h-[340px] overflow-y-auto pr-1 scrollbar-thin">
            {tab === 'people' ? (
              contactsLoading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-ink-muted">
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Loading registered users...
                </div>
              ) : contactsError ? (
                <InlineErrorBanner message="Could not load the people directory. Please try again." />
              ) : allContacts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-subtle bg-canvas px-4 py-10 text-center">
                  <UserPlus
                    className="mx-auto mb-2 size-6 text-ink-muted"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-ink-primary">
                    {search ? 'No matching users found' : 'No other users yet'}
                  </p>
                  <p className="mx-auto mt-1 max-w-sm text-xs text-ink-secondary">
                    Invite teammates by email from the Invitations tab or your
                    workspace settings so they can join Meetora and message you.
                  </p>
                </div>
              ) : (
                <ul className="flex flex-col gap-2">
                  {allContacts.map((c) => renderPersonRow(c, false))}
                </ul>
              )
            ) : tab === 'teammates' ? (
              contactsLoading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-ink-muted">
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Loading workspace teammates...
                </div>
              ) : teammates.length === 0 ? (
                <div className="rounded-xl border border-dashed border-subtle bg-canvas px-4 py-10 text-center">
                  <Users
                    className="mx-auto mb-2 size-6 text-ink-muted"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-ink-primary">
                    No mutual workspace teammates yet
                  </p>
                  <p className="mx-auto mt-1 max-w-sm text-xs text-ink-secondary">
                    Switch to the <strong>People</strong> tab to invite
                    registered users to a workspace, or accept a pending invite
                    in <strong>Invitations</strong>.
                  </p>
                  <div className="mt-4 flex justify-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setTab('people')}
                    >
                      Browse People
                    </Button>
                    {receivedInvites.length > 0 ? (
                      <Button
                        size="sm"
                        onClick={() => setTab('invitations')}
                      >
                        View {receivedInvites.length} invite
                        {receivedInvites.length === 1 ? '' : 's'}
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : (
                <ul className="flex flex-col gap-2">
                  {teammates.map((c) => renderPersonRow(c, groupMode))}
                </ul>
              )
            ) : tab === 'existing' ? (
              convsLoading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-ink-muted">
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Loading conversations...
                </div>
              ) : filteredExisting.length === 0 ? (
                <div className="rounded-xl border border-dashed border-subtle bg-canvas px-4 py-10 text-center">
                  <MessageSquare
                    className="mx-auto mb-2 size-6 text-ink-muted"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-ink-primary">
                    No existing conversations
                  </p>
                  <p className="mt-1 text-xs text-ink-secondary">
                    Pick someone in <strong>People</strong> or{' '}
                    <strong>Teammates</strong> to start chatting.
                  </p>
                </div>
              ) : (
                <ul className="flex flex-col gap-2">
                  {filteredExisting.map((conv) => {
                    const display = getConversationDisplay(
                      conv,
                      currentUser?.id ?? ''
                    )
                    const lastMsg = conv.messages?.[0]
                    return (
                      <li key={conv.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onCreated(conv.id)
                            onOpenChange(false)
                          }}
                          className="flex w-full items-center gap-3 rounded-xl border border-subtle bg-surface p-3 text-left transition-colors hover:border-strong"
                        >
                          <Avatar name={display.title} size="md" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-sm font-semibold text-ink-primary">
                                {display.title}
                              </span>
                              {conv.lastMessageAt ? (
                                <span className="shrink-0 text-[10px] text-ink-muted">
                                  {formatDistanceToNow(
                                    new Date(conv.lastMessageAt),
                                    { addSuffix: true }
                                  )}
                                </span>
                              ) : null}
                            </div>
                            <p className="truncate text-xs text-ink-secondary">
                              {lastMsg
                                ? lastMsg.content
                                : conv.type === 'group'
                                  ? `${conv.participants.length} participants`
                                  : 'Open conversation'}
                            </p>
                          </div>
                          {conv.unreadCount && conv.unreadCount > 0 ? (
                            <Badge variant="primary">{conv.unreadCount}</Badge>
                          ) : null}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )
            ) : (
              /* Invitations Tab */
              <div className="flex flex-col gap-4">
                {adminWorkspaces.length > 0 ? (
                  <form
                    onSubmit={handleInviteByEmail}
                    className="flex flex-col gap-2 rounded-xl border border-subtle bg-surface p-3"
                  >
                    <p className="text-xs font-semibold text-ink-primary">
                      Invite someone by email
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Input
                        type="email"
                        required
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder="colleague@company.com"
                        className="h-9 flex-1 min-w-[180px]"
                      />
                      <select
                        aria-label="Workspace"
                        value={inviteWorkspaceId}
                        onChange={(e) => setInviteWorkspaceId(e.target.value)}
                        className="h-9 rounded-lg border border-subtle bg-surface-muted px-2.5 text-xs text-ink-primary"
                      >
                        {adminWorkspaces.map((ws) => (
                          <option key={ws.id} value={ws.id}>
                            {ws.name}
                          </option>
                        ))}
                      </select>
                      <Button
                        type="submit"
                        size="sm"
                        isLoading={busyActionId === 'inv-email'}
                      >
                        <Send className="size-3.5" aria-hidden="true" />
                        Invite
                      </Button>
                    </div>
                  </form>
                ) : null}

                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    Received invitations ({receivedInvites.length})
                  </h3>
                  {receivedLoading ? (
                    <p className="text-xs text-ink-muted">Loading...</p>
                  ) : receivedInvites.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-subtle p-4 text-center text-xs text-ink-muted">
                      No pending workspace invitations received.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {receivedInvites.map((inv) => (
                        <li
                          key={inv.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-subtle bg-surface p-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink-primary">
                              {inv.workspace?.name || 'Workspace'}
                            </p>
                            <p className="truncate text-xs text-ink-secondary">
                              Invited by {inv.inviter.firstName}{' '}
                              {inv.inviter.lastName} · Role: {inv.role}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              isLoading={busyActionId === `resp-${inv.id}`}
                              onClick={() =>
                                handleRespondInvite(inv.id, 'accepted')
                              }
                            >
                              <UserCheck className="size-3.5" aria-hidden="true" />
                              Accept
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={busyActionId === `resp-${inv.id}`}
                              onClick={() =>
                                handleRespondInvite(inv.id, 'declined')
                              }
                            >
                              Decline
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {adminWorkspaces.length > 0 ? (
                  <div>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                      Sent pending invitations ({sentInvites.length})
                    </h3>
                    {sentLoading ? (
                      <p className="text-xs text-ink-muted">Loading...</p>
                    ) : sentInvites.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-subtle p-4 text-center text-xs text-ink-muted">
                        No pending invitations sent yet.
                      </p>
                    ) : (
                      <ul className="flex flex-col gap-2">
                        {sentInvites.map((inv) => (
                          <li
                            key={inv.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-subtle bg-surface p-3"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-ink-primary">
                                {inv.email}
                              </p>
                              <p className="truncate text-xs text-ink-secondary">
                                {inv.workspaceName} · Role: {inv.role}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="secondary"
                                isLoading={busyActionId === `resend-${inv.id}`}
                                onClick={() =>
                                  handleResendSentInvite(inv.workspaceId, inv.id)
                                }
                              >
                                Resend
                              </Button>
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                aria-label={`Cancel invitation to ${inv.email}`}
                                disabled={busyActionId === `cancel-${inv.id}`}
                                onClick={() =>
                                  handleCancelSentInvite(inv.workspaceId, inv.id)
                                }
                                className="text-danger hover:bg-danger-soft"
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </Button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </DialogBody>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {tab === 'teammates' && groupMode ? (
            <Button
              variant="primary"
              isLoading={createMutation.isPending}
              disabled={selected.length < 2}
              onClick={handleCreateGroup}
            >
              Create group ({selected.length})
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
