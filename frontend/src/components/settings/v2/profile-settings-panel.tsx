'use client'

import * as React from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Camera, Loader2, Trash2 } from 'lucide-react'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Avatar } from '@/components/ui/avatar'
import { AccountStatusBadge, Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { toast } from '@/components/ui/toaster'
import { extractApiError } from '@/lib/api/error'
import { profileApi } from '@/features/profile/api/profile-api'
import { AUTH_QUERY_KEY } from '@/features/auth/hooks/use-auth'
import type { User } from '@/features/auth/types'

const ALLOWED_FILE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp'])
const MAX_SOURCE_FILE_BYTES = 10 * 1024 * 1024 // 10 MB before client resize
const MAX_AVATAR_OUTPUT_BYTES = 64 * 1024 // Must match backend 64 KB cap
const AVATAR_SIZE = 256

/**
 * Center-crops and resizes a raster image to 256x256 via <canvas> so it fits
 * safely within the backend's 64 KB magic-byte-validated avatar limit.
 */
async function resizeAvatarFile(file: File): Promise<string> {
  if (!ALLOWED_FILE_TYPES.has(file.type)) {
    throw new Error('Please choose a PNG, JPEG, or WebP image. SVG files are not supported.')
  }
  if (file.size > MAX_SOURCE_FILE_BYTES) {
    throw new Error('Image is too large. Please pick a file smaller than 10 MB.')
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Could not read the selected image file.'))
      el.src = objectUrl
    })

    const canvas = document.createElement('canvas')
    canvas.width = AVATAR_SIZE
    canvas.height = AVATAR_SIZE
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Canvas image processing is unavailable in this browser.')
    }

    // Center-crop square
    const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height)
    const sx = ((img.naturalWidth || img.width) - minSide) / 2
    const sy = ((img.naturalHeight || img.height) - minSide) / 2
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, AVATAR_SIZE, AVATAR_SIZE)

    const attempts: Array<{ mime: string; quality: number }> = [
      { mime: 'image/webp', quality: 0.85 },
      { mime: 'image/webp', quality: 0.72 },
      { mime: 'image/webp', quality: 0.58 },
      { mime: 'image/jpeg', quality: 0.82 },
      { mime: 'image/jpeg', quality: 0.65 },
      { mime: 'image/jpeg', quality: 0.5 },
    ]

    for (const attempt of attempts) {
      const dataUrl = canvas.toDataURL(attempt.mime, attempt.quality)
      const base64Part = dataUrl.split(',')[1] || ''
      const approxBytes = Math.ceil((base64Part.length * 3) / 4)
      // Also guard against browsers that silently fall back to image/png on unsupported WebP
      if (
        (dataUrl.startsWith('data:image/webp;base64,') ||
          dataUrl.startsWith('data:image/jpeg;base64,') ||
          dataUrl.startsWith('data:image/png;base64,')) &&
        approxBytes <= MAX_AVATAR_OUTPUT_BYTES
      ) {
        return dataUrl
      }
    }

    throw new Error('Could not compress image under 64 KB. Please try a simpler image.')
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export interface ProfileSettingsPanelProps {
  user: User
}

export function ProfileSettingsPanel({ user }: ProfileSettingsPanelProps) {
  const queryClient = useQueryClient()
  const fileInputRef = React.useRef<HTMLInputElement>(null)

  const [firstName, setFirstName] = React.useState(user.firstName || '')
  const [lastName, setLastName] = React.useState(user.lastName || '')
  const [jobTitle, setJobTitle] = React.useState(user.jobTitle || '')
  const [bio, setBio] = React.useState(user.bio || '')
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({})
  const [isSaving, setIsSaving] = React.useState(false)
  const [isUploadingAvatar, setIsUploadingAvatar] = React.useState(false)
  const [isRemovingAvatar, setIsRemovingAvatar] = React.useState(false)
  const [confirmRemoveOpen, setConfirmRemoveOpen] = React.useState(false)

  React.useEffect(() => {
    setFirstName(user.firstName || '')
    setLastName(user.lastName || '')
    setJobTitle(user.jobTitle || '')
    setBio(user.bio || '')
  }, [user.firstName, user.lastName, user.jobTitle, user.bio])

  const displayName = `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email
  const hasChanges =
    firstName.trim() !== (user.firstName || '').trim() ||
    lastName.trim() !== (user.lastName || '').trim() ||
    jobTitle.trim() !== (user.jobTitle || '').trim() ||
    bio.trim() !== (user.bio || '').trim()

  const syncUserCache = (updated: Partial<User>) => {
    queryClient.setQueryData<User>(AUTH_QUERY_KEY, (prev) =>
      prev ? { ...prev, ...updated } : (updated as User)
    )
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    const nextErrors: Record<string, string> = {}

    if (!firstName.trim()) {
      nextErrors.firstName = 'First name is required'
    } else if (firstName.trim().length > 50) {
      nextErrors.firstName = 'First name must be 50 characters or fewer'
    }
    if (!lastName.trim()) {
      nextErrors.lastName = 'Last name is required'
    } else if (lastName.trim().length > 50) {
      nextErrors.lastName = 'Last name must be 50 characters or fewer'
    }
    if (jobTitle.trim().length > 100) {
      nextErrors.jobTitle = 'Job title must be 100 characters or fewer'
    }
    if (bio.trim().length > 500) {
      nextErrors.bio = 'Bio must be 500 characters or fewer'
    }

    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setIsSaving(true)
    try {
      const updated = await profileApi.updateProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        jobTitle: jobTitle.trim(),
        bio: bio.trim(),
      })
      syncUserCache(updated)
      toast.success('Profile updated')
    } catch (err) {
      toast.error(extractApiError(err, 'Could not update profile').message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setIsUploadingAvatar(true)
    try {
      const dataUrl = await resizeAvatarFile(file)
      const updated = await profileApi.updateAvatar(dataUrl)
      syncUserCache(updated)
      toast.success('Profile photo updated')
    } catch (err) {
      const message =
        err instanceof Error && !('isAxiosError' in err)
          ? err.message
          : extractApiError(err, 'Could not upload profile photo').message
      toast.error(message)
    } finally {
      setIsUploadingAvatar(false)
    }
  }

  const handleRemoveAvatar = async () => {
    setIsRemovingAvatar(true)
    try {
      const updated = await profileApi.removeAvatar()
      syncUserCache(updated)
      setConfirmRemoveOpen(false)
      toast.success('Profile photo removed')
    } catch (err) {
      toast.error(extractApiError(err, 'Could not remove profile photo').message)
    } finally {
      setIsRemovingAvatar(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Avatar Card */}
      <Card>
        <CardHeader>
          <CardTitle>Profile Photo</CardTitle>
          <CardDescription>
            Displayed next to your name in meetings, messages, and workspaces.
            PNG, JPEG, or WebP — automatically resized to 256×256.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="relative">
                <Avatar src={user.profileImage} name={displayName} size="xl" />
                {isUploadingAvatar ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 flex items-center justify-center rounded-full bg-navy/55 text-white"
                  >
                    <Loader2 className="size-5 animate-spin" />
                  </span>
                ) : null}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink-primary">
                  {displayName}
                </p>
                <p className="truncate text-xs text-ink-secondary">{user.email}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <AccountStatusBadge status={user.accountStatus} />
                  {user.emailVerified ? (
                    <Badge variant="success">Email verified</Badge>
                  ) : (
                    <Badge variant="warning">Email unverified</Badge>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={handleAvatarSelected}
                aria-label="Upload profile photo"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                isLoading={isUploadingAvatar}
                onClick={() => fileInputRef.current?.click()}
              >
                <Camera className="size-4" aria-hidden="true" />
                {user.profileImage ? 'Change photo' : 'Upload photo'}
              </Button>
              {user.profileImage ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isUploadingAvatar || isRemovingAvatar}
                  className="text-danger-foreground hover:bg-danger-soft hover:text-danger-foreground"
                  onClick={() => setConfirmRemoveOpen(true)}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  Remove
                </Button>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Profile Details Form */}
      <Card>
        <form onSubmit={handleSaveProfile} noValidate>
          <CardHeader>
            <CardTitle>Personal Information</CardTitle>
            <CardDescription>
              Update your display name and profile details visible to teammates.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="First name"
                value={firstName}
                onChange={(e) => {
                  setFirstName(e.target.value)
                  if (fieldErrors.firstName) {
                    setFieldErrors((prev) => ({ ...prev, firstName: '' }))
                  }
                }}
                error={fieldErrors.firstName}
                maxLength={50}
                autoComplete="given-name"
                required
              />
              <Input
                label="Last name"
                value={lastName}
                onChange={(e) => {
                  setLastName(e.target.value)
                  if (fieldErrors.lastName) {
                    setFieldErrors((prev) => ({ ...prev, lastName: '' }))
                  }
                }}
                error={fieldErrors.lastName}
                maxLength={50}
                autoComplete="family-name"
                required
              />
            </div>

            <Input
              label="Email address"
              type="email"
              value={user.email}
              disabled
              hint="Email address cannot be changed directly. Manage verification in the Security tab."
            />

            <Input
              label="Job title"
              value={jobTitle}
              onChange={(e) => {
                setJobTitle(e.target.value)
                if (fieldErrors.jobTitle) {
                  setFieldErrors((prev) => ({ ...prev, jobTitle: '' }))
                }
              }}
              placeholder="e.g. Product Designer, Engineering Lead"
              error={fieldErrors.jobTitle}
              maxLength={100}
              autoComplete="organization-title"
            />

            <div className="flex flex-col gap-1">
              <Textarea
                label="Bio"
                value={bio}
                onChange={(e) => {
                  setBio(e.target.value)
                  if (fieldErrors.bio) {
                    setFieldErrors((prev) => ({ ...prev, bio: '' }))
                  }
                }}
                placeholder="A short note about your role or working hours"
                rows={3}
                maxLength={500}
                error={fieldErrors.bio}
              />
              <span className="self-end text-[11px] tabular-nums text-ink-muted">
                {bio.length}/500
              </span>
            </div>
          </CardContent>
          <CardFooter className="flex items-center justify-between gap-3 border-t border-subtle bg-surface-muted/40 py-3.5">
            <span className="text-xs text-ink-muted">
              {hasChanges ? 'You have unsaved changes.' : 'All changes saved.'}
            </span>
            <div className="flex items-center gap-2">
              {hasChanges ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isSaving}
                  onClick={() => {
                    setFirstName(user.firstName || '')
                    setLastName(user.lastName || '')
                    setJobTitle(user.jobTitle || '')
                    setBio(user.bio || '')
                    setFieldErrors({})
                  }}
                >
                  Reset
                </Button>
              ) : null}
              <Button
                type="submit"
                size="sm"
                disabled={!hasChanges}
                isLoading={isSaving}
              >
                Save changes
              </Button>
            </div>
          </CardFooter>
        </form>
      </Card>

      <ConfirmDialog
        open={confirmRemoveOpen}
        onOpenChange={setConfirmRemoveOpen}
        title="Remove profile photo?"
        description="Your avatar will revert to your initials across meetings, messages, and workspaces."
        confirmLabel="Remove photo"
        variant="destructive"
        isLoading={isRemovingAvatar}
        onConfirm={handleRemoveAvatar}
      />
    </div>
  )
}
