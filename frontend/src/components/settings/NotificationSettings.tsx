'use client'

import * as React from 'react'
import { ShieldCheck } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { SelectField } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorState } from '@/components/ui/error-state'
import { toast } from '@/components/ui/toaster'
import { extractApiError } from '@/lib/api/error'
import { useNotificationPreferences } from '@/features/notifications/hooks/use-notifications'
import type { UpdateNotificationPreferencesInput } from '@/features/notifications/types'
import { cn } from '@/lib/utils/cn'

const REMINDER_OPTIONS = [
  { value: '5', label: '5 minutes before' },
  { value: '10', label: '10 minutes before' },
  { value: '15', label: '15 minutes before' },
  { value: '30', label: '30 minutes before' },
  { value: '60', label: '1 hour before' },
]

function PreferenceSwitch({
  label,
  description,
  checked,
  disabled = false,
  note,
  onToggle,
}: {
  label: string
  description: string
  checked: boolean
  disabled?: boolean
  note?: string
  onToggle?: () => void
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-ink-primary">{label}</div>
        <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
          {description}
        </p>
        {note ? (
          <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-primary">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            {note}
          </p>
        ) : null}
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={onToggle}
        className={cn(
          'relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors duration-150',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
          checked ? 'bg-primary' : 'bg-strong',
          disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'inline-block size-5 rounded-full bg-white shadow-xs transition-transform duration-150',
            checked ? 'translate-x-5' : 'translate-x-0'
          )}
        />
      </button>
    </div>
  )
}

/**
 * Real PostgreSQL-persisted notification preferences panel.
 * Replaces the previous local-only demonstration toggles.
 */
export function NotificationSettings() {
  const { preferences, isLoading, error, refetch, updatePreferences, isSaving } =
    useNotificationPreferences()

  const handleUpdate = async (patch: UpdateNotificationPreferencesInput) => {
    try {
      await updatePreferences(patch)
      toast.success('Notification preferences saved')
    } catch (err) {
      toast.error(extractApiError(err, 'Could not save preferences').message)
    }
  }

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-72" />
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-12 w-full rounded-lg" />
          ))}
        </CardContent>
      </Card>
    )
  }

  if (error || !preferences) {
    return (
      <ErrorState
        title="Unable to load notification preferences"
        description="Please try again to manage your notification settings."
        onRetry={() => refetch()}
      />
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader>
          <CardTitle>Notification Channels</CardTitle>
          <CardDescription>
            Control how Meetora delivers real-time and email notifications.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-subtle">
          <PreferenceSwitch
            label="In-app notifications"
            description="Show real-time alerts inside the notification bell and inbox."
            checked={preferences.inAppEnabled}
            disabled={isSaving}
            onToggle={() =>
              handleUpdate({ inAppEnabled: !preferences.inAppEnabled })
            }
          />
          <PreferenceSwitch
            label="Email notifications"
            description="Receive invitation and important update emails."
            checked={preferences.emailEnabled}
            disabled={isSaving}
            onToggle={() =>
              handleUpdate({ emailEnabled: !preferences.emailEnabled })
            }
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Activity &amp; Reminders</CardTitle>
          <CardDescription>
            Choose which events generate in-app notifications.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-subtle">
          <PreferenceSwitch
            label="Meeting invitations"
            description="Notify when someone invites you to a scheduled or instant meeting."
            checked={preferences.meetingInvitations}
            disabled={isSaving}
            onToggle={() =>
              handleUpdate({
                meetingInvitations: !preferences.meetingInvitations,
              })
            }
          />
          <PreferenceSwitch
            label="Upcoming meeting reminders"
            description="Notify before your scheduled meetings begin."
            checked={preferences.meetingReminders}
            disabled={isSaving}
            onToggle={() =>
              handleUpdate({ meetingReminders: !preferences.meetingReminders })
            }
          />
          <div className="py-3">
            <SelectField
              label="Reminder lead time"
              hint="How early before a meeting start time we notify you."
              value={String(preferences.reminderMinutesBefore)}
              disabled={isSaving || !preferences.meetingReminders}
              options={REMINDER_OPTIONS}
              onValueChange={(value) =>
                handleUpdate({ reminderMinutesBefore: Number(value) })
              }
              className="max-w-xs"
            />
          </div>
          <PreferenceSwitch
            label="Meeting updates & cancellations"
            description="Notify when a host cancels a meeting you are invited to."
            checked={preferences.meetingUpdates}
            disabled={isSaving}
            onToggle={() =>
              handleUpdate({ meetingUpdates: !preferences.meetingUpdates })
            }
          />
          <PreferenceSwitch
            label="Workspace invitations"
            description="Notify when you are invited to join a workspace."
            checked={preferences.workspaceInvitations}
            disabled={isSaving}
            onToggle={() =>
              handleUpdate({
                workspaceInvitations: !preferences.workspaceInvitations,
              })
            }
          />
          <PreferenceSwitch
            label="Member activity"
            description="Notify workspace owners and admins when new members join."
            checked={preferences.memberActivity}
            disabled={isSaving}
            onToggle={() =>
              handleUpdate({ memberActivity: !preferences.memberActivity })
            }
          />
          <PreferenceSwitch
            label="Security alerts"
            description="Password changes, resets, and Google account linking events."
            checked={true}
            disabled={true}
            note="Always enabled to protect your account"
          />
        </CardContent>
      </Card>
    </div>
  )
}
