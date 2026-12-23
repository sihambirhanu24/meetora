'use client'

import * as React from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Copy,
  Edit,
  Share2,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  Video,
} from 'lucide-react'
import { MeetoraShell } from '@/components/layout/meetora-shell'
import { Avatar } from '@/components/ui/avatar'
import { Badge, MeetingStatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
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
import { ErrorState, InlineErrorBanner } from '@/components/ui/error-state'
import { Input } from '@/components/ui/input'
import { SkeletonCard, SkeletonPageHeader } from '@/components/ui/skeleton'
import { toast } from '@/components/ui/toaster'
import { AuthGuard } from '@/features/auth/components/auth-guard'
import { useAuth } from '@/features/auth/hooks/use-auth'
import {
  useAddParticipants,
  useCancelMeeting,
  useGenerateShareLink,
  useMeeting,
  useRemoveParticipant,
} from '@/features/meetings/hooks/use-meetings'
import { extractApiError } from '@/lib/api/error'
import { getPublicAppUrl } from '@/lib/config/env'

function MeetingDetailsContent() {
  const params = useParams()
  const router = useRouter()
  const { user } = useAuth()
  const meetingId = params.id as string

  const { data: meeting, isLoading, error, refetch } = useMeeting(meetingId)
  const cancelMeeting = useCancelMeeting()
  const generateShareLink = useGenerateShareLink()
  const addParticipants = useAddParticipants()
  const removeParticipant = useRemoveParticipant()

  const [copiedRoom, setCopiedRoom] = React.useState(false)
  const [shareLink, setShareLink] = React.useState('')
  const [copiedShare, setCopiedShare] = React.useState(false)
  const [inviteOpen, setInviteOpen] = React.useState(false)
  const [emailsInput, setEmailsInput] = React.useState('')
  const [inviteError, setInviteError] = React.useState<string | null>(null)
  const [cancelOpen, setCancelOpen] = React.useState(false)
  const [participantToRemove, setParticipantToRemove] = React.useState<{
    userId: string
    name: string
  } | null>(null)

  if (isLoading) {
    return (
      <MeetoraShell>
        <div className="flex flex-col gap-6">
          <SkeletonPageHeader />
          <SkeletonCard />
        </div>
      </MeetoraShell>
    )
  }

  if (error || !meeting) {
    return (
      <MeetoraShell>
        <ErrorState
          title="Meeting not found"
          description="This meeting may have been cancelled, removed, or you do not have access."
          onRetry={() => refetch()}
        />
      </MeetoraShell>
    )
  }

  const isHost = Boolean(user && meeting.hostId === user.id)
  const start = new Date(meeting.startTime)
  const end = new Date(meeting.endTime)
  const canJoin =
    meeting.status !== 'cancelled' && meeting.status !== 'completed'

  const handleCopyRoomLink = async () => {
    const origin = getPublicAppUrl()
    const url = origin
      ? `${origin}/meetings/${meetingId}`
      : `/meetings/${meetingId}`
    try {
      await navigator.clipboard.writeText(url)
      setCopiedRoom(true)
      toast.success('Meeting link copied')
      window.setTimeout(() => setCopiedRoom(false), 2000)
    } catch {
      toast.error('Could not copy meeting link')
    }
  }

  const handleGenerateShare = async () => {
    try {
      const res = await generateShareLink.mutateAsync(meetingId)
      setShareLink(res.shareLink)
      toast.success('Share link generated')
    } catch (err) {
      toast.error(extractApiError(err, 'Could not generate share link').message)
    }
  }

  const handleCopyShare = async () => {
    if (!shareLink) return
    try {
      await navigator.clipboard.writeText(shareLink)
      setCopiedShare(true)
      toast.success('Share link copied')
      window.setTimeout(() => setCopiedShare(false), 2000)
    } catch {
      toast.error('Could not copy share link')
    }
  }

  const handleAddParticipants = async (e: React.FormEvent) => {
    e.preventDefault()
    setInviteError(null)
    const emails = emailsInput
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
    if (emails.length === 0) {
      setInviteError('Enter at least one valid email address.')
      return
    }
    try {
      await addParticipants.mutateAsync({ id: meetingId, emails })
      setEmailsInput('')
      setInviteOpen(false)
      toast.success('Participants added')
    } catch (err) {
      setInviteError(
        extractApiError(err, 'Could not add participants').message
      )
    }
  }

  const handleRemoveParticipant = async () => {
    if (!participantToRemove) return
    try {
      await removeParticipant.mutateAsync({
        id: meetingId,
        userId: participantToRemove.userId,
      })
      setParticipantToRemove(null)
      toast.success('Participant removed')
    } catch (err) {
      toast.error(
        extractApiError(err, 'Could not remove participant').message
      )
    }
  }

  const handleCancelMeeting = async () => {
    try {
      await cancelMeeting.mutateAsync(meetingId)
      setCancelOpen(false)
      toast.success('Meeting cancelled')
      router.push('/meetings')
    } catch (err) {
      toast.error(extractApiError(err, 'Could not cancel meeting').message)
    }
  }

  return (
    <MeetoraShell>
      <div className="flex flex-col gap-6">
        <Link
          href="/meetings"
          className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to Meetings
        </Link>

        {/* Header Card */}
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-5 p-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <MeetingStatusBadge status={meeting.status} />
                <Badge variant="default" className="capitalize">
                  {meeting.meetingType}
                </Badge>
              </div>
              <h1 className="mt-3 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
                {meeting.title}
              </h1>
              {meeting.description ? (
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-secondary">
                  {meeting.description}
                </p>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="size-4 text-ink-muted" aria-hidden="true" />
                  {start.toLocaleDateString(undefined, {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Clock className="size-4 text-ink-muted" aria-hidden="true" />
                  {start.toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  –{' '}
                  {end.toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <span className="text-ink-muted">{meeting.timezone}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
              {canJoin ? (
                <Button asChild size="md">
                  <Link href={`/meetings/${meetingId}`}>
                    <Video className="size-4" aria-hidden="true" />
                    Join meeting
                  </Link>
                </Button>
              ) : null}
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={handleCopyRoomLink}
              >
                {copiedRoom ? (
                  <Check className="size-4 text-success" aria-hidden="true" />
                ) : (
                  <Copy className="size-4" aria-hidden="true" />
                )}
                {copiedRoom ? 'Copied' : 'Copy link'}
              </Button>
              {isHost && canJoin ? (
                <>
                  <Button asChild variant="secondary" size="md">
                    <Link href={`/meetings/edit/${meetingId}`}>
                      <Edit className="size-4" aria-hidden="true" />
                      Edit
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Cancel meeting"
                    className="text-danger-foreground hover:bg-danger-soft hover:text-danger-foreground"
                    onClick={() => setCancelOpen(true)}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </>
              ) : null}
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Participants */}
          <Card className="lg:col-span-8">
            <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Users className="size-4 text-primary" aria-hidden="true" />
                  Participants
                  <Badge variant="default">
                    {(meeting.participants?.length ?? 0) + 1}
                  </Badge>
                </CardTitle>
                <CardDescription>
                  Host and invited attendees for this session.
                </CardDescription>
              </div>
              {isHost && canJoin ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setInviteOpen(true)}
                >
                  <UserPlus className="size-4" aria-hidden="true" />
                  Invite
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-subtle rounded-xl border border-subtle">
                <li className="flex items-center justify-between gap-3 p-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar
                      src={meeting.host?.profileImage}
                      name={`${meeting.host?.firstName} ${meeting.host?.lastName}`}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink-primary">
                        {meeting.host?.firstName} {meeting.host?.lastName}
                      </p>
                      <p className="truncate text-xs text-ink-secondary">
                        {meeting.host?.email}
                      </p>
                    </div>
                  </div>
                  <Badge variant="primary">Host</Badge>
                </li>

                {(meeting.participants ?? []).map((p) => {
                  const fullName = `${p.user.firstName} ${p.user.lastName}`.trim()
                  return (
                    <li
                      key={p.id}
                      className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar
                          src={p.user.profileImage}
                          name={fullName}
                          size="md"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink-primary">
                            {fullName}
                          </p>
                          <p className="truncate text-xs text-ink-secondary">
                            {p.user.email}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 self-end sm:self-center">
                        <Badge
                          variant={
                            p.status === 'accepted'
                              ? 'success'
                              : p.status === 'declined'
                                ? 'danger'
                                : 'warning'
                          }
                          className="capitalize"
                        >
                          {p.status}
                        </Badge>
                        {isHost && canJoin ? (
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Remove ${fullName}`}
                            className="text-danger-foreground hover:bg-danger-soft hover:text-danger-foreground"
                            onClick={() =>
                              setParticipantToRemove({
                                userId: p.userId,
                                name: fullName,
                              })
                            }
                          >
                            <UserMinus className="size-4" aria-hidden="true" />
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </CardContent>
          </Card>

          {/* Share Link Card */}
          <Card className="h-fit lg:col-span-4">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Share2 className="size-4 text-primary" aria-hidden="true" />
                Share meeting
              </CardTitle>
              <CardDescription>
                Generate an invitation link for teammates to join.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {isHost ? (
                <Button
                  type="button"
                  variant="secondary"
                  isLoading={generateShareLink.isPending}
                  onClick={handleGenerateShare}
                >
                  <Share2 className="size-4" aria-hidden="true" />
                  Generate share link
                </Button>
              ) : (
                <p className="text-xs text-ink-secondary">
                  Only the host can generate a share link for this meeting.
                </p>
              )}

              {shareLink ? (
                <div className="flex items-center gap-2 rounded-lg border border-subtle bg-surface-muted p-2.5">
                  <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink-primary">
                    {shareLink}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={handleCopyShare}
                  >
                    {copiedShare ? (
                      <Check className="size-3.5 text-success" aria-hidden="true" />
                    ) : (
                      <Copy className="size-3.5" aria-hidden="true" />
                    )}
                    {copiedShare ? 'Copied' : 'Copy'}
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Add Participants Dialog */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent size="sm">
          <form onSubmit={handleAddParticipants} noValidate>
            <DialogHeader>
              <DialogTitle>Invite participants</DialogTitle>
              <DialogDescription>
                Enter one or more email addresses separated by commas.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-3">
              {inviteError ? <InlineErrorBanner message={inviteError} /> : null}
              <Input
                label="Email addresses"
                placeholder="alex@company.com, maya@company.com"
                value={emailsInput}
                onChange={(e) => setEmailsInput(e.target.value)}
                autoFocus
              />
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setInviteOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" isLoading={addParticipants.isPending}>
                Send invites
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(participantToRemove)}
        onOpenChange={(open) => !open && setParticipantToRemove(null)}
        title="Remove participant?"
        description={`Remove ${participantToRemove?.name || 'this participant'} from "${meeting.title}"?`}
        confirmLabel="Remove"
        variant="destructive"
        isLoading={removeParticipant.isPending}
        onConfirm={handleRemoveParticipant}
      />

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancel this meeting?"
        description="Invited participants will be notified and this meeting will no longer be joinable."
        confirmLabel="Cancel meeting"
        variant="destructive"
        isLoading={cancelMeeting.isPending}
        onConfirm={handleCancelMeeting}
      />
    </MeetoraShell>
  )
}

export default function MeetingDetailsPage() {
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
        <MeetingDetailsContent />
      </AuthGuard>
    </React.Suspense>
  )
}
