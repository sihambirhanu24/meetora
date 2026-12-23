'use client'

import * as React from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { ArrowLeft, Save } from 'lucide-react'
import { MeetoraShell } from '@/components/layout/meetora-shell'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { ErrorState, InlineErrorBanner } from '@/components/ui/error-state'
import { Input } from '@/components/ui/input'
import { SelectField } from '@/components/ui/select'
import { SkeletonCard, SkeletonPageHeader } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/toaster'
import { AuthGuard } from '@/features/auth/components/auth-guard'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { useMeeting, useUpdateMeeting } from '@/features/meetings/hooks/use-meetings'
import { extractApiError } from '@/lib/api/error'

const DURATION_OPTIONS = [
  { label: '15 minutes', value: '15' },
  { label: '30 minutes', value: '30' },
  { label: '45 minutes', value: '45' },
  { label: '1 hour', value: '60' },
  { label: '1.5 hours', value: '90' },
  { label: '2 hours', value: '120' },
  { label: '3 hours', value: '180' },
]

function EditMeetingContent() {
  const params = useParams()
  const router = useRouter()
  const { user } = useAuth()
  const meetingId = params.id as string

  const { data: meeting, isLoading, error, refetch } = useMeeting(meetingId)
  const updateMeeting = useUpdateMeeting()

  const [title, setTitle] = React.useState('')
  const [description, setDescription] = React.useState('')
  const [date, setDate] = React.useState('')
  const [startTime, setStartTime] = React.useState('')
  const [duration, setDuration] = React.useState('60')
  const [timezone, setTimezone] = React.useState('UTC')
  const [formError, setFormError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!meeting) return
    setTitle(meeting.title)
    setDescription(meeting.description || '')
    const start = new Date(meeting.startTime)
    const end = new Date(meeting.endTime)
    setDate(start.toISOString().split('T')[0])
    setStartTime(start.toTimeString().slice(0, 5))
    const mins = Math.max(
      15,
      Math.round((end.getTime() - start.getTime()) / 60000)
    )
    setDuration(String(mins))
    setTimezone(meeting.timezone || 'UTC')
  }, [meeting])

  if (isLoading) {
    return (
      <MeetoraShell>
        <SkeletonPageHeader />
        <div className="mt-6">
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
          onRetry={() => refetch()}
        />
      </MeetoraShell>
    )
  }

  if (!user || meeting.hostId !== user.id) {
    return (
      <MeetoraShell>
        <ErrorState
          title="Access denied"
          description="Only the meeting host can edit this meeting."
        />
      </MeetoraShell>
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (!title.trim()) {
      setFormError('Meeting title is required.')
      return
    }
    if (!date || !startTime) {
      setFormError('Date and start time are required.')
      return
    }
    const startDate = new Date(`${date}T${startTime}`)
    if (Number.isNaN(startDate.getTime()) || startDate.getTime() < Date.now()) {
      setFormError('Start time must be in the future.')
      return
    }
    const endDate = new Date(startDate.getTime() + Number(duration) * 60000)

    try {
      await updateMeeting.mutateAsync({
        id: meetingId,
        data: {
          title: title.trim(),
          description: description.trim() || undefined,
          startTime: startDate.toISOString(),
          endTime: endDate.toISOString(),
          timezone,
        },
      })
      toast.success('Meeting updated')
      router.push(`/meetings/details/${meetingId}`)
    } catch (err) {
      setFormError(extractApiError(err, 'Could not update meeting').message)
    }
  }

  return (
    <MeetoraShell>
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <Link
          href={`/meetings/details/${meetingId}`}
          className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to meeting details
        </Link>

        <PageHeader
          title="Edit meeting"
          description="Update the title, schedule, or agenda for this meeting."
        />

        <Card>
          <form onSubmit={handleSubmit} noValidate>
            <CardHeader>
              <CardTitle className="text-base">Meeting details</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {formError ? <InlineErrorBanner message={formError} /> : null}
              <Input
                label="Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                required
              />
              <Textarea
                label="Description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                maxLength={500}
              />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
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
                label="Timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                maxLength={64}
              />
            </CardContent>
            <CardFooter className="flex items-center justify-end gap-2 border-t border-subtle bg-surface-muted/40 py-3.5">
              <Button asChild variant="secondary" size="sm">
                <Link href={`/meetings/details/${meetingId}`}>Cancel</Link>
              </Button>
              <Button
                type="submit"
                size="sm"
                isLoading={updateMeeting.isPending}
              >
                <Save className="size-4" aria-hidden="true" />
                Save changes
              </Button>
            </CardFooter>
          </form>
        </Card>
      </div>
    </MeetoraShell>
  )
}

export default function EditMeetingPage() {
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
        <EditMeetingContent />
      </AuthGuard>
    </React.Suspense>
  )
}
