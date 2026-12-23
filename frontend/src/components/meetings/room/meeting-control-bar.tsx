'use client'

import * as React from 'react'
import {
  Hand,
  MessageSquare,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  PhoneOff,
  Shield,
  SmilePlus,
  Users,
  Video,
  VideoOff,
  LayoutGrid,
  Square,
} from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { SimpleTooltip } from '@/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { MeetingRoomPermissions } from '@/features/meetings/types'
import { ALLOWED_REACTIONS, type ActiveDrawer } from './types'
import { LocalRecordingControl } from './local-recording-control'
import type {
  LocalRecordingFile,
  LocalRecordingStatus,
} from './use-local-recording'

export interface MeetingControlBarProps {
  isHost: boolean
  isMuted: boolean
  isCameraOff: boolean
  isScreenSharing: boolean
  isHandRaised: boolean
  canScreenShare: boolean
  canUnmute: boolean
  layoutMode: 'grid' | 'spotlight'
  activeDrawer: ActiveDrawer
  unreadMessages: number
  raisedHandCount: number
  participantCount: number
  permissions: MeetingRoomPermissions
  recordingStatus: LocalRecordingStatus
  recordingStartedAt: number | null
  localRecording: LocalRecordingFile | null
  recordingError: string | null
  onStartRecording: () => void
  onStopRecording: () => void
  onToggleMic: () => void
  onToggleCamera: () => void
  onToggleScreenShare: () => void
  onToggleHand: () => void
  onSendReaction: (emoji: string) => void
  onToggleLayout: () => void
  onToggleDrawer: (drawer: Exclude<ActiveDrawer, null>) => void
  onUpdatePermissions: (patch: Partial<MeetingRoomPermissions>) => void
  onRequestLeave: () => void
  onRequestEndForAll: () => void
}

function ControlButton({
  active = false,
  danger = false,
  disabled = false,
  label,
  badge,
  onClick,
  children,
}: {
  active?: boolean
  danger?: boolean
  disabled?: boolean
  label: string
  badge?: number
  onClick?: () => void
  children: React.ReactNode
}) {
  return (
    <SimpleTooltip label={label} side="top">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        aria-pressed={active || undefined}
        className={cn(
          'relative inline-flex size-10 sm:size-11 items-center justify-center rounded-full border transition-[background-color,border-color,color,transform] duration-150 active:scale-95',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
          'disabled:cursor-not-allowed disabled:opacity-45',
          danger
            ? 'border-danger/40 bg-danger-soft text-danger hover:bg-danger hover:text-white'
            : active
              ? 'border-primary/40 bg-primary text-white shadow-sm'
              : 'border-subtle bg-surface-elevated text-ink-primary hover:border-strong hover:bg-surface-muted'
        )}
      >
        {children}
        {badge && badge > 0 ? (
          <span
            aria-label={`${badge} unread`}
            className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-white ring-2 ring-surface tabular-nums"
          >
            {badge > 9 ? '9+' : badge}
          </span>
        ) : null}
      </button>
    </SimpleTooltip>
  )
}

/**
 * Calm studio floating pill control bar.
 * Note: No captions button is rendered until a real transcription service is implemented.
 */
export function MeetingControlBar({
  isHost,
  isMuted,
  isCameraOff,
  isScreenSharing,
  isHandRaised,
  canScreenShare,
  canUnmute,
  layoutMode,
  activeDrawer,
  unreadMessages,
  raisedHandCount,
  participantCount,
  permissions,
  recordingStatus,
  recordingStartedAt,
  localRecording,
  recordingError,
  onStartRecording,
  onStopRecording,
  onToggleMic,
  onToggleCamera,
  onToggleScreenShare,
  onToggleHand,
  onSendReaction,
  onToggleLayout,
  onToggleDrawer,
  onUpdatePermissions,
  onRequestLeave,
  onRequestEndForAll,
}: MeetingControlBarProps) {
  const micLocked = !isHost && isMuted && !canUnmute

  return (
    <nav
      aria-label="Meeting controls"
      className="flex shrink-0 items-center justify-center px-3 pb-4 pt-2 sm:px-5"
    >
      <div className="flex max-w-full items-center gap-1.5 sm:gap-2 overflow-x-auto rounded-full border border-subtle bg-surface/95 px-3 py-2 shadow-xl backdrop-blur-md scrollbar-thin">
        {/* Media controls */}
        <ControlButton
          danger={isMuted}
          disabled={micLocked}
          label={
            micLocked
              ? 'Unmuting disabled by host'
              : isMuted
                ? 'Unmute microphone'
                : 'Mute microphone'
          }
          onClick={onToggleMic}
        >
          {isMuted ? (
            <MicOff className="size-[18px]" aria-hidden="true" />
          ) : (
            <Mic className="size-[18px]" aria-hidden="true" />
          )}
        </ControlButton>

        <ControlButton
          danger={isCameraOff}
          label={isCameraOff ? 'Turn camera on' : 'Turn camera off'}
          onClick={onToggleCamera}
        >
          {isCameraOff ? (
            <VideoOff className="size-[18px]" aria-hidden="true" />
          ) : (
            <Video className="size-[18px]" aria-hidden="true" />
          )}
        </ControlButton>

        <ControlButton
          active={isScreenSharing}
          disabled={!isHost && !canScreenShare && !isScreenSharing}
          label={
            !isHost && !canScreenShare && !isScreenSharing
              ? 'Screen sharing disabled by host'
              : isScreenSharing
                ? 'Stop screen sharing'
                : 'Share screen'
          }
          onClick={onToggleScreenShare}
        >
          {isScreenSharing ? (
            <MonitorOff className="size-[18px]" aria-hidden="true" />
          ) : (
            <MonitorUp className="size-[18px]" aria-hidden="true" />
          )}
        </ControlButton>

        {isHost ? (
          <LocalRecordingControl
            status={recordingStatus}
            startedAt={recordingStartedAt}
            recording={localRecording}
            error={recordingError}
            onStart={onStartRecording}
            onStop={onStopRecording}
          />
        ) : null}

        <span className="mx-0.5 hidden h-6 w-px bg-subtle sm:block" aria-hidden="true" />

        {/* Interactions: hand raise + reactions */}
        <ControlButton
          active={isHandRaised}
          label={isHandRaised ? 'Lower hand' : 'Raise hand'}
          onClick={onToggleHand}
        >
          <Hand className="size-[18px]" aria-hidden="true" />
        </ControlButton>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Send reaction"
              className="inline-flex size-10 sm:size-11 items-center justify-center rounded-full border border-subtle bg-surface-elevated text-ink-primary transition-[background-color,border-color,transform] duration-150 hover:border-strong hover:bg-surface-muted active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
            >
              <SmilePlus className="size-[18px]" aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="center" className="min-w-0 p-1.5">
            <div className="flex items-center gap-1">
              {ALLOWED_REACTIONS.map((emoji) => (
                <DropdownMenuItem
                  key={emoji}
                  onClick={() => onSendReaction(emoji)}
                  aria-label={`React with ${emoji}`}
                  className="size-9 justify-center rounded-lg p-0 text-lg hover:scale-110 transition-transform"
                >
                  {emoji}
                </DropdownMenuItem>
              ))}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        <span className="mx-0.5 hidden h-6 w-px bg-subtle sm:block" aria-hidden="true" />

        {/* Layout + Drawers */}
        <ControlButton
          label={layoutMode === 'grid' ? 'Switch to spotlight view' : 'Switch to grid view'}
          onClick={onToggleLayout}
        >
          {layoutMode === 'grid' ? (
            <Square className="size-[16px]" aria-hidden="true" />
          ) : (
            <LayoutGrid className="size-[18px]" aria-hidden="true" />
          )}
        </ControlButton>

        <ControlButton
          active={activeDrawer === 'chat'}
          label="Toggle chat"
          badge={activeDrawer === 'chat' ? 0 : unreadMessages}
          onClick={() => onToggleDrawer('chat')}
        >
          <MessageSquare className="size-[18px]" aria-hidden="true" />
        </ControlButton>

        <ControlButton
          active={activeDrawer === 'participants'}
          label={`Participants (${participantCount})`}
          badge={activeDrawer === 'participants' ? 0 : raisedHandCount}
          onClick={() => onToggleDrawer('participants')}
        >
          <Users className="size-[18px]" aria-hidden="true" />
        </ControlButton>

        {/* Host Controls menu (strictly host-only) */}
        {isHost ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Host controls"
                className="inline-flex size-10 sm:size-11 items-center justify-center rounded-full border border-primary/30 bg-accent-soft text-accent-soft-foreground transition-colors hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
              >
                <Shield className="size-[18px]" aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="end" className="w-60">
              <DropdownMenuLabel>Participant permissions</DropdownMenuLabel>
              <DropdownMenuCheckboxItem
                checked={permissions.allowScreenShare}
                onCheckedChange={(checked) =>
                  onUpdatePermissions({ allowScreenShare: Boolean(checked) })
                }
              >
                Allow screen sharing
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem
                checked={permissions.allowChat}
                onCheckedChange={(checked) =>
                  onUpdatePermissions({ allowChat: Boolean(checked) })
                }
              >
                Allow in-meeting chat
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem
                checked={permissions.allowUnmute}
                onCheckedChange={(checked) =>
                  onUpdatePermissions({ allowUnmute: Boolean(checked) })
                }
              >
                Allow participants to unmute
              </DropdownMenuCheckboxItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onClick={onRequestEndForAll}>
                <PhoneOff aria-hidden="true" />
                End meeting for everyone
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}

        <span className="mx-0.5 h-6 w-px bg-subtle" aria-hidden="true" />

        {/* Leave button */}
        <button
          type="button"
          onClick={onRequestLeave}
          aria-label="Leave meeting"
          className="inline-flex h-10 sm:h-11 items-center gap-2 rounded-full bg-danger px-4 sm:px-5 text-sm font-semibold text-white shadow-sm transition-[background-color,transform] duration-150 hover:bg-danger-hover active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger/50"
        >
          <PhoneOff className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">Leave</span>
        </button>
      </div>
    </nav>
  )
}
