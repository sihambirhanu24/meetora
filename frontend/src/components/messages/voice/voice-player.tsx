'use client'

import * as React from 'react'
import { Play, Pause } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils/cn'

interface VoicePlayerProps {
  audioUrl: string
  duration?: number
  className?: string
}

export function VoicePlayer({ audioUrl, duration, className }: VoicePlayerProps) {
  const [isPlaying, setIsPlaying] = React.useState(false)
  const [currentTime, setCurrentTime] = React.useState(0)
  const [totalDuration, setTotalDuration] = React.useState(duration || 0)
  const audioRef = React.useRef<HTMLAudioElement>(null)

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  const togglePlayPause = () => {
    if (!audioRef.current) return

    if (isPlaying) {
      audioRef.current.pause()
    } else {
      audioRef.current.play()
    }
    setIsPlaying(!isPlaying)
  }

  React.useEffect(() => {
    const audio = audioRef.current
    if (!audio) return

    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime)
    }

    const handleLoadedMetadata = () => {
      setTotalDuration(audio.duration)
    }

    const handleEnded = () => {
      setIsPlaying(false)
      setCurrentTime(0)
    }

    audio.addEventListener('timeupdate', handleTimeUpdate)
    audio.addEventListener('loadedmetadata', handleLoadedMetadata)
    audio.addEventListener('ended', handleEnded)

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate)
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata)
      audio.removeEventListener('ended', handleEnded)
    }
  }, [])

  const progress = totalDuration > 0 ? (currentTime / totalDuration) * 100 : 0

  return (
    <div className={cn('flex items-center gap-3', className)}>
      <audio ref={audioRef} src={audioUrl} preload="metadata" />

      {/* Play/Pause Button */}
      <Button
        onClick={togglePlayPause}
        size="icon-sm"
        variant="ghost"
        className="shrink-0 text-[#B3CFE5] hover:bg-white/10 hover:text-[#F6FAFD]"
      >
        {isPlaying ? <Pause className="size-4" /> : <Play className="size-4" />}
      </Button>

      {/* Progress Bar */}
      <div className="flex-1">
        <div className="h-1 overflow-hidden rounded-full bg-[#0A1931]/60">
          <div
            className="h-full bg-gradient-to-r from-[#4A7FA7] to-[#B3CFE5] transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Time */}
      <span className="shrink-0 text-xs text-[#B3CFE5]/70 tabular-nums">
        {formatTime(currentTime)} / {formatTime(totalDuration)}
      </span>
    </div>
  )
}
