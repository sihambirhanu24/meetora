'use client'

import * as React from 'react'
import { Laptop, Mic, RefreshCw, RotateCcw, Video, Volume2 } from 'lucide-react'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { SelectField } from '@/components/ui/select'
import { toast } from '@/components/ui/toaster'
import { useMeetingPreferences } from '@/lib/preferences/meeting-preferences'
import { cn } from '@/lib/utils/cn'

interface MediaDeviceList {
  audioInputs: MediaDeviceInfo[]
  videoInputs: MediaDeviceInfo[]
  audioOutputs: MediaDeviceInfo[]
}

function PreferenceSwitch({
  label,
  description,
  checked,
  disabled = false,
  onToggle,
}: {
  label: string
  description: string
  checked: boolean
  disabled?: boolean
  onToggle: () => void
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-ink-primary">{label}</div>
        <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
          {description}
        </p>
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

function toOptions(
  devices: MediaDeviceInfo[],
  fallbackPrefix: string,
  defaultLabel: string
) {
  return [
    { value: '__default__', label: defaultLabel },
    ...devices.map((device, index) => ({
      value: device.deviceId,
      label: device.label || `${fallbackPrefix} ${index + 1}`,
    })),
  ]
}

export function MeetingPreferencesPanel() {
  const { preferences, hydrated, updatePreferences, resetPreferences } =
    useMeetingPreferences()

  const [devices, setDevices] = React.useState<MediaDeviceList>({
    audioInputs: [],
    videoInputs: [],
    audioOutputs: [],
  })
  const [isLoadingDevices, setIsLoadingDevices] = React.useState(false)
  const [devicesSupported, setDevicesSupported] = React.useState(true)
  const [labelsHidden, setLabelsHidden] = React.useState(false)
  const [permissionMessage, setPermissionMessage] = React.useState<string | null>(
    null
  )

  const enumerate = React.useCallback(async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.enumerateDevices !== 'function'
    ) {
      setDevicesSupported(false)
      return
    }

    setIsLoadingDevices(true)
    try {
      const list = await navigator.mediaDevices.enumerateDevices()
      const audioInputs = list.filter((d) => d.kind === 'audioinput' && d.deviceId)
      const videoInputs = list.filter((d) => d.kind === 'videoinput' && d.deviceId)
      const audioOutputs = list.filter(
        (d) => d.kind === 'audiooutput' && d.deviceId
      )
      setDevices({ audioInputs, videoInputs, audioOutputs })
      const hasAnyLabel = list.some((d) => Boolean(d.label))
      setLabelsHidden(list.length > 0 && !hasAnyLabel)
    } catch {
      setPermissionMessage('Unable to read media devices in this browser.')
    } finally {
      setIsLoadingDevices(false)
    }
  }, [])

  React.useEffect(() => {
    enumerate()
    if (
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      'addEventListener' in navigator.mediaDevices
    ) {
      navigator.mediaDevices.addEventListener('devicechange', enumerate)
      return () => {
        navigator.mediaDevices.removeEventListener('devicechange', enumerate)
      }
    }
    return undefined
  }, [enumerate])

  const requestDeviceLabels = async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      return
    }
    setIsLoadingDevices(true)
    setPermissionMessage(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: true,
      })
      stream.getTracks().forEach((track) => track.stop())
      await enumerate()
      toast.success('Device names unlocked')
    } catch {
      setPermissionMessage(
        'Camera or microphone permission was denied. You can still choose defaults inside the meeting pre-join screen.'
      )
    } finally {
      setIsLoadingDevices(false)
    }
  }

  const handleToggle = (
    key: 'defaultAudioEnabled' | 'defaultVideoEnabled' | 'mirrorPreview',
    next: boolean
  ) => {
    updatePreferences({ [key]: next })
    toast.success('Meeting preference saved on this browser')
  }

  const handleDeviceChange = (
    key:
      | 'preferredAudioInputId'
      | 'preferredVideoInputId'
      | 'preferredAudioOutputId',
    value: string
  ) => {
    updatePreferences({ [key]: value === '__default__' ? '' : value })
    toast.success('Default device updated on this browser')
  }

  const supportsSpeakerSelection = devices.audioOutputs.length > 0

  return (
    <div className="flex flex-col gap-5">
      {/* Honest storage-scope note */}
      <div className="flex items-start gap-2.5 rounded-xl border border-subtle bg-surface-muted/60 px-4 py-3 text-xs text-ink-secondary">
        <Laptop className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <div className="flex flex-1 flex-wrap items-center justify-between gap-2">
          <span>
            Audio, video, and device defaults are stored locally in this browser
            so each computer can keep its own hardware configuration.
          </span>
          <Badge variant="default">Saved on this browser</Badge>
        </div>
      </div>

      {/* Join Defaults */}
      <Card>
        <CardHeader>
          <CardTitle>Meeting Join Defaults</CardTitle>
          <CardDescription>
            Choose your starting microphone, camera, and preview behavior before
            joining a meeting.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-subtle">
          <PreferenceSwitch
            label="Join with microphone on"
            description="Start meetings with your microphone unmuted by default."
            checked={preferences.defaultAudioEnabled}
            disabled={!hydrated}
            onToggle={() =>
              handleToggle(
                'defaultAudioEnabled',
                !preferences.defaultAudioEnabled
              )
            }
          />
          <PreferenceSwitch
            label="Join with camera on"
            description="Start meetings with your camera enabled by default."
            checked={preferences.defaultVideoEnabled}
            disabled={!hydrated}
            onToggle={() =>
              handleToggle(
                'defaultVideoEnabled',
                !preferences.defaultVideoEnabled
              )
            }
          />
          <PreferenceSwitch
            label="Mirror local video preview"
            description="Flip your own camera view horizontally like a mirror. Other participants always see the unmirrored feed."
            checked={preferences.mirrorPreview}
            disabled={!hydrated}
            onToggle={() =>
              handleToggle('mirrorPreview', !preferences.mirrorPreview)
            }
          />
        </CardContent>
      </Card>

      {/* Preferred Devices */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div>
            <CardTitle>Audio &amp; Video Devices</CardTitle>
            <CardDescription>
              Select preferred hardware detected on this browser.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            isLoading={isLoadingDevices}
            onClick={enumerate}
            disabled={!devicesSupported}
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Refresh
          </Button>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {!devicesSupported ? (
            <p className="text-xs text-ink-secondary">
              Your browser does not support device enumeration. Default system
              devices will be used automatically when you join a meeting.
            </p>
          ) : (
            <>
              {labelsHidden ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/25 bg-warning-soft/50 px-3.5 py-2.5 text-xs text-warning-foreground">
                  <span>
                    Allow camera and microphone access to display device names.
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={requestDeviceLabels}
                    isLoading={isLoadingDevices}
                  >
                    Allow access
                  </Button>
                </div>
              ) : null}

              {permissionMessage ? (
                <p className="text-xs text-danger-foreground">
                  {permissionMessage}
                </p>
              ) : null}

              <div className="flex flex-col gap-4">
                <div className="flex items-start gap-3">
                  <Mic className="mt-8 size-4 shrink-0 text-ink-muted" aria-hidden="true" />
                  <SelectField
                    label="Microphone"
                    value={preferences.preferredAudioInputId || '__default__'}
                    options={toOptions(
                      devices.audioInputs,
                      'Microphone',
                      'System default microphone'
                    )}
                    onValueChange={(value) =>
                      handleDeviceChange('preferredAudioInputId', value)
                    }
                    disabled={!hydrated || isLoadingDevices}
                    className="max-w-md"
                  />
                </div>

                <div className="flex items-start gap-3">
                  <Video className="mt-8 size-4 shrink-0 text-ink-muted" aria-hidden="true" />
                  <SelectField
                    label="Camera"
                    value={preferences.preferredVideoInputId || '__default__'}
                    options={toOptions(
                      devices.videoInputs,
                      'Camera',
                      'System default camera'
                    )}
                    onValueChange={(value) =>
                      handleDeviceChange('preferredVideoInputId', value)
                    }
                    disabled={!hydrated || isLoadingDevices}
                    className="max-w-md"
                  />
                </div>

                <div className="flex items-start gap-3">
                  <Volume2 className="mt-8 size-4 shrink-0 text-ink-muted" aria-hidden="true" />
                  <SelectField
                    label="Speakers"
                    value={preferences.preferredAudioOutputId || '__default__'}
                    options={toOptions(
                      devices.audioOutputs,
                      'Speaker',
                      'System default speakers'
                    )}
                    onValueChange={(value) =>
                      handleDeviceChange('preferredAudioOutputId', value)
                    }
                    disabled={
                      !hydrated || isLoadingDevices || !supportsSpeakerSelection
                    }
                    hint={
                      supportsSpeakerSelection
                        ? undefined
                        : 'Speaker selection is managed by your browser or operating system.'
                    }
                    className="max-w-md"
                  />
                </div>
              </div>
            </>
          )}
        </CardContent>
        <CardFooter className="flex items-center justify-end border-t border-subtle bg-surface-muted/40 py-3.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              resetPreferences()
              toast.success('Meeting defaults reset on this browser')
            }}
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Reset to defaults
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}
