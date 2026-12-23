'use client'

import * as React from 'react'
import { Track, type LocalParticipant } from 'livekit-client'

export interface LocalRecordingFile {
  blob: Blob
  fileName: string
  durationSeconds: number
}

export type LocalRecordingStatus =
  | 'idle'
  | 'starting'
  | 'recording'
  | 'stopping'
  | 'ready'
  | 'error'

interface RecordingSession {
  recorder: MediaRecorder
  mimeType: string
  captureStream: MediaStream
  audioContext?: AudioContext
  chunks: Blob[]
  startedAt: number
  onVideoEnded: () => void
  stopPromise?: Promise<LocalRecordingFile | null>
  resolveStop?: (recording: LocalRecordingFile | null) => void
  error?: string
}

const RECORDING_MIME_TYPES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4',
]

function getSupportedMimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null
  return (
    RECORDING_MIME_TYPES.find((mimeType) =>
      MediaRecorder.isTypeSupported(mimeType)
    ) ?? null
  )
}

function getRecordingError(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'AbortError') {
      return 'Screen-capture permission was not granted. No recording was created.'
    }
    if (error.name === 'NotFoundError') {
      return 'No capturable screen or browser tab was available.'
    }
    if (error.name === 'NotReadableError') {
      return 'The selected screen or tab could not be captured.'
    }
  }
  return error instanceof Error
    ? `Could not start local recording: ${error.message}`
    : 'Could not start local recording.'
}

function createRecordingName(title: string, mimeType: string): string {
  const safeTitle =
    title
      .trim()
      .replace(/[^a-z0-9_-]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'meetora-meeting'
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const extension = mimeType.toLowerCase().includes('mp4') ? 'mp4' : 'webm'
  return `${safeTitle}-${timestamp}.${extension}`
}

export function useLocalRecording({
  participant,
  meetingTitle,
  onRecordingReady,
}: {
  participant: LocalParticipant
  meetingTitle: string
  onRecordingReady: (recording: LocalRecordingFile) => void
}) {
  const sessionRef = React.useRef<RecordingSession | null>(null)
  const startingRef = React.useRef(false)
  const cancelStartRef = React.useRef(false)
  const isMountedRef = React.useRef(true)
  const meetingTitleRef = React.useRef(meetingTitle)
  const onRecordingReadyRef = React.useRef(onRecordingReady)
  const stopRecordingRef = React.useRef<() => Promise<LocalRecordingFile | null>>(
    () => Promise.resolve(null)
  )
  meetingTitleRef.current = meetingTitle
  onRecordingReadyRef.current = onRecordingReady

  const [status, setStatus] = React.useState<LocalRecordingStatus>('idle')
  const [startedAt, setStartedAt] = React.useState<number | null>(null)
  const [recording, setRecording] = React.useState<LocalRecordingFile | null>(
    null
  )
  const [error, setError] = React.useState<string | null>(null)

  const finishSession = React.useCallback(
    (session: RecordingSession) => {
      if (sessionRef.current !== session) return
      const videoTrack = session.captureStream.getVideoTracks()[0]
      videoTrack?.removeEventListener('ended', session.onVideoEnded)
      session.captureStream.getTracks().forEach((track) => track.stop())
      if (
        session.audioContext &&
        session.audioContext.state !== 'closed'
      ) {
        void session.audioContext
          .close()
          .catch((closeError: unknown) =>
            console.error('Could not close local recording audio context', closeError)
          )
      }
      sessionRef.current = null
      if (isMountedRef.current) {
        setStartedAt(null)
      }

      if (session.error) {
        if (isMountedRef.current) {
          setError(session.error)
          setStatus('error')
        }
        session.resolveStop?.(null)
        return
      }

      const resolvedMimeType = session.recorder.mimeType || session.mimeType
      const blob = new Blob(session.chunks, {
        type: resolvedMimeType,
      })
      if (blob.size === 0) {
        const message = 'The browser produced an empty recording. No file is available.'
        if (isMountedRef.current) {
          setError(message)
          setStatus('error')
        }
        session.resolveStop?.(null)
        return
      }

      const file: LocalRecordingFile = {
        blob,
        fileName: createRecordingName(meetingTitleRef.current, resolvedMimeType),
        durationSeconds: Math.max(
          1,
          Math.floor((Date.now() - session.startedAt) / 1000)
        ),
      }
      if (isMountedRef.current) {
        setRecording(file)
        setError(null)
        setStatus('ready')
      }
      onRecordingReadyRef.current(file)
      session.resolveStop?.(file)
    },
    []
  )

  const stopRecording = React.useCallback(() => {
    const session = sessionRef.current
    if (!session) {
      if (startingRef.current) cancelStartRef.current = true
      return Promise.resolve(null)
    }
    if (session.stopPromise) return session.stopPromise

    session.stopPromise = new Promise((resolve) => {
      session.resolveStop = resolve
    })
    setStatus('stopping')

    if (session.recorder.state === 'inactive') {
      finishSession(session)
    } else {
      try {
        session.recorder.stop()
      } catch (stopError) {
        session.error = getRecordingError(stopError)
        finishSession(session)
      }
    }

    return session.stopPromise
  }, [finishSession])

  const startRecording = React.useCallback(async () => {
    if (startingRef.current || sessionRef.current) return
    startingRef.current = true
    cancelStartRef.current = false
    setStatus('starting')
    setError(null)

    let captureStream: MediaStream | null = null
    let audioContext: AudioContext | undefined
    let session: RecordingSession | null = null

    try {
      const mimeType = getSupportedMimeType()
      if (!mimeType) {
        throw new Error(
          'This browser does not support a compatible local recording format.'
        )
      }
      if (!navigator.mediaDevices?.getDisplayMedia) {
        throw new Error('This browser does not support tab or screen capture.')
      }

      captureStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      })
      if (cancelStartRef.current) {
        captureStream.getTracks().forEach((track) => track.stop())
        setStatus('idle')
        setError(null)
        return
      }
      const videoTrack = captureStream.getVideoTracks()[0]
      if (!videoTrack || videoTrack.readyState !== 'live') {
        throw new Error('The selected browser tab or screen has no active video.')
      }
      const displaySurface = videoTrack.getSettings().displaySurface
      if (displaySurface && displaySurface !== 'browser') {
        throw new Error(
          'Select the Meetora browser tab in the capture picker to avoid recording other windows.'
        )
      }

      const displayAudioTracks = captureStream
        .getAudioTracks()
        .filter((track) => track.readyState === 'live')
      const microphonePublication = participant.getTrackPublication(
        Track.Source.Microphone
      )
      const microphoneTrack = microphonePublication?.track?.mediaStreamTrack
      const microphoneIsAvailable =
        microphoneTrack?.readyState === 'live' &&
        microphoneTrack.enabled &&
        !microphonePublication?.isMuted
      const audioTracks = [...displayAudioTracks]

      if (microphoneIsAvailable && microphoneTrack) {
        audioTracks.push(microphoneTrack)
      }

      let outputAudioTracks = audioTracks
      if (audioTracks.length > 1 && typeof window.AudioContext !== 'undefined') {
        audioContext = new window.AudioContext()
        await audioContext.resume()
        if (cancelStartRef.current) {
          captureStream.getTracks().forEach((track) => track.stop())
          await audioContext.close()
          setStatus('idle')
          setError(null)
          return
        }
        const destination = audioContext.createMediaStreamDestination()
        for (const audioTrack of audioTracks) {
          audioContext
            .createMediaStreamSource(new MediaStream([audioTrack]))
            .connect(destination)
        }
        outputAudioTracks = destination.stream.getAudioTracks()
      } else if (audioTracks.length > 1) {
        outputAudioTracks = displayAudioTracks.length
          ? displayAudioTracks
          : microphoneTrack
            ? [microphoneTrack]
            : []
      }

      const recordingStream = new MediaStream([
        videoTrack,
        ...outputAudioTracks,
      ])
      const recorder = new MediaRecorder(recordingStream, { mimeType })
      const currentSession: RecordingSession = {
        recorder,
        mimeType,
        captureStream,
        audioContext,
        chunks: [],
        startedAt: Date.now(),
        onVideoEnded: () => {
          void stopRecording()
        },
      }
      session = currentSession
      sessionRef.current = currentSession
      videoTrack.addEventListener('ended', currentSession.onVideoEnded)
      recorder.addEventListener('dataavailable', (event) => {
        if (event.data.size > 0) currentSession.chunks.push(event.data)
      })
      recorder.addEventListener('error', () => {
        currentSession.error =
          'The browser recording was interrupted. No complete file is available.'
        void stopRecording()
      })
      recorder.addEventListener('stop', () => finishSession(currentSession), {
        once: true,
      })

      recorder.start(1000)
      setRecording(null)
      setStartedAt(currentSession.startedAt)
      setStatus('recording')
    } catch (startError) {
      if (session) {
        session.captureStream
          .getVideoTracks()[0]
          ?.removeEventListener('ended', session.onVideoEnded)
        if (sessionRef.current === session) sessionRef.current = null
        if (session.recorder.state !== 'inactive') {
          try {
            session.recorder.stop()
          } catch (stopError) {
            console.error('Could not stop failed local recording', stopError)
          }
        }
      }
      if (captureStream) {
        captureStream.getTracks().forEach((track) => track.stop())
      }
      if (audioContext && audioContext.state !== 'closed') {
        void audioContext
          .close()
          .catch((closeError: unknown) =>
            console.error('Could not close local recording audio context', closeError)
          )
      }
      const message = getRecordingError(startError)
      if (cancelStartRef.current) {
        setStatus('idle')
        setError(null)
        return
      }
      setError(message)
      setStatus('error')
    } finally {
      startingRef.current = false
    }
  }, [finishSession, participant, stopRecording])

  stopRecordingRef.current = stopRecording

  React.useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      void stopRecordingRef.current()
    }
  }, [])

  return {
    status,
    startedAt,
    recording,
    error,
    startRecording,
    stopRecording,
  }
}
