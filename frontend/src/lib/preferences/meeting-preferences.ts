'use client'

import * as React from 'react'

export const MEETING_PREFERENCES_STORAGE_KEY = 'meetora-meeting-prefs'

export interface MeetingPreferences {
  defaultAudioEnabled: boolean
  defaultVideoEnabled: boolean
  mirrorPreview: boolean
  preferredAudioInputId: string
  preferredVideoInputId: string
  preferredAudioOutputId: string
}

export const DEFAULT_MEETING_PREFERENCES: MeetingPreferences = {
  defaultAudioEnabled: true,
  defaultVideoEnabled: true,
  mirrorPreview: true,
  preferredAudioInputId: '',
  preferredVideoInputId: '',
  preferredAudioOutputId: '',
}

export function readMeetingPreferences(): MeetingPreferences {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_MEETING_PREFERENCES }
  }
  try {
    const raw = window.localStorage.getItem(MEETING_PREFERENCES_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_MEETING_PREFERENCES }
    const parsed = JSON.parse(raw) as Partial<MeetingPreferences>
    return {
      defaultAudioEnabled:
        typeof parsed.defaultAudioEnabled === 'boolean'
          ? parsed.defaultAudioEnabled
          : DEFAULT_MEETING_PREFERENCES.defaultAudioEnabled,
      defaultVideoEnabled:
        typeof parsed.defaultVideoEnabled === 'boolean'
          ? parsed.defaultVideoEnabled
          : DEFAULT_MEETING_PREFERENCES.defaultVideoEnabled,
      mirrorPreview:
        typeof parsed.mirrorPreview === 'boolean'
          ? parsed.mirrorPreview
          : DEFAULT_MEETING_PREFERENCES.mirrorPreview,
      preferredAudioInputId:
        typeof parsed.preferredAudioInputId === 'string'
          ? parsed.preferredAudioInputId
          : '',
      preferredVideoInputId:
        typeof parsed.preferredVideoInputId === 'string'
          ? parsed.preferredVideoInputId
          : '',
      preferredAudioOutputId:
        typeof parsed.preferredAudioOutputId === 'string'
          ? parsed.preferredAudioOutputId
          : '',
    }
  } catch {
    return { ...DEFAULT_MEETING_PREFERENCES }
  }
}

export function writeMeetingPreferences(next: MeetingPreferences): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(
      MEETING_PREFERENCES_STORAGE_KEY,
      JSON.stringify(next)
    )
  } catch {
    // Ignore storage quota or privacy-mode errors safely
  }
}

/**
 * Browser-local meeting and audio/video defaults hook.
 * Explicitly scoped to this browser/device via localStorage (not synced to backend DB).
 */
export function useMeetingPreferences() {
  const [preferences, setPreferences] = React.useState<MeetingPreferences>(
    DEFAULT_MEETING_PREFERENCES
  )
  const [hydrated, setHydrated] = React.useState(false)

  React.useEffect(() => {
    setPreferences(readMeetingPreferences())
    setHydrated(true)
  }, [])

  const updatePreferences = React.useCallback(
    (patch: Partial<MeetingPreferences>) => {
      setPreferences((prev) => {
        const next: MeetingPreferences = { ...prev, ...patch }
        writeMeetingPreferences(next)
        return next
      })
    },
    []
  )

  const resetPreferences = React.useCallback(() => {
    const next = { ...DEFAULT_MEETING_PREFERENCES }
    setPreferences(next)
    writeMeetingPreferences(next)
  }, [])

  return {
    preferences,
    hydrated,
    updatePreferences,
    resetPreferences,
  }
}
