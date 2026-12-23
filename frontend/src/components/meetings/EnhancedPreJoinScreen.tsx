'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { motion } from 'framer-motion'
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  Settings,
  Volume2,
  Users,
  Clock,
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  X,
  Info,
  ShieldCheck,
  FlipHorizontal2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils/cn'
import {
  readMeetingPreferences,
  type MeetingPreferences,
} from '@/lib/preferences/meeting-preferences'

interface PreJoinScreenProps {
  meetingTitle: string
  meetingDescription?: string
  userName: string
  hostName?: string
  startTime?: Date
  participantCount?: number
  requiresWaitingRoom?: boolean
  onJoin: (config: {
    audioEnabled: boolean
    videoEnabled: boolean
    displayName: string
    selectedAudioDevice?: string
    selectedVideoDevice?: string
  }) => void
  onCancel: () => void
}

type PermissionState = 'prompt' | 'granted' | 'denied' | 'checking'
type DeviceState = 'initializing' | 'ready' | 'error' | 'no-devices'

export function EnhancedPreJoinScreen({
  meetingTitle,
  meetingDescription,
  userName,
  hostName,
  startTime,
  participantCount = 0,
  requiresWaitingRoom = false,
  onJoin,
  onCancel,
}: PreJoinScreenProps) {
  // Hydrate saved browser-local A/V defaults once on mount
  const prefsRef = useRef<MeetingPreferences | null>(null)
  const [audioEnabled, setAudioEnabled] = useState(true)
  const [videoEnabled, setVideoEnabled] = useState(true)
  const [mirrorPreview, setMirrorPreview] = useState(true)
  const [displayName, setDisplayName] = useState(userName)
  const [showSettings, setShowSettings] = useState(false)
  const [isJoining, setIsJoining] = useState(false)
  const [inWaitingRoom, setInWaitingRoom] = useState(false)
  const [prefsHydrated, setPrefsHydrated] = useState(false)

  // Devices
  const [devices, setDevices] = useState<{
    audio: MediaDeviceInfo[]
    video: MediaDeviceInfo[]
    speaker: MediaDeviceInfo[]
  }>({
    audio: [],
    video: [],
    speaker: [],
  })
  const [selectedAudioDevice, setSelectedAudioDevice] = useState<string>('')
  const [selectedVideoDevice, setSelectedVideoDevice] = useState<string>('')
  const [selectedSpeakerDevice, setSelectedSpeakerDevice] = useState<string>('')
  const [deviceState, setDeviceState] = useState<DeviceState>('initializing')

  // Media stream & analyzer
  const [stream, setStream] = useState<MediaStream | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [audioLevel, setAudioLevel] = useState(0)
  const videoRef = useRef<HTMLVideoElement>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const animationFrameRef = useRef<number>()

  // Permissions & errors
  const [, setCameraPermission] = useState<PermissionState>('prompt')
  const [, setMicPermission] = useState<PermissionState>('prompt')
  const [errorMessage, setErrorMessage] = useState<string>('')
  const [errorType, setErrorType] = useState<'camera' | 'microphone' | 'both' | null>(null)

  // Compatibility
  const [isCompatible, setIsCompatible] = useState(true)
  const [compatibilityIssue, setCompatibilityIssue] = useState<string>('')

  // Speaker test
  const [isTestingAudio, setIsTestingAudio] = useState(false)
  const [testAudioPlaying, setTestAudioPlaying] = useState(false)
  const testAudioRef = useRef<HTMLAudioElement>(null)

  const hasAudioDevices = devices.audio.length > 0
  const hasVideoDevices = devices.video.length > 0

  useEffect(() => {
    setDisplayName((prev) => prev || userName)
  }, [userName])

  // Load saved local meeting preferences (D-MED-04)
  useEffect(() => {
    const prefs = readMeetingPreferences()
    prefsRef.current = prefs
    setAudioEnabled(prefs.defaultAudioEnabled)
    setVideoEnabled(prefs.defaultVideoEnabled)
    setMirrorPreview(prefs.mirrorPreview)
    setPrefsHydrated(true)
  }, [])

  // Browser compatibility check
  useEffect(() => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setIsCompatible(false)
      setCompatibilityIssue(
        'Your browser does not support video calls. Please use a recent version of Chrome, Firefox, Safari, or Edge.'
      )
      return
    }
    if (typeof MediaStream === 'undefined') {
      setIsCompatible(false)
      setCompatibilityIssue('MediaStream API is not supported in your browser.')
    }
  }, [])

  // Permissions state listener (best-effort; not supported on all browsers)
  const checkPermissions = useCallback(async () => {
    if (!navigator.permissions) return
    try {
      const cameraStatus = await navigator.permissions.query({
        name: 'camera' as PermissionName,
      })
      setCameraPermission(cameraStatus.state as PermissionState)
      cameraStatus.addEventListener('change', () => {
        setCameraPermission(cameraStatus.state as PermissionState)
      })
    } catch {
      // Ignore unsupported permission query
    }
    try {
      const micStatus = await navigator.permissions.query({
        name: 'microphone' as PermissionName,
      })
      setMicPermission(micStatus.state as PermissionState)
      micStatus.addEventListener('change', () => {
        setMicPermission(micStatus.state as PermissionState)
      })
    } catch {
      // Ignore unsupported permission query
    }
  }, [])

  useEffect(() => {
    checkPermissions()
  }, [checkPermissions])

  // Enumerate connected media devices and apply preferred device IDs if available
  const enumerateDevices = useCallback(async () => {
    try {
      setDeviceState((prev) => (prev === 'ready' ? 'ready' : 'initializing'))
      const deviceList = await navigator.mediaDevices.enumerateDevices()
      const audioDevices = deviceList.filter((d) => d.kind === 'audioinput')
      const videoDevices = deviceList.filter((d) => d.kind === 'videoinput')
      const speakerDevices = deviceList.filter((d) => d.kind === 'audiooutput')

      setDevices({
        audio: audioDevices,
        video: videoDevices,
        speaker: speakerDevices,
      })

      const prefs = prefsRef.current

      if (audioDevices.length > 0) {
        setSelectedAudioDevice((current) => {
          if (current && audioDevices.some((d) => d.deviceId === current)) {
            return current
          }
          if (
            prefs?.preferredAudioInputId &&
            audioDevices.some((d) => d.deviceId === prefs.preferredAudioInputId)
          ) {
            return prefs.preferredAudioInputId
          }
          return audioDevices[0].deviceId
        })
      }

      if (videoDevices.length > 0) {
        setSelectedVideoDevice((current) => {
          if (current && videoDevices.some((d) => d.deviceId === current)) {
            return current
          }
          if (
            prefs?.preferredVideoInputId &&
            videoDevices.some((d) => d.deviceId === prefs.preferredVideoInputId)
          ) {
            return prefs.preferredVideoInputId
          }
          return videoDevices[0].deviceId
        })
      }

      if (speakerDevices.length > 0) {
        setSelectedSpeakerDevice((current) => {
          if (current && speakerDevices.some((d) => d.deviceId === current)) {
            return current
          }
          if (
            prefs?.preferredAudioOutputId &&
            speakerDevices.some((d) => d.deviceId === prefs.preferredAudioOutputId)
          ) {
            return prefs.preferredAudioOutputId
          }
          return speakerDevices[0].deviceId
        })
      }

      if (audioDevices.length === 0 && videoDevices.length === 0) {
        setDeviceState('no-devices')
        setErrorMessage('No camera or microphone detected. Please connect a device.')
        setErrorType('both')
      } else {
        setDeviceState('ready')
        setErrorMessage((prev) => {
          if (audioDevices.length > 0 && errorType === 'microphone') return ''
          if (videoDevices.length > 0 && errorType === 'camera') return ''
          return prev
        })
        setErrorType((prev) => {
          if (audioDevices.length > 0 && prev === 'microphone') return null
          if (videoDevices.length > 0 && prev === 'camera') return null
          return prev
        })
      }
    } catch {
      setDeviceState('error')
      setErrorMessage('Failed to detect media devices. Please refresh the page.')
    }
  }, [errorType])

  useEffect(() => {
    if (!isCompatible || !prefsHydrated) return
    enumerateDevices()
    navigator.mediaDevices?.addEventListener('devicechange', enumerateDevices)
    return () => {
      navigator.mediaDevices?.removeEventListener('devicechange', enumerateDevices)
    }
  }, [enumerateDevices, isCompatible, prefsHydrated])

  const stopActiveResources = useCallback(() => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current)
      animationFrameRef.current = undefined
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => undefined)
      audioContextRef.current = null
    }
    analyserRef.current = null
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    setStream(null)
    setAudioLevel(0)
  }, [])

  const setupAudioMonitoring = useCallback((audioStream: MediaStream) => {
    try {
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => undefined)
      }
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext
      const audioContext = new AudioCtx()
      const analyser = audioContext.createAnalyser()
      const microphone = audioContext.createMediaStreamSource(audioStream)

      analyser.smoothingTimeConstant = 0.8
      analyser.fftSize = 1024
      microphone.connect(analyser)

      audioContextRef.current = audioContext
      analyserRef.current = analyser

      const dataArray = new Uint8Array(analyser.frequencyBinCount)

      const updateLevel = () => {
        if (!analyserRef.current) return
        analyserRef.current.getByteFrequencyData(dataArray)
        const average =
          dataArray.reduce((acc, val) => acc + val, 0) / dataArray.length
        setAudioLevel(Math.min(average / 128, 1))
        animationFrameRef.current = requestAnimationFrame(updateLevel)
      }
      updateLevel()
    } catch {
      // Audio meter is non-fatal
    }
  }, [])

  // Acquire preview media stream when toggles or selected devices change
  useEffect(() => {
    if (!isCompatible || !prefsHydrated || deviceState !== 'ready') return

    const wantAudio = audioEnabled && hasAudioDevices
    const wantVideo = videoEnabled && hasVideoDevices

    if (!wantAudio && !wantVideo) {
      stopActiveResources()
      return
    }

    let cancelled = false
    let localStream: MediaStream | null = null

    const acquire = async () => {
      stopActiveResources()
      setErrorMessage('')
      setErrorType(null)

      const constraints: MediaStreamConstraints = {
        audio: wantAudio
          ? {
              deviceId: selectedAudioDevice
                ? { ideal: selectedAudioDevice }
                : undefined,
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            }
          : false,
        video: wantVideo
          ? {
              deviceId: selectedVideoDevice
                ? { ideal: selectedVideoDevice }
                : undefined,
              width: { ideal: 1280 },
              height: { ideal: 720 },
              facingMode: 'user',
            }
          : false,
      }

      try {
        localStream = await navigator.mediaDevices.getUserMedia(constraints)
        if (cancelled) {
          localStream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = localStream
        setStream(localStream)

        if (wantAudio) setMicPermission('granted')
        if (wantVideo) setCameraPermission('granted')

        if (videoRef.current) {
          videoRef.current.srcObject = localStream
        }
        if (wantAudio && localStream.getAudioTracks().length > 0) {
          setupAudioMonitoring(localStream)
        }
      } catch (err: unknown) {
        if (cancelled) return
        const errorName =
          err && typeof err === 'object' && 'name' in err
            ? String((err as { name: unknown }).name)
            : ''

        if (
          errorName === 'NotAllowedError' ||
          errorName === 'PermissionDeniedError'
        ) {
          if (wantAudio && wantVideo) {
            setErrorMessage(
              'Camera and microphone access denied. Allow access in your browser settings and retry.'
            )
            setErrorType('both')
            setCameraPermission('denied')
            setMicPermission('denied')
          } else if (wantVideo) {
            setErrorMessage(
              'Camera access denied. Allow camera access in your browser settings.'
            )
            setErrorType('camera')
            setCameraPermission('denied')
          } else {
            setErrorMessage(
              'Microphone access denied. Allow microphone access in your browser settings.'
            )
            setErrorType('microphone')
            setMicPermission('denied')
          }
        } else if (
          errorName === 'NotFoundError' ||
          errorName === 'DevicesNotFoundError'
        ) {
          if (wantAudio && !wantVideo) {
            setErrorMessage('No microphone found. Please connect a microphone.')
            setErrorType('microphone')
          } else if (wantVideo && !wantAudio) {
            setErrorMessage('No camera found. Please connect a camera.')
            setErrorType('camera')
          } else {
            setErrorMessage(
              'No camera or microphone found. Please connect a device.'
            )
            setErrorType('both')
          }
        } else if (
          errorName === 'NotReadableError' ||
          errorName === 'TrackStartError'
        ) {
          setErrorMessage(
            'Your camera or microphone is already in use by another application.'
          )
          setErrorType('both')
        } else if (errorName === 'OverconstrainedError') {
          setErrorMessage(
            'The selected device does not support the requested constraints. Try another device.'
          )
          setErrorType('both')
        } else {
          setErrorMessage(
            'Unable to access media devices. Check your browser settings and try again.'
          )
          setErrorType('both')
        }
      }
    }

    acquire()

    return () => {
      cancelled = true
      if (localStream) {
        localStream.getTracks().forEach((track) => track.stop())
      }
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current)
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => undefined)
        audioContextRef.current = null
      }
    }
  }, [
    isCompatible,
    prefsHydrated,
    deviceState,
    audioEnabled,
    videoEnabled,
    hasAudioDevices,
    hasVideoDevices,
    selectedAudioDevice,
    selectedVideoDevice,
    setupAudioMonitoring,
    stopActiveResources,
  ])

  // Ensure <video> stays bound when stream updates
  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream
    }
  }, [stream])

  const testAudioPlayback = useCallback(async () => {
    if (!testAudioRef.current) return
    setIsTestingAudio(true)
    setTestAudioPlaying(true)
    try {
      const el = testAudioRef.current as HTMLAudioElement & {
        setSinkId?: (id: string) => Promise<void>
      }
      if (el.setSinkId && selectedSpeakerDevice) {
        await el.setSinkId(selectedSpeakerDevice)
      }
      await el.play()
      window.setTimeout(() => {
        setTestAudioPlaying(false)
        setIsTestingAudio(false)
      }, 1500)
    } catch {
      setTestAudioPlaying(false)
      setIsTestingAudio(false)
    }
  }, [selectedSpeakerDevice])

  const toggleAudio = useCallback(() => {
    if (!hasAudioDevices) {
      setErrorMessage('No microphone detected.')
      setErrorType('microphone')
      return
    }
    setAudioEnabled((prev) => !prev)
  }, [hasAudioDevices])

  const toggleVideo = useCallback(() => {
    if (!hasVideoDevices) {
      setErrorMessage('No camera detected.')
      setErrorType('camera')
      return
    }
    setVideoEnabled((prev) => !prev)
  }, [hasVideoDevices])

  const retryPermissions = useCallback(() => {
    setErrorMessage('')
    setErrorType(null)
    enumerateDevices()
    if (!audioEnabled && !videoEnabled) {
      setAudioEnabled(true)
      setVideoEnabled(true)
    }
  }, [audioEnabled, videoEnabled, enumerateDevices])

  const handleJoin = useCallback(() => {
    if (!displayName.trim()) {
      setErrorMessage('Please enter your display name.')
      return
    }
    setIsJoining(true)
    stopActiveResources()

    const payload = {
      audioEnabled,
      videoEnabled,
      displayName: displayName.trim(),
      selectedAudioDevice: selectedAudioDevice || undefined,
      selectedVideoDevice: selectedVideoDevice || undefined,
    }

    if (requiresWaitingRoom) {
      setInWaitingRoom(true)
      window.setTimeout(() => onJoin(payload), 1500)
    } else {
      onJoin(payload)
    }
  }, [
    displayName,
    audioEnabled,
    videoEnabled,
    selectedAudioDevice,
    selectedVideoDevice,
    requiresWaitingRoom,
    onJoin,
    stopActiveResources,
  ])

  const formatTime = (date: Date) =>
    date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  if (inWaitingRoom) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A1931] px-6 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(74,127,167,0.30),transparent_60%)]"
        />
        <div className="relative text-center">
          <div className="relative mx-auto mb-7 flex size-24 items-center justify-center">
            <div className="absolute inset-0 animate-spin rounded-full border-2 border-[#B3CFE5]/25 border-t-[#B3CFE5]" />
            <div className="flex size-16 items-center justify-center rounded-full bg-[#4A7FA7]/25 ring-1 ring-[#B3CFE5]/35">
              <Users className="size-7 text-[#B3CFE5]" aria-hidden="true" />
            </div>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">
            Waiting to join
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Connecting you to {meetingTitle}…
          </p>
        </div>
      </div>
    )
  }

  if (!isCompatible) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A1931] p-6 text-white">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#1A3D63] p-8 text-center shadow-2xl">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-rose-500/15 ring-1 ring-rose-500/30">
            <AlertCircle className="size-7 text-rose-400" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-semibold">Browser not supported</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            {compatibilityIssue}
          </p>
          <Button variant="secondary" className="mt-6 w-full" onClick={onCancel}>
            Go back
          </Button>
        </div>
      </div>
    )
  }

  const speakerSupported =
    typeof HTMLMediaElement !== 'undefined' &&
    'setSinkId' in HTMLMediaElement.prototype

  return (
    <div className="dark relative min-h-screen overflow-y-auto bg-[#0A1931] text-slate-100">
      {/* Subtle Calm Precision ambient illumination */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_80%_55%_at_50%_-15%,rgba(74,127,167,0.30),transparent_70%),radial-gradient(ellipse_60%_45%_at_85%_95%,rgba(179,207,229,0.14),transparent_65%)]"
      />

      <div className="relative mx-auto flex min-h-screen w-full max-w-6xl flex-col justify-center px-4 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="mb-7 text-center"
        >
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#B3CFE5]/25 bg-[#4A7FA7]/20 px-3 py-1 text-xs font-medium text-[#B3CFE5]">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            <span>Pre-join lobby</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            {meetingTitle}
          </h1>
          {meetingDescription ? (
            <p className="mx-auto mt-1.5 max-w-2xl text-sm text-slate-400">
              {meetingDescription}
            </p>
          ) : null}

          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-400">
            {hostName ? (
              <span className="inline-flex items-center gap-1.5">
                <Users className="size-3.5 text-slate-500" aria-hidden="true" />
                Host: <strong className="font-medium text-slate-200">{hostName}</strong>
              </span>
            ) : null}
            {startTime ? (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-3.5 text-slate-500" aria-hidden="true" />
                {formatTime(startTime)}
              </span>
            ) : null}
            {participantCount > 0 ? (
              <Badge variant="primary">
                {participantCount} {participantCount === 1 ? 'participant' : 'participants'}
              </Badge>
            ) : null}
          </div>
        </motion.div>

        {/* Main Split Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Video Preview */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col gap-4 lg:col-span-8"
          >
            <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/10 bg-[#1A3D63] shadow-2xl shadow-black/50">
              {deviceState === 'initializing' ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#1A3D63]">
                  <Loader2
                    className="mb-3 size-8 animate-spin text-[#B3CFE5]"
                    aria-hidden="true"
                  />
                  <p className="text-sm text-slate-400">Checking camera and microphone…</p>
                </div>
              ) : videoEnabled && stream && !errorMessage ? (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={cn(
                      'size-full object-cover',
                      mirrorPreview && '-scale-x-100'
                    )}
                  />
                  <div className="absolute left-4 top-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/55 px-3 py-1 text-xs font-medium text-white backdrop-blur-md">
                    <span className="size-2 animate-pulse rounded-full bg-emerald-400" />
                    Live preview
                  </div>
                  <div className="absolute bottom-4 left-4 rounded-lg border border-white/10 bg-black/55 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-md">
                    {displayName || 'You'}
                  </div>
                </>
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-[#1A3D63] to-[#11294A]/70 px-6 text-center">
                  <div className="mb-4 flex size-20 items-center justify-center rounded-full border border-white/10 bg-white/5">
                    {videoEnabled ? (
                      <Video className="size-8 text-slate-400" aria-hidden="true" />
                    ) : (
                      <VideoOff className="size-8 text-slate-400" aria-hidden="true" />
                    )}
                  </div>
                  <p className="text-sm font-medium text-slate-200">
                    {videoEnabled
                      ? errorMessage || 'Starting camera…'
                      : 'Camera is off'}
                  </p>
                  {displayName ? (
                    <p className="mt-1 text-xs text-slate-400">{displayName}</p>
                  ) : null}
                </div>
              )}

              {/* Floating Media Controls */}
              <div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-2.5 rounded-full border border-white/10 bg-[#0A1931]/75 p-1.5 backdrop-blur-xl">
                <button
                  type="button"
                  onClick={toggleAudio}
                  disabled={!hasAudioDevices}
                  aria-label={audioEnabled ? 'Mute microphone' : 'Unmute microphone'}
                  aria-pressed={audioEnabled}
                  className={cn(
                    'relative flex size-11 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B3CFE5] disabled:cursor-not-allowed disabled:opacity-45',
                    audioEnabled
                      ? 'bg-white/10 text-white hover:bg-white/20'
                      : 'bg-rose-600 text-white hover:bg-rose-500'
                  )}
                >
                  {audioEnabled ? (
                    <Mic className="size-5" aria-hidden="true" />
                  ) : (
                    <MicOff className="size-5" aria-hidden="true" />
                  )}
                  {audioEnabled && audioLevel > 0.12 ? (
                    <span className="absolute right-1 top-1 size-2 rounded-full bg-emerald-400" />
                  ) : null}
                </button>

                <button
                  type="button"
                  onClick={toggleVideo}
                  disabled={!hasVideoDevices}
                  aria-label={videoEnabled ? 'Turn off camera' : 'Turn on camera'}
                  aria-pressed={videoEnabled}
                  className={cn(
                    'flex size-11 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B3CFE5] disabled:cursor-not-allowed disabled:opacity-45',
                    videoEnabled
                      ? 'bg-white/10 text-white hover:bg-white/20'
                      : 'bg-rose-600 text-white hover:bg-rose-500'
                  )}
                >
                  {videoEnabled ? (
                    <Video className="size-5" aria-hidden="true" />
                  ) : (
                    <VideoOff className="size-5" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setMirrorPreview((prev) => !prev)}
                  aria-label={mirrorPreview ? 'Disable mirror preview' : 'Mirror preview'}
                  aria-pressed={mirrorPreview}
                  className={cn(
                    'flex size-11 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B3CFE5]',
                    mirrorPreview
                      ? 'bg-[#4A7FA7]/45 text-[#F6FAFD] hover:bg-[#4A7FA7]/60'
                      : 'bg-white/10 text-slate-300 hover:bg-white/20'
                  )}
                >
                  <FlipHorizontal2 className="size-5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowSettings((prev) => !prev)}
                  aria-label="Toggle device settings"
                  aria-pressed={showSettings}
                  className={cn(
                    'flex size-11 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B3CFE5]',
                    showSettings
                      ? 'bg-[#4A7FA7] text-white hover:bg-[#346890]'
                      : 'bg-white/10 text-white hover:bg-white/20'
                  )}
                >
                  <Settings className="size-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {errorMessage ? (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4"
              >
                <AlertCircle
                  className="mt-0.5 size-4 shrink-0 text-rose-400"
                  aria-hidden="true"
                />
                <div className="flex-1">
                  <p className="text-sm text-rose-200">{errorMessage}</p>
                  {errorType ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={retryPermissions}
                      className="mt-2.5"
                    >
                      <RefreshCw className="size-3.5" aria-hidden="true" />
                      Retry access
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* Live Microphone Level Bar */}
            {audioEnabled && !errorMessage ? (
              <div className="rounded-xl border border-white/10 bg-[#1A3D63]/80 px-4 py-3">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 text-slate-300">
                    <Mic className="size-3.5 text-[#B3CFE5]" aria-hidden="true" />
                    Microphone input
                  </span>
                  <span className="text-slate-400">
                    {audioLevel > 0.45
                      ? 'Strong signal'
                      : audioLevel > 0.12
                        ? 'Speaking'
                        : 'Silent'}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className={cn(
                      'h-full rounded-full transition-[width] duration-75',
                      audioLevel > 0.65
                        ? 'bg-emerald-400'
                        : audioLevel > 0.25
                          ? 'bg-[#B3CFE5]'
                          : 'bg-[#4A7FA7]'
                    )}
                    style={{ width: `${Math.min(audioLevel * 100, 100)}%` }}
                  />
                </div>
              </div>
            ) : null}
          </motion.div>

          {/* Right: Identity, Devices, Actions */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col gap-4 lg:col-span-4"
          >
            {/* Display Name Card */}
            <div className="rounded-2xl border border-white/10 bg-[#1A3D63]/85 p-5 shadow-lg">
              <label
                htmlFor="prejoin-display-name"
                className="mb-2 block text-xs font-medium uppercase tracking-wider text-slate-400"
              >
                Display name
              </label>
              <Input
                id="prejoin-display-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Enter your name"
                maxLength={100}
                className="border-white/10 bg-[#0A1931] text-white placeholder:text-slate-500"
              />
            </div>

            {/* Device Picker or Summary */}
            {showSettings ? (
              <div className="space-y-4 rounded-2xl border border-white/10 bg-[#1A3D63]/85 p-5 shadow-lg">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-white">Device settings</h2>
                  <button
                    type="button"
                    aria-label="Close device settings"
                    onClick={() => setShowSettings(false)}
                    className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>

                {hasAudioDevices ? (
                  <div>
                    <label
                      htmlFor="prejoin-mic"
                      className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300"
                    >
                      <Mic className="size-3.5 text-[#B3CFE5]" aria-hidden="true" />
                      Microphone
                    </label>
                    <select
                      id="prejoin-mic"
                      value={selectedAudioDevice}
                      onChange={(e) => setSelectedAudioDevice(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-[#0A1931] px-3 py-2 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4A7FA7]"
                    >
                      {devices.audio.map((d, i) => (
                        <option key={d.deviceId || i} value={d.deviceId}>
                          {d.label || `Microphone ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                {hasVideoDevices ? (
                  <div>
                    <label
                      htmlFor="prejoin-cam"
                      className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300"
                    >
                      <Video className="size-3.5 text-[#B3CFE5]" aria-hidden="true" />
                      Camera
                    </label>
                    <select
                      id="prejoin-cam"
                      value={selectedVideoDevice}
                      onChange={(e) => setSelectedVideoDevice(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-[#0A1931] px-3 py-2 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4A7FA7]"
                    >
                      {devices.video.map((d, i) => (
                        <option key={d.deviceId || i} value={d.deviceId}>
                          {d.label || `Camera ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                {devices.speaker.length > 0 && speakerSupported ? (
                  <div>
                    <label
                      htmlFor="prejoin-speaker"
                      className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300"
                    >
                      <Volume2 className="size-3.5 text-[#B3CFE5]" aria-hidden="true" />
                      Speaker
                    </label>
                    <select
                      id="prejoin-speaker"
                      value={selectedSpeakerDevice}
                      onChange={(e) => setSelectedSpeakerDevice(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-[#0A1931] px-3 py-2 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4A7FA7]"
                    >
                      {devices.speaker.map((d, i) => (
                        <option key={d.deviceId || i} value={d.deviceId}>
                          {d.label || `Speaker ${i + 1}`}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={isTestingAudio}
                      onClick={testAudioPlayback}
                      className="mt-2.5 w-full"
                    >
                      <Volume2 className="size-3.5" aria-hidden="true" />
                      {testAudioPlaying ? 'Playing test sound…' : 'Test speaker'}
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="space-y-3 rounded-2xl border border-white/10 bg-[#1A3D63]/85 p-5 shadow-lg">
                <h2 className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Device readiness
                </h2>

                {[
                  {
                    label: 'Microphone',
                    icon: Mic,
                    ready: hasAudioDevices,
                    detail: hasAudioDevices
                      ? `${devices.audio.length} ready`
                      : 'None',
                  },
                  {
                    label: 'Camera',
                    icon: Video,
                    ready: hasVideoDevices,
                    detail: hasVideoDevices
                      ? `${devices.video.length} ready`
                      : 'None',
                  },
                  {
                    label: 'Speaker',
                    icon: Volume2,
                    ready: devices.speaker.length > 0,
                    detail:
                      devices.speaker.length > 0
                        ? `${devices.speaker.length} ready`
                        : 'System default',
                  },
                ].map(({ label, icon: Icon, ready, detail }) => (
                  <div
                    key={label}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="inline-flex items-center gap-2 text-slate-300">
                      <Icon className="size-3.5 text-slate-400" aria-hidden="true" />
                      {label}
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 font-medium',
                        ready ? 'text-emerald-400' : 'text-amber-300'
                      )}
                    >
                      <CheckCircle2 className="size-3.5" aria-hidden="true" />
                      {detail}
                    </span>
                  </div>
                ))}

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowSettings(true)}
                  className="mt-1 w-full"
                >
                  <Settings className="size-3.5" aria-hidden="true" />
                  Configure devices
                </Button>
              </div>
            )}

            <div className="flex items-start gap-2.5 rounded-xl border border-[#B3CFE5]/25 bg-[#4A7FA7]/20 p-3.5 text-xs leading-relaxed text-[#F6FAFD]">
              <Info className="mt-0.5 size-4 shrink-0 text-[#B3CFE5]" aria-hidden="true" />
              <span>
                Your saved defaults from Settings &rarr; Meetings are applied
                automatically for this browser.
              </span>
            </div>

            {/* Join / Cancel */}
            <div className="flex flex-col gap-2.5 pt-1">
              <Button
                type="button"
                variant="primary"
                size="lg"
                disabled={!displayName.trim() || isJoining || deviceState === 'error'}
                isLoading={isJoining}
                onClick={handleJoin}
                className="w-full shadow-glow"
              >
                {!isJoining ? <Video className="size-4" aria-hidden="true" /> : null}
                {isJoining ? 'Joining meeting…' : 'Join meeting'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="md"
                disabled={isJoining}
                onClick={onCancel}
                className="w-full text-slate-300 hover:text-white"
              >
                Cancel
              </Button>
            </div>
          </motion.div>
        </div>

        <p className="mt-6 text-center text-xs text-slate-500">
          Having trouble with audio or video? Verify browser permissions for this site.
        </p>
      </div>

      {/* Real speaker test tone (short WAV data URI) */}
      <audio
        ref={testAudioRef}
        src="data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBTGH0fPTgjMGHm7A7+OZUQ0PVqzn77BdGgo+ltrzxnMnBSl+zPLaizsIGGS57OihUhELTKXh8bllHAU2jdXzzn0vBSF1xe/glEcMEVqx6O+rWBUIQ5zd8sFuJAUuhM/z1YU2Bhxqvu7mnFIOD1Kn4/G2ZB0GNJHb88p6LAUYP1jA9d2uWxoGQp3c9MFyKQUse8jy24k3CBpqv+3nnFIOD1On4/G1Yx0HN5DX8st8LQUebbru56FSDQ9TpuLyuWYdBjWN1PXPfS0FH3HG7+iZTw0PVKjl8rVkHAU2jtXzzn0vBR91xu/olU4MDVS"
      />
    </div>
  )
}
