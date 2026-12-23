'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Video, 
  VideoOff, 
  Mic, 
  MicOff, 
  Settings, 
  Volume2,
  VolumeX,
  Monitor,
  Users,
  Clock,
  AlertCircle,
  CheckCircle,
  Loader2,
  RefreshCw,
  X,
  Info
} from 'lucide-react';

interface PreJoinScreenProps {
  meetingTitle: string;
  meetingDescription?: string;
  userName: string;
  hostName?: string;
  startTime?: Date;
  participantCount?: number;
  requiresWaitingRoom?: boolean;
  onJoin: (config: { 
    audioEnabled: boolean; 
    videoEnabled: boolean; 
    displayName: string;
    selectedAudioDevice?: string;
    selectedVideoDevice?: string;
  }) => void;
  onCancel: () => void;
}

type PermissionState = 'prompt' | 'granted' | 'denied' | 'checking';
type DeviceState = 'initializing' | 'ready' | 'error' | 'no-devices';

export function PreJoinScreen({ 
  meetingTitle,
  meetingDescription,
  userName, 
  hostName,
  startTime,
  participantCount = 0,
  requiresWaitingRoom = false,
  onJoin, 
  onCancel 
}: PreJoinScreenProps) {
  // State Management
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [displayName, setDisplayName] = useState(userName);
  const [showSettings, setShowSettings] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [permissionError, setPermissionError] = useState('');
  
  // Device Management
  const [devices, setDevices] = useState<{ audio: MediaDeviceInfo[]; video: MediaDeviceInfo[]; speaker: MediaDeviceInfo[] }>({
    audio: [],
    video: [],
    speaker: [],
  });
  const [selectedAudioDevice, setSelectedAudioDevice] = useState<string>('');
  const [selectedVideoDevice, setSelectedVideoDevice] = useState<string>('');
  const [selectedSpeakerDevice, setSelectedSpeakerDevice] = useState<string>('');
  const [deviceState, setDeviceState] = useState<DeviceState>('initializing');
  
  // Media Stream
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number>();
  
  // Permission & Error Handling
  const [cameraPermission, setCameraPermission] = useState<PermissionState>('prompt');
  const [micPermission, setMicPermission] = useState<PermissionState>('prompt');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [errorType, setErrorType] = useState<'camera' | 'microphone' | 'both' | null>(null);
  
  // Browser Compatibility
  const [isCompatible, setIsCompatible] = useState(true);
  const [compatibilityIssue, setCompatibilityIssue] = useState<string>('');
  
  // Audio Testing
  const [isTestingAudio, setIsTestingAudio] = useState(false);
  const [testAudioLevel, setTestAudioLevel] = useState(0);
  const testAudioRef = useRef<HTMLAudioElement>(null);

  // Check browser compatibility on mount
  useEffect(() => {
    const checkCompatibility = () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setIsCompatible(false);
        setCompatibilityIssue('Your browser does not support video calls. Please use Chrome, Firefox, Safari, or Edge.');
        return false;
      }
      
      // Check for required APIs
      if (typeof MediaStream === 'undefined') {
        setIsCompatible(false);
        setCompatibilityIssue('MediaStream API is not supported in your browser.');
        return false;
      }
      
      return true;
    };
    
    checkCompatibility();
  }, []);
  
  // Check permissions
  const checkPermissions = useCallback(async () => {
    if (!navigator.permissions) return;
    
    try {
      const cameraStatus = await navigator.permissions.query({ name: 'camera' as PermissionName });
      setCameraPermission(cameraStatus.state as PermissionState);
      
      cameraStatus.addEventListener('change', () => {
        setCameraPermission(cameraStatus.state as PermissionState);
      });
    } catch (error) {
      console.log('Permission API not fully supported');
    }
    
    try {
      const micStatus = await navigator.permissions.query({ name: 'microphone' as PermissionName });
      setMicPermission(micStatus.state as PermissionState);
      
      micStatus.addEventListener('change', () => {
        setMicPermission(micStatus.state as PermissionState);
      });
    } catch (error) {
      console.log('Permission API not fully supported');
    }
  }, []);
  
  useEffect(() => {
    checkPermissions();
  }, [checkPermissions]);
  
  // Get available devices
  const enumerateDevices = useCallback(async () => {
    try {
      setDeviceState('initializing');
      const deviceList = await navigator.mediaDevices.enumerateDevices();
      
      const audioDevices = deviceList.filter((d) => d.kind === 'audioinput');
      const videoDevices = deviceList.filter((d) => d.kind === 'videoinput');
      const speakerDevices = deviceList.filter((d) => d.kind === 'audiooutput');
      
      setDevices({ 
        audio: audioDevices, 
        video: videoDevices,
        speaker: speakerDevices 
      });
      
      // Set default devices
      if (audioDevices.length > 0 && !selectedAudioDevice) {
        setSelectedAudioDevice(audioDevices[0].deviceId);
      }
      if (videoDevices.length > 0 && !selectedVideoDevice) {
        setSelectedVideoDevice(videoDevices[0].deviceId);
      }
      if (speakerDevices.length > 0 && !selectedSpeakerDevice) {
        setSelectedSpeakerDevice(speakerDevices[0].deviceId);
      }
      
      if (audioDevices.length === 0 && videoDevices.length === 0) {
        setDeviceState('no-devices');
        setErrorMessage('No camera or microphone detected. Please connect a device.');
        setErrorType('both');
      } else {
        setDeviceState('ready');
      }
    } catch (error) {
      console.error('Error enumerating devices:', error);
      setDeviceState('error');
      setErrorMessage('Failed to detect devices. Please refresh the page.');
    }
  }, [selectedAudioDevice, selectedVideoDevice, selectedSpeakerDevice]);
  
  // Listen for device changes
  useEffect(() => {
    navigator.mediaDevices?.addEventListener('devicechange', enumerateDevices);
    
    return () => {
      navigator.mediaDevices?.removeEventListener('devicechange', enumerateDevices);
    };
  }, [enumerateDevices]);
  
  // Initial device enumeration
  useEffect(() => {
    enumerateDevices();
  }, [enumerateDevices]);

  // Get media stream
  useEffect(() => {
    let currentStream: MediaStream | null = null;

    const getMediaStream = async () => {
      try {
        // Stop existing stream
        if (stream) {
          stream.getTracks().forEach((track) => track.stop());
        }

        // Request new stream
        const constraints: MediaStreamConstraints = {
          audio: audioEnabled
            ? selectedAudioDevice
              ? { deviceId: { exact: selectedAudioDevice } }
              : true
            : false,
          video: videoEnabled
            ? selectedVideoDevice
              ? { deviceId: { exact: selectedVideoDevice }, width: 1280, height: 720 }
              : { width: 1280, height: 720 }
            : false,
        };

        currentStream = await navigator.mediaDevices.getUserMedia(constraints);
        setStream(currentStream);
        setPermissionError('');

        // Attach video stream to video element
        if (videoRef.current && currentStream) {
          videoRef.current.srcObject = currentStream;
        }
      } catch (error: any) {
        console.error('Error accessing media devices:', error);
        if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
          setPermissionError('Camera and microphone access denied. Please allow access to continue.');
        } else if (error.name === 'NotFoundError') {
          setPermissionError('No camera or microphone found. Please connect a device.');
        } else {
          setPermissionError('Error accessing media devices. Please check your settings.');
        }
      }
    };

    getMediaStream();

    // Cleanup
    return () => {
      if (currentStream) {
        currentStream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [audioEnabled, videoEnabled, selectedAudioDevice, selectedVideoDevice]);

  const handleJoin = () => {
    // Stop preview stream
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }

    onJoin({
      audioEnabled,
      videoEnabled,
      displayName: displayName.trim() || userName,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-gray-900 flex items-center justify-center">
      <div className="max-w-4xl w-full mx-4">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-white mb-2">Ready to join?</h1>
          <p className="text-gray-300">{meetingTitle}</p>
        </div>

        {/* Main Content */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Video Preview */}
          <div className="lg:col-span-2">
            <div className="bg-gray-800 rounded-lg overflow-hidden aspect-video relative">
              {videoEnabled && !permissionError ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <div className="text-center">
                    <div className="w-24 h-24 bg-gray-700 rounded-full flex items-center justify-center mx-auto mb-4">
                      {videoEnabled ? (
                        <Video className="w-12 h-12 text-gray-500" />
                      ) : (
                        <VideoOff className="w-12 h-12 text-gray-500" />
                      )}
                    </div>
                    <p className="text-gray-400">
                      {permissionError || (videoEnabled ? 'Loading camera...' : 'Camera is off')}
                    </p>
                  </div>
                </div>
              )}

              {/* Controls Overlay */}
              <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 flex items-center gap-3">
                <button
                  onClick={() => setAudioEnabled(!audioEnabled)}
                  className={`p-4 rounded-full transition-colors ${
                    audioEnabled
                      ? 'bg-gray-700 hover:bg-gray-600'
                      : 'bg-red-600 hover:bg-red-700'
                  }`}
                  title={audioEnabled ? 'Mute microphone' : 'Unmute microphone'}
                >
                  {audioEnabled ? (
                    <Mic className="w-6 h-6 text-white" />
                  ) : (
                    <MicOff className="w-6 h-6 text-white" />
                  )}
                </button>

                <button
                  onClick={() => setVideoEnabled(!videoEnabled)}
                  className={`p-4 rounded-full transition-colors ${
                    videoEnabled
                      ? 'bg-gray-700 hover:bg-gray-600'
                      : 'bg-red-600 hover:bg-red-700'
                  }`}
                  title={videoEnabled ? 'Turn off camera' : 'Turn on camera'}
                >
                  {videoEnabled ? (
                    <Video className="w-6 h-6 text-white" />
                  ) : (
                    <VideoOff className="w-6 h-6 text-white" />
                  )}
                </button>

                <button
                  onClick={() => setShowSettings(!showSettings)}
                  className="p-4 rounded-full bg-gray-700 hover:bg-gray-600 transition-colors"
                  title="Settings"
                >
                  <Settings className="w-6 h-6 text-white" />
                </button>
              </div>
            </div>

            {/* Permission Error */}
            {permissionError && (
              <div className="mt-4 p-4 bg-red-900/30 border border-red-500 rounded-lg">
                <p className="text-red-300 text-sm">{permissionError}</p>
              </div>
            )}
          </div>

          {/* Settings Panel */}
          <div className="bg-gray-800 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-white mb-4">Settings</h3>

            {/* Display Name */}
            <div className="mb-6">
              <label htmlFor="displayName" className="block text-sm font-medium text-gray-300 mb-2">
                Display Name
              </label>
              <input
                type="text"
                id="displayName"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Your name"
                maxLength={100}
              />
            </div>

            {/* Device Settings (shown when settings button clicked) */}
            {showSettings && (
              <div className="space-y-4">
                {/* Microphone */}
                {devices.audio.length > 0 && (
                  <div>
                    <label htmlFor="audioDevice" className="block text-sm font-medium text-gray-300 mb-2">
                      <Mic className="w-4 h-4 inline mr-1" />
                      Microphone
                    </label>
                    <select
                      id="audioDevice"
                      value={selectedAudioDevice}
                      onChange={(e) => setSelectedAudioDevice(e.target.value)}
                      className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {devices.audio.map((device) => (
                        <option key={device.deviceId} value={device.deviceId}>
                          {device.label || `Microphone ${device.deviceId.slice(0, 8)}`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Camera */}
                {devices.video.length > 0 && (
                  <div>
                    <label htmlFor="videoDevice" className="block text-sm font-medium text-gray-300 mb-2">
                      <Video className="w-4 h-4 inline mr-1" />
                      Camera
                    </label>
                    <select
                      id="videoDevice"
                      value={selectedVideoDevice}
                      onChange={(e) => setSelectedVideoDevice(e.target.value)}
                      className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {devices.video.map((device) => (
                        <option key={device.deviceId} value={device.deviceId}>
                          {device.label || `Camera ${device.deviceId.slice(0, 8)}`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {/* Device Info */}
            {!showSettings && (
              <div className="space-y-3 text-sm text-gray-400">
                <div className="flex items-start gap-2">
                  <Mic className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="font-medium text-gray-300">Microphone</p>
                    <p className="text-xs">{devices.audio.length} device(s) found</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Video className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="font-medium text-gray-300">Camera</p>
                    <p className="text-xs">{devices.video.length} device(s) found</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowSettings(true)}
                  className="text-blue-400 hover:text-blue-300 text-sm font-medium"
                >
                  Change devices →
                </button>
              </div>
            )}

            {/* Action Buttons */}
            <div className="mt-8 space-y-3">
              <button
                onClick={handleJoin}
                disabled={!displayName.trim()}
                className="w-full px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Join Meeting
              </button>
              <button
                onClick={onCancel}
                className="w-full px-4 py-3 bg-gray-700 hover:bg-gray-600 text-white rounded-lg font-medium transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>

        {/* Help Text */}
        <div className="mt-6 text-center">
          <p className="text-sm text-gray-400">
            Check your camera and microphone before joining the meeting
          </p>
        </div>
      </div>
    </div>
  );
}
