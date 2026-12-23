'use client'

import * as React from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Mic, Square, Trash2, Send, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils/cn'

interface VoiceRecorderProps {
  onRecordingComplete: (audioBlob: Blob) => Promise<void>
  onCancel: () => void
  className?: string
}

export function VoiceRecorder({ onRecordingComplete, onCancel, className }: VoiceRecorderProps) {
  const [isRecording, setIsRecording] = React.useState(false)
  const [recordingTime, setRecordingTime] = React.useState(0)
  const [audioBlob, setAudioBlob] = React.useState<Blob | null>(null)
  const [isSending, setIsSending] = React.useState(false)
  
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null)
  const chunksRef = React.useRef<Blob[]>([])
  const timerRef = React.useRef<number | null>(null)
  const streamRef = React.useRef<MediaStream | null>(null)

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus',
      })
      mediaRecorderRef.current = mediaRecorder
      chunksRef.current = []

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data)
        }
      }

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' })
        setAudioBlob(blob)
        
        // Stop all tracks
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop())
        }
      }

      mediaRecorder.start()
      setIsRecording(true)
      setRecordingTime(0)

      // Start timer
      timerRef.current = window.setInterval(() => {
        setRecordingTime((prev) => prev + 1)
      }, 1000)
    } catch (error) {
      console.error('Failed to start recording:', error)
      alert('Failed to access microphone. Please grant permission.')
    }
  }

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop()
      setIsRecording(false)
      
      if (timerRef.current) {
        window.clearInterval(timerRef.current)
        timerRef.current = null
      }
    }
  }

  const handleSend = async () => {
    if (!audioBlob || isSending) return
    
    setIsSending(true)
    try {
      await onRecordingComplete(audioBlob)
    } catch (error) {
      console.error('Failed to send voice message:', error)
    } finally {
      setIsSending(false)
    }
  }

  const handleCancel = () => {
    if (isRecording) {
      stopRecording()
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
    }
    if (timerRef.current) {
      window.clearInterval(timerRef.current)
    }
    onCancel()
  }

  React.useEffect(() => {
    // Start recording immediately on mount
    startRecording()

    return () => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current)
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
      }
    }
  }, [])

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 10 }}
      className={cn(
        'flex items-center gap-3 rounded-lg border border-[#4A7FA7]/30 bg-[#1A3D63]/60 p-3 backdrop-blur-sm',
        className
      )}
    >
      {/* Recording Indicator */}
      <div className="flex items-center gap-2">
        {isRecording ? (
          <>
            <motion.div
              animate={{ scale: [1, 1.2, 1] }}
              transition={{ repeat: Infinity, duration: 1.5 }}
              className="size-3 rounded-full bg-red-500"
            />
            <span className="text-sm font-medium text-[#F6FAFD]">
              {formatTime(recordingTime)}
            </span>
          </>
        ) : audioBlob ? (
          <>
            <div className="size-3 rounded-full bg-[#4A7FA7]" />
            <span className="text-sm font-medium text-[#F6FAFD]">
              {formatTime(recordingTime)}
            </span>
          </>
        ) : null}
      </div>

      {/* Waveform Animation (decorative) */}
      {isRecording && (
        <div className="flex flex-1 items-center gap-0.5">
          {[...Array(20)].map((_, i) => (
            <motion.div
              key={i}
              animate={{
                height: [4, 12, 4],
              }}
              transition={{
                repeat: Infinity,
                duration: 0.8,
                delay: i * 0.05,
              }}
              className="w-0.5 rounded-full bg-[#4A7FA7]"
            />
          ))}
        </div>
      )}

      {/* Controls */}
      <div className="flex items-center gap-1">
        {isRecording ? (
          <Button
            onClick={stopRecording}
            size="icon-sm"
            className="bg-red-500 text-white hover:bg-red-600"
            aria-label="Stop recording"
          >
            <Square className="size-4" />
          </Button>
        ) : audioBlob ? (
          <>
            <Button
              onClick={handleCancel}
              variant="ghost"
              size="icon-sm"
              disabled={isSending}
              className="text-[#B3CFE5] hover:bg-white/10 hover:text-[#F6FAFD]"
              aria-label="Delete recording"
            >
              <Trash2 className="size-4" />
            </Button>
            <Button
              onClick={handleSend}
              disabled={isSending}
              size="icon-sm"
              className="bg-gradient-to-br from-[#4A7FA7] to-[#1A3D63] text-[#F6FAFD] shadow-lg hover:from-[#4A7FA7]/90 hover:to-[#1A3D63]/90"
              aria-label="Send voice message"
            >
              {isSending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}
            </Button>
          </>
        ) : null}

        <Button
          onClick={handleCancel}
          variant="ghost"
          size="icon-sm"
          disabled={isSending}
          className="text-[#B3CFE5] hover:bg-white/10 hover:text-[#F6FAFD]"
          aria-label="Cancel"
        >
          ✕
        </Button>
      </div>
    </motion.div>
  )
}
