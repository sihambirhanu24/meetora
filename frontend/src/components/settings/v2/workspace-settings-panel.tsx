'use client'

import * as React from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Building2,
  Crown,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  Send,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Avatar } from '@/components/ui/avatar'
import { Badge, RoleBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  ConfirmDialog,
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
import { SelectField } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/toaster'
import {
  workspacesApi,
  type WorkspaceInvitation,
  type WorkspaceMember,
} from '@/features/workspaces/api/workspaces-api'
import type { User } from '@/features/auth/types'
import { extractApiError } from '@/lib/api/error'
import { cn } from '@/lib/utils/cn'

export interface WorkspaceSettingsPanelProps {
  user: User
  initialWorkspaceId?: string
}

export function WorkspaceSettingsPanel({
  user,
  initialWorkspaceId,
}: WorkspaceSettingsPanelProps) {
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const requestedWorkspaceId =
    initialWorkspaceId || searchParams.get('workspaceId') || ''

  const {
    data: workspaces,
    isLoading: workspacesLoading,
    error: workspacesError,
    refetch: refetchWorkspaces,
  } = useQuery({
    queryKey: ['workspaces'],
    queryFn: workspacesApi.getAllWorkspaces,
  })

  const [selectedId, setSelectedId] = React.useState<string>('')
  const appliedRequestedRef = React.useRef<string>('')

  React.useEffect(() => {
    if (!workspaces || workspaces.length === 0) {
      setSelectedId('')
      return
    }
    if (
      requestedWorkspaceId &&
      appliedRequestedRef.current !== requestedWorkspaceId &&
      workspaces.some((w) => w.id === requestedWorkspaceId)
    ) {
      appliedRequestedRef.current = requestedWorkspaceId
      setSelectedId(requestedWorkspaceId)
      return
    }
    if (!selectedId || !workspaces.some((w) => w.id === selectedId)) {
      setSelectedId(workspaces[0].id)
    }
  }, [workspaces, requestedWorkspaceId, selectedId])

  const activeWorkspace = React.useMemo(
    () => workspaces?.find((w) => w.id === selectedId) ?? null,
    [workspaces, selectedId]
  )

  const isOwner = Boolean(
    activeWorkspace &&
      (activeWorkspace.ownerId === user.id || activeWorkspace.myRole === 'owner')
  )
  const isAdmin = Boolean(
    activeWorkspace && (isOwner || activeWorkspace.myRole === 'admin')
  )

  // General form state
  const [name, setName] = React.useState('')
  const [description, setDescription] = React.useState('')
  const [isPublic, setIsPublic] = React.useState(false)
  const [savingGeneral, setSavingGeneral] = React.useState(false)

  React.useEffect(() => {
    if (!activeWorkspace) return
    setName(activeWorkspace.name || '')
    setDescription(activeWorkspace.description || '')
    setIsPublic(Boolean(activeWorkspace.isPublic))
  }, [activeWorkspace])

  const hasGeneralChanges = Boolean(
    activeWorkspace &&
      (name.trim() !== (activeWorkspace.name || '').trim() ||
        description.trim() !== (activeWorkspace.description || '').trim() ||
        isPublic !== Boolean(activeWorkspace.isPublic))
  )

  // Members query
  const {
    data: members,
    isLoading: membersLoading,
    error: membersError,
    refetch: refetchMembers,
  } = useQuery({
    queryKey: ['workspace-members', selectedId],
    queryFn: () => workspacesApi.getWorkspaceMembers(selectedId),
    enabled: Boolean(selectedId),
  })

  // Invitations query (owner/admin only)
  const {
    data: invitations,
    isLoading: invitationsLoading,
    refetch: refetchInvitations,
  } = useQuery({
    queryKey: ['workspace-invitations', selectedId],
    queryFn: () => workspacesApi.getWorkspaceInvitations(selectedId),
    enabled: Boolean(selectedId && isAdmin),
  })

  // Invite form state
  const [inviteEmail, setInviteEmail] = React.useState('')
  const [inviteRole, setInviteRole] = React.useState<'admin' | 'member' | 'guest'>(
    'member'
  )
  const [inviteError, setInviteError] = React.useState<string | null>(null)
  const [inviting, setInviting] = React.useState(false)

  // Member & invitation action dialogs
  const [memberToRemove, setMemberToRemove] =
    React.useState<WorkspaceMember | null>(null)
  const [removingMember, setRemovingMember] = React.useState(false)
  const [updatingRoleId, setUpdatingRoleId] = React.useState<string | null>(null)

  const [invitationToCancel, setInvitationToCancel] =
    React.useState<WorkspaceInvitation | null>(null)
  const [cancellingInvitation, setCancellingInvitation] = React.useState(false)
  const [resendingInvitationId, setResendingInvitationId] = React.useState<
    string | null
  >(null)

  // Ownership transfer / Leave / Delete
  const [newOwnerId, setNewOwnerId] = React.useState('')
  const [confirmTransferOpen, setConfirmTransferOpen] = React.useState(false)
  const [transferring, setTransferring] = React.useState(false)

  const [confirmLeaveOpen, setConfirmLeaveOpen] = React.useState(false)
  const [leaving, setLeaving] = React.useState(false)

  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false)
  const [deleteConfirmName, setDeleteConfirmName] = React.useState('')
  const [deleteError, setDeleteError] = React.useState<string | null>(null)
  const [deletingWorkspace, setDeletingWorkspace] = React.useState(false)

  const transferableMembers = React.useMemo(
    () => (members || []).filter((m) => m.user.id !== user.id),
    [members, user.id]
  )

  React.useEffect(() => {
    if (
      transferableMembers.length > 0 &&
      !transferableMembers.some((m) => m.user.id === newOwnerId)
    ) {
      setNewOwnerId(transferableMembers[0].user.id)
    } else if (transferableMembers.length === 0) {
      setNewOwnerId('')
    }
  }, [transferableMembers, newOwnerId])

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeWorkspace || !isAdmin) return
    if (!name.trim()) {
      toast.error('Workspace name is required')
      return
    }

    setSavingGeneral(true)
    try {
      await workspacesApi.updateWorkspace(activeWorkspace.id, {
        name: name.trim(),
        description: description.trim(),
        isPublic,
      })
      await queryClient.invalidateQueries({ queryKey: ['workspaces'] })
      toast.success('Workspace settings saved')
    } catch (err) {
      toast.error(extractApiError(err, 'Could not update workspace').message)
    } finally {
      setSavingGeneral(false)
    }
  }

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeWorkspace || !isAdmin) return
    setInviteError(null)

    const trimmedEmail = inviteEmail.trim().toLowerCase()
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setInviteError('Enter a valid email address.')
      return
    }

    setInviting(true)
    try {
      await workspacesApi.inviteMember(activeWorkspace.id, {
        email: trimmedEmail,
        role: inviteRole,
      })
      setInviteEmail('')
      await refetchInvitations()
      toast.success(`Invitation sent to ${trimmedEmail}`)
    } catch (err) {
      const apiErr = extractApiError(err, 'Could not send invitation')
      if (apiErr.code === 'EMAIL_NOT_VERIFIED') {
        setInviteError(
          'Verify your email address in the Security tab before inviting workspace members.'
        )
      } else {
        setInviteError(apiErr.message)
      }
    } finally {
      setInviting(false)
    }
  }

  const handleUpdateRole = async (member: WorkspaceMember, nextRole: string) => {
    if (!activeWorkspace || nextRole === member.role) return
    setUpdatingRoleId(member.id)
    try {
      await workspacesApi.updateMemberRole(
        activeWorkspace.id,
        member.id,
        nextRole
      )
      await refetchMembers()
      toast.success('Member role updated')
    } catch (err) {
      toast.error(extractApiError(err, 'Could not update member role').message)
    } finally {
      setUpdatingRoleId(null)
    }
  }

  const handleRemoveMember = async () => {
    if (!activeWorkspace || !memberToRemove) return
    setRemovingMember(true)
    try {
      await workspacesApi.removeMember(activeWorkspace.id, memberToRemove.id)
      setMemberToRemove(null)
      await Promise.all([
        refetchMembers(),
        queryClient.invalidateQueries({ queryKey: ['workspaces'] }),
      ])
      toast.success('Member removed')
    } catch (err) {
      toast.error(extractApiError(err, 'Could not remove member').message)
    } finally {
      setRemovingMember(false)
    }
  }

  const handleResendInvitation = async (invitationId: string) => {
    if (!activeWorkspace) return
    setResendingInvitationId(invitationId)
    try {
      await workspacesApi.resendInvitation(activeWorkspace.id, invitationId)
      await refetchInvitations()
      toast.success('Invitation resent')
    } catch (err) {
      toast.error(extractApiError(err, 'Could not resend invitation').message)
    } finally {
      setResendingInvitationId(null)
    }
  }

  const handleCancelInvitation = async () => {
    if (!activeWorkspace || !invitationToCancel) return
    setCancellingInvitation(true)
    try {
      await workspacesApi.cancelInvitation(
        activeWorkspace.id,
        invitationToCancel.id
      )
      setInvitationToCancel(null)
      await refetchInvitations()
      toast.success('Invitation cancelled')
    } catch (err) {
      toast.error(extractApiError(err, 'Could not cancel invitation').message)
    } finally {
      setCancellingInvitation(false)
    }
  }

  const handleTransferOwnership = async () => {
    if (!activeWorkspace || !newOwnerId) return
    setTransferring(true)
    try {
      await workspacesApi.transferOwnership(activeWorkspace.id, { newOwnerId })
      setConfirmTransferOpen(false)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['workspaces'] }),
        refetchMembers(),
      ])
      toast.success('Workspace ownership transferred')
    } catch (err) {
      toast.error(extractApiError(err, 'Could not transfer ownership').message)
    } finally {
      setTransferring(false)
    }
  }

  const handleLeaveWorkspace = async () => {
    if (!activeWorkspace) return
    setLeaving(true)
    try {
      await workspacesApi.leaveWorkspace(activeWorkspace.id)
      setConfirmLeaveOpen(false)
      setSelectedId('')
      await queryClient.invalidateQueries({ queryKey: ['workspaces'] })
      toast.success('You left the workspace')
    } catch (err) {
      toast.error(extractApiError(err, 'Could not leave workspace').message)
    } finally {
      setLeaving(false)
    }
  }

  const handleDeleteWorkspace = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeWorkspace) return
    setDeleteError(null)
    if (deleteConfirmName.trim() !== activeWorkspace.name.trim()) {
      setDeleteError('Type the exact workspace name to confirm deletion.')
      return
    }
    setDeletingWorkspace(true)
    try {
      await workspacesApi.deleteWorkspace(activeWorkspace.id)
      setDeleteDialogOpen(false)
      setDeleteConfirmName('')
      setSelectedId('')
      await queryClient.invalidateQueries({ queryKey: ['workspaces'] })
      toast.success('Workspace deleted')
    } catch (err) {
      setDeleteError(extractApiError(err, 'Could not delete workspace').message)
    } finally {
      setDeletingWorkspace(false)
    }
  }

  if (workspacesLoading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-56 w-full rounded-2xl" />
      </div>
    )
  }

  if (workspacesError) {
    return (
      <ErrorState
        title="Unable to load workspaces"
        description="Please try again to manage your workspace settings."
        onRetry={() => refetchWorkspaces()}
      />
    )
  }

  if (!workspaces || workspaces.length === 0) {
    return (
      <EmptyState
        icon={<Building2 className="size-5" aria-hidden="true" />}
        title="No workspaces yet"
        description="Create a workspace to collaborate with teammates, manage roles, and send invitations."
        action={
          <Button asChild size="sm">
            <Link href="/workspaces">Go to Workspaces</Link>
          </Button>
        }
      />
    )
  }

  const workspaceOptions = workspaces.map((w) => ({
    value: w.id,
    label: w.myRole ? `${w.name} (${w.myRole})` : w.name,
  }))

  const inviteRoleOptions = isOwner
    ? [
        { value: 'member', label: 'Member' },
        { value: 'admin', label: 'Admin' },
        { value: 'guest', label: 'Guest' },
      ]
    : [
        { value: 'member', label: 'Member' },
        { value: 'guest', label: 'Guest' },
      ]

  const transferMember = transferableMembers.find(
    (m) => m.user.id === newOwnerId
  )
  const transferMemberName = transferMember
    ? `${transferMember.user.firstName} ${transferMember.user.lastName}`.trim() ||
      transferMember.user.email
    : ''

  return (
    <div className="flex flex-col gap-5">
      {/* Workspace Switcher */}
      <Card>
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-end sm:justify-between">
          <SelectField
            label="Select workspace"
            value={selectedId}
            options={workspaceOptions}
            onValueChange={(value) => {
              setSelectedId(value)
              setInviteError(null)
            }}
            className="max-w-sm"
          />
          {activeWorkspace ? (
            <div className="flex flex-wrap items-center gap-2">
              <RoleBadge role={activeWorkspace.myRole || (isOwner ? 'owner' : 'member')} />
              <Badge variant={activeWorkspace.isPublic ? 'info' : 'default'}>
                {activeWorkspace.isPublic ? 'Public' : 'Private'}
              </Badge>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {activeWorkspace ? (
        <>
          {/* Workspace General Details */}
          <Card>
            <form onSubmit={handleSaveGeneral} noValidate>
              <CardHeader>
                <CardTitle>Workspace Details</CardTitle>
                <CardDescription>
                  {isAdmin
                    ? 'Update the workspace name, description, and visibility.'
                    : 'Only workspace owners and admins can edit workspace details.'}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <Input
                  label="Workspace name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={!isAdmin}
                  maxLength={100}
                  required
                />
                <Textarea
                  label="Description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  disabled={!isAdmin}
                  rows={3}
                  maxLength={500}
                  placeholder="Describe what this workspace is used for"
                />
                <div className="flex items-start justify-between gap-4 rounded-xl border border-subtle bg-surface-muted/40 p-3.5">
                  <div>
                    <div className="text-sm font-medium text-ink-primary">
                      Public workspace
                    </div>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      Allow the workspace to be marked public in discovery
                      settings. Private workspaces are visible only to invited
                      members.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isPublic}
                    aria-label="Public workspace"
                    disabled={!isAdmin}
                    onClick={() => setIsPublic((v) => !v)}
                    className={cn(
                      'relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors duration-150',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                      isPublic ? 'bg-primary' : 'bg-strong',
                      !isAdmin
                        ? 'cursor-not-allowed opacity-60'
                        : 'cursor-pointer'
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'inline-block size-5 rounded-full bg-white shadow-xs transition-transform duration-150',
                        isPublic ? 'translate-x-5' : 'translate-x-0'
                      )}
                    />
                  </button>
                </div>
              </CardContent>
              {isAdmin ? (
                <CardFooter className="flex items-center justify-end gap-2 border-t border-subtle bg-surface-muted/40 py-3.5">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!hasGeneralChanges}
                    isLoading={savingGeneral}
                  >
                    Save workspace
                  </Button>
                </CardFooter>
              ) : null}
            </form>
          </Card>

          {/* Invite Member (owner/admin only) */}
          {isAdmin ? (
            <Card>
              <form onSubmit={handleInvite} noValidate>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <UserPlus className="size-4 text-primary" aria-hidden="true" />
                    Invite Member
                  </CardTitle>
                  <CardDescription>
                    Send an invitation email to add a teammate to{' '}
                    {activeWorkspace.name}.
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  {inviteError ? (
                    <InlineErrorBanner message={inviteError} />
                  ) : null}
                  {!user.emailVerified ? (
                    <p className="rounded-lg border border-warning/25 bg-warning-soft/50 px-3 py-2 text-xs text-warning-foreground">
                      Verify your email address in the Security tab before
                      sending invitations.
                    </p>
                  ) : null}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <Input
                        label="Email address"
                        type="email"
                        value={inviteEmail}
                        onChange={(e) => {
                          setInviteEmail(e.target.value)
                          if (inviteError) setInviteError(null)
                        }}
                        placeholder="colleague@company.com"
                      />
                    </div>
                    <div className="sm:w-36">
                      <SelectField
                        label="Role"
                        value={inviteRole}
                        options={inviteRoleOptions}
                        onValueChange={(value) =>
                          setInviteRole(value as 'admin' | 'member' | 'guest')
                        }
                      />
                    </div>
                    <Button
                      type="submit"
                      size="md"
                      isLoading={inviting}
                      disabled={!user.emailVerified}
                    >
                      <Send className="size-4" aria-hidden="true" />
                      Send invite
                    </Button>
                  </div>
                </CardContent>
              </form>
            </Card>
          ) : null}

          {/* Members List */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="size-4 text-primary" aria-hidden="true" />
                Members
                {members ? (
                  <Badge variant="default" className="ml-1">
                    {members.length}
                  </Badge>
                ) : null}
              </CardTitle>
              <CardDescription>
                People with access to this workspace and their assigned roles.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {membersLoading ? (
                <div className="flex flex-col gap-2.5">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-14 w-full rounded-xl" />
                  ))}
                </div>
              ) : membersError ? (
                <ErrorState
                  title="Could not load members"
                  onRetry={() => refetchMembers()}
                />
              ) : !members || members.length === 0 ? (
                <p className="text-xs text-ink-secondary">No members found.</p>
              ) : (
                <ul className="divide-y divide-subtle rounded-xl border border-subtle">
                  {members.map((member) => {
                    const memberName =
                      `${member.user.firstName} ${member.user.lastName}`.trim() ||
                      member.user.email
                    const isSelf = member.user.id === user.id
                    const isMemberOwner = member.role === 'owner'
                    const isMemberAdmin = member.role === 'admin'
                    const canManageMember =
                      isAdmin &&
                      !isMemberOwner &&
                      !isSelf &&
                      (isOwner || !isMemberAdmin)
                    const roleChoices = isOwner
                      ? [
                          { value: 'admin', label: 'Admin' },
                          { value: 'member', label: 'Member' },
                          { value: 'guest', label: 'Guest' },
                        ]
                      : [
                          { value: 'member', label: 'Member' },
                          { value: 'guest', label: 'Guest' },
                        ]

                    return (
                      <li
                        key={member.id}
                        className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar
                            src={member.user.profileImage}
                            name={memberName}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-sm font-medium text-ink-primary">
                                {memberName}
                              </span>
                              {isSelf ? (
                                <Badge variant="outline">You</Badge>
                              ) : null}
                            </div>
                            <p className="truncate text-xs text-ink-secondary">
                              {member.user.email}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
                          {canManageMember ? (
                            <>
                              <div className="w-28">
                                <SelectField
                                  aria-label={`Role for ${memberName}`}
                                  value={member.role}
                                  options={roleChoices}
                                  disabled={updatingRoleId === member.id}
                                  onValueChange={(value) =>
                                    handleUpdateRole(member, value)
                                  }
                                />
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Remove ${memberName}`}
                                className="text-danger-foreground hover:bg-danger-soft hover:text-danger-foreground"
                                onClick={() => setMemberToRemove(member)}
                              >
                                <UserMinus className="size-4" aria-hidden="true" />
                              </Button>
                            </>
                          ) : (
                            <RoleBadge role={member.role} />
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Pending Invitations (owner/admin only) */}
          {isAdmin ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Mail className="size-4 text-primary" aria-hidden="true" />
                  Pending Invitations
                  {invitations && invitations.length > 0 ? (
                    <Badge variant="warning" className="ml-1">
                      {invitations.length}
                    </Badge>
                  ) : null}
                </CardTitle>
                <CardDescription>
                  Outstanding invitations awaiting a response.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {invitationsLoading ? (
                  <Skeleton className="h-14 w-full rounded-xl" />
                ) : !invitations || invitations.length === 0 ? (
                  <p className="text-xs text-ink-secondary">
                    No pending invitations right now.
                  </p>
                ) : (
                  <ul className="divide-y divide-subtle rounded-xl border border-subtle">
                    {invitations.map((inv) => (
                      <li
                        key={inv.id}
                        className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-medium text-ink-primary">
                              {inv.email}
                            </span>
                            <RoleBadge role={inv.role} />
                          </div>
                          <p className="mt-0.5 text-xs text-ink-secondary">
                            Expires{' '}
                            {new Date(inv.expiresAt).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 self-end sm:self-center">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            isLoading={resendingInvitationId === inv.id}
                            onClick={() => handleResendInvitation(inv.id)}
                          >
                            <RefreshCw className="size-3.5" aria-hidden="true" />
                            Resend
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-danger-foreground hover:bg-danger-soft hover:text-danger-foreground"
                            onClick={() => setInvitationToCancel(inv)}
                          >
                            <X className="size-3.5" aria-hidden="true" />
                            Cancel
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : null}

          {/* Ownership Management & Danger Zone */}
          <Card className="border-danger/30">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {isOwner ? (
                  <Crown className="size-4 text-warning" aria-hidden="true" />
                ) : (
                  <LogOut className="size-4 text-danger" aria-hidden="true" />
                )}
                {isOwner ? 'Ownership & Danger Zone' : 'Leave Workspace'}
              </CardTitle>
              <CardDescription>
                {isOwner
                  ? 'Transfer ownership to another member or permanently delete this workspace.'
                  : 'Leave this workspace to revoke your access to its meetings and channels.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              {isOwner ? (
                <>
                  <div className="flex flex-col gap-3 rounded-xl border border-subtle bg-surface-muted/40 p-4 sm:flex-row sm:items-end sm:justify-between">
                    <div className="flex-1">
                      <div className="text-sm font-medium text-ink-primary">
                        Transfer ownership
                      </div>
                      <p className="mt-0.5 mb-3 text-xs text-ink-secondary">
                        Assign another workspace member as the new owner. You
                        will become an admin.
                      </p>
                      {transferableMembers.length > 0 ? (
                        <SelectField
                          aria-label="Select new workspace owner"
                          value={newOwnerId}
                          options={transferableMembers.map((m) => ({
                            value: m.user.id,
                            label: `${
                              `${m.user.firstName} ${m.user.lastName}`.trim() ||
                              m.user.email
                            } (${m.user.email})`,
                          }))}
                          onValueChange={setNewOwnerId}
                          className="max-w-sm"
                        />
                      ) : (
                        <p className="text-xs text-ink-muted">
                          Invite another member before transferring ownership.
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={transferableMembers.length === 0 || !newOwnerId}
                      onClick={() => setConfirmTransferOpen(true)}
                    >
                      <Crown className="size-3.5" aria-hidden="true" />
                      Transfer ownership
                    </Button>
                  </div>

                  <div className="flex flex-col gap-3 rounded-xl border border-danger/25 bg-danger-soft/30 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="text-sm font-medium text-danger-foreground">
                        Delete workspace
                      </div>
                      <p className="mt-0.5 text-xs text-ink-secondary">
                        Permanently removes {activeWorkspace.name}, all members,
                        and pending invitations.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => setDeleteDialogOpen(true)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      Delete workspace
                    </Button>
                  </div>
                </>
              ) : (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-ink-secondary">
                    You will need a new invitation to rejoin{' '}
                    {activeWorkspace.name}.
                  </p>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => setConfirmLeaveOpen(true)}
                  >
                    <LogOut className="size-4" aria-hidden="true" />
                    Leave workspace
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      {/* Confirmations */}
      <ConfirmDialog
        open={Boolean(memberToRemove)}
        onOpenChange={(open) => !open && setMemberToRemove(null)}
        title="Remove member?"
        description={
          memberToRemove
            ? `Remove ${memberToRemove.user.firstName} ${memberToRemove.user.lastName} from ${activeWorkspace?.name}? They will lose access immediately.`
            : ''
        }
        confirmLabel="Remove member"
        variant="destructive"
        isLoading={removingMember}
        onConfirm={handleRemoveMember}
      />

      <ConfirmDialog
        open={Boolean(invitationToCancel)}
        onOpenChange={(open) => !open && setInvitationToCancel(null)}
        title="Cancel invitation?"
        description={
          invitationToCancel
            ? `Cancel the pending invitation for ${invitationToCancel.email}?`
            : ''
        }
        confirmLabel="Cancel invitation"
        variant="destructive"
        isLoading={cancellingInvitation}
        onConfirm={handleCancelInvitation}
      />

      <ConfirmDialog
        open={confirmTransferOpen}
        onOpenChange={setConfirmTransferOpen}
        title="Transfer workspace ownership?"
        description={`Transfer ownership of ${activeWorkspace?.name} to ${transferMemberName}? You will become an admin.`}
        confirmLabel="Transfer ownership"
        isLoading={transferring}
        onConfirm={handleTransferOwnership}
      />

      <ConfirmDialog
        open={confirmLeaveOpen}
        onOpenChange={setConfirmLeaveOpen}
        title={`Leave ${activeWorkspace?.name}?`}
        description="You will lose access to this workspace until you are invited back."
        confirmLabel="Leave workspace"
        variant="destructive"
        isLoading={leaving}
        onConfirm={handleLeaveWorkspace}
      />

      <Dialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          if (!open && !deletingWorkspace) {
            setDeleteDialogOpen(false)
            setDeleteConfirmName('')
            setDeleteError(null)
          }
        }}
      >
        <DialogContent size="sm">
          <form onSubmit={handleDeleteWorkspace} noValidate>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-danger-foreground">
                <AlertTriangle className="size-4" aria-hidden="true" />
                Delete {activeWorkspace?.name}?
              </DialogTitle>
              <DialogDescription>
                This action is permanent. Type the workspace name below to
                confirm deletion.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-3">
              {deleteError ? <InlineErrorBanner message={deleteError} /> : null}
              <Input
                label={`Type "${activeWorkspace?.name || ''}" to confirm`}
                value={deleteConfirmName}
                onChange={(e) => {
                  setDeleteConfirmName(e.target.value)
                  if (deleteError) setDeleteError(null)
                }}
                placeholder={activeWorkspace?.name}
                autoFocus
              />
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                disabled={deletingWorkspace}
                onClick={() => {
                  setDeleteDialogOpen(false)
                  setDeleteConfirmName('')
                  setDeleteError(null)
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={
                  deletingWorkspace ||
                  deleteConfirmName.trim() !== activeWorkspace?.name.trim()
                }
              >
                {deletingWorkspace ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Deleting...
                  </>
                ) : (
                  'Delete workspace'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
