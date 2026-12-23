'use client'

import * as React from 'react'
import { useRouter } from 'next/navigation'
import { Calendar, Check, Copy, Link2, Video } from 'lucide-react'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectField } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { InlineErrorBanner } from '@/components/ui/error-state'
import { toast } from '@/components/ui/toaster'
import { useCreateMeeting } from '@/features/meetings/hooks/use-meetings'
import { extractApiError } from '@/lib/api/error'
import { getPublicAppUrl } from '@/lib/config/env'

const DURATION_OPTIONS = [
  { value: '15', label: '15 minutes' },
  { value: '30', label: '30 minutes' },
  { value: '45', label: '45 minutes' },
  { value: '60', label: '1 hour' },
  { value: '90', label: '1.5 hours' },
  { value: '120', label: '2 hours' },
]

function buildMeetingRoomUrl(meetingId: string): string {
  const origin = getPublicAppUrl()
  return origin ? `${origin}/meetings/${meetingId}` : `/meetings/${meetingId}`
}

/* ─────────────────────────── Instant Meeting ─────────────────────────── */

export function InstantMeetingModal({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const router = useRouter()
  const createMeeting = useCreateMeeting()
  const [title, setTitle] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)
  const [readyMeeting, setReadyMeeting] = React.useState<{
    id: string
    title: string
    url: string
  } | null>(null)
  const [copied, setCopied] = React.useState(false)

  React.useEffect(() => {
    if (!open) {
      setTitle('')
      setError(null)
      setReadyMeeting(null)
      setCopied(false)
    }
  }, [open])

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    const now = new Date()
    const end = new Date(now.getTime() + 60 * 60 * 1000)
    const finalTitle =
      title.trim() ||
      `Instant meeting · ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`

    try {
      const created = await createMeeting.mutateAsync({
        title: finalTitle,
        startTime: now.toISOString(),
        endTime: end.toISOString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        meetingType: 'instant',
      })
      setReadyMeeting({
        id: created.id,
        title: created.title,
        url: buildMeetingRoomUrl(created.id),
      })
      toast.success('Meeting room created')
    } catch (err) {
      const parsed = extractApiError(err, 'Could not create meeting')
      if (parsed.code === 'EMAIL_NOT_VERIFIED') {
        setError(
          'Verify your email address in Settings → Security before starting a meeting.'
        )
      } else {
        setError(parsed.message)
      }
    }
  }

  const handleCopy = async () => {
    if (!readyMeeting) return
    try {
      await navigator.clipboard.writeText(readyMeeting.url)
      setCopied(true)
      toast.success('Meeting link copied')
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Could not copy link')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        {readyMeeting ? (
          <>
            <DialogHeader>
              <DialogTitle>Your meeting is ready</DialogTitle>
              <DialogDescription>
                Share this link with invited teammates or enter the room now.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-3">
              <div className="rounded-xl border border-subtle bg-surface-muted/60 p-3">
                <p className="text-xs font-medium text-ink-secondary">
                  {readyMeeting.title}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={readyMeeting.url}
                    aria-label="Meeting URL"
                    className="flex-1 truncate bg-transparent font-mono text-xs text-ink-primary focus:outline-none"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleCopy}
                  >
                    {copied ? (
                      <>
                        <Check className="size-3.5 text-success" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="size-3.5" aria-hidden="true" />
                        Copy
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => onOpenChange(false)}
              >
                Close
              </Button>
              <Button
                type="button"
                onClick={() => {
                  onOpenChange(false)
                  router.push(`/meetings/${readyMeeting.id}`)
                }}
              >
                <Video className="size-4" aria-hidden="true" />
                Enter room
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={handleStart} noValidate>
            <DialogHeader>
              <DialogTitle>Start instant meeting</DialogTitle>
              <DialogDescription>
                Launch a new LiveKit meeting room right away.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="flex flex-col gap-3">
              {error ? <InlineErrorBanner message={error} /> : null}
              <Input
                label="Meeting title (optional)"
                placeholder="e.g. Quick design sync"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                autoFocus
              />
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                disabled={createMeeting.isPending}
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type="submit" isLoading={createMeeting.isPending}>
                <Video className="size-4" aria-hidden="true" />
                Create room
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

/* ─────────────────────────── Schedule Meeting ─────────────────────────── */

export function ScheduleMeetingModal({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const createMeeting = useCreateMeeting()
  const [title, setTitle] = React.useState('')
  const [description, setDescription] = React.useState('')
  const [date, setDate] = React.useState('')
  const [time, setTime] = React.useState('10:00')
  const [duration, setDuration] = React.useState('30')
  const [emails, setEmails] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (open) {
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
      setDate(tomorrow.toISOString().split('T')[0])
      setError(null)
    } else {
      setTitle('')
      setDescription('')
      setEmails('')
      setError(null)
    }
  }, [open])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!title.trim()) {
      setError('Enter a meeting title.')
      return
    }
    if (!date || !time) {
      setError('Choose a valid date and start time.')
      return
    }

    const start = new Date(`${date}T${time}`)
    if (Number.isNaN(start.getTime()) || start.getTime() < Date.now()) {
      setError('Start time must be in the future.')
      return
    }
    const end = new Date(start.getTime() + Number(duration) * 60 * 1000)
    const participantEmails = emails
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)

    try {
      await createMeeting.mutateAsync({
        title: title.trim(),
        description: description.trim() || undefined,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        meetingType: 'scheduled',
        participantEmails:
          participantEmails.length > 0 ? participantEmails : undefined,
      })
      toast.success('Meeting scheduled')
      onOpenChange(false)
    } catch (err) {
      const parsed = extractApiError(err, 'Could not schedule meeting')
      if (parsed.code === 'EMAIL_NOT_VERIFIED') {
        setError(
          'Verify your email address in Settings → Security before scheduling meetings.'
        )
      } else {
        setError(parsed.message)
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <form onSubmit={handleSubmit} noValidate>
          <DialogHeader>
            <DialogTitle>Schedule a meeting</DialogTitle>
            <DialogDescription>
              Set a time and optionally invite teammates by email.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            {error ? <InlineErrorBanner message={error} /> : null}
            <Input
              label="Title"
              placeholder="e.g. Weekly product review"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              required
              autoFocus
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Input
                label="Date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
              <Input
                label="Start time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
              />
              <SelectField
                label="Duration"
                value={duration}
                options={DURATION_OPTIONS}
                onValueChange={setDuration}
              />
            </div>
            <Input
              label="Invite participants (optional)"
              placeholder="alex@company.com, maya@company.com"
              hint="Separate multiple email addresses with commas."
              value={emails}
              onChange={(e) => setEmails(e.target.value)}
            />
            <Textarea
              label="Agenda or notes (optional)"
              placeholder="Add meeting context..."
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
            />
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              disabled={createMeeting.isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={createMeeting.isPending}>
              <Calendar className="size-4" aria-hidden="true" />
              Schedule meeting
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/* ─────────────────────────── Join Meeting ─────────────────────────── */

export function JoinMeetingModal({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const router = useRouter()
  const [input, setInput] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!open) {
      setInput('')
      setError(null)
    }
  }, [open])

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    const raw = input.trim()
    if (!raw) {
      setError('Paste a meeting link or enter a meeting ID.')
      return
    }

    // Extract /meetings/join/<token> or /meetings/<id> from full URLs safely
    const joinMatch = raw.match(/\/meetings\/join\/([^/?#]+)/i)
    if (joinMatch?.[1]) {
      onOpenChange(false)
      router.push(`/meetings/join/${encodeURIComponent(joinMatch[1])}`)
      return
    }
    const meetingMatch = raw.match(/\/meetings\/([^/?#]+)/i)
    if (meetingMatch?.[1]) {
      onOpenChange(false)
      router.push(`/meetings/${encodeURIComponent(meetingMatch[1])}`)
      return
    }
    if (/^[a-zA-Z0-9_-]{4,120}$/.test(raw)) {
      onOpenChange(false)
      router.push(`/meetings/${encodeURIComponent(raw)}`)
      return
    }

    setError('Enter a valid Meetora meeting link or room ID.')
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <form onSubmit={handleJoin} noValidate>
          <DialogHeader>
            <DialogTitle>Join a meeting</DialogTitle>
            <DialogDescription>
              Paste a Meetora invitation URL or enter the room ID.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-3">
            {error ? <InlineErrorBanner message={error} /> : null}
            <Input
              label="Meeting link or ID"
              placeholder="https://.../meetings/join/... or room ID"
              value={input}
              onChange={(e) => {
                setInput(e.target.value)
                if (error) setError(null)
              }}
              leftIcon={<Link2 />}
              autoFocus
            />
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit">
              <Video className="size-4" aria-hidden="true" />
              Continue to lobby
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
