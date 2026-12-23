'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useJoinPersonalRoom } from '@/features/meetings/hooks/use-meetings';
import { ScheduleMeetingDialog } from '../dialogs/ScheduleMeetingDialog';
import { JoinMeetingDialog } from '../dialogs/JoinMeetingDialog';

export function MeetingActionCards() {
  const router = useRouter();
  const { user } = useAuth();
  const [isScheduleDialogOpen, setIsScheduleDialogOpen] = useState(false);
  const [isJoinDialogOpen, setIsJoinDialogOpen] = useState(false);
  const [isStartingMeeting, setIsStartingMeeting] = useState(false);
  
  const joinPersonalRoomMutation = useJoinPersonalRoom();

  // Generate personal room ID
  const generateRoomId = () => {
    if (!user?.email) return 'personal-room';
    const emailUsername = user.email.split('@')[0];
    return `${emailUsername}-${user.id.slice(0, 6)}`;
  };

  const handleStartInstantMeeting = async () => {
    try {
      setIsStartingMeeting(true);
      const roomId = generateRoomId();
      
      // Join personal room (creates instant meeting if needed)
      const meeting = await joinPersonalRoomMutation.mutateAsync(roomId);
      
      // Navigate to the meeting
      router.push(`/meetings/${meeting.id}`);
    } catch (error) {
      console.error('Failed to start instant meeting:', error);
      setIsStartingMeeting(false);
    }
  };

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        {/* Instant Meeting Card */}
        <button
          onClick={handleStartInstantMeeting}
          disabled={isStartingMeeting}
          className="group relative overflow-hidden bg-gradient-to-br from-blue-600 to-blue-700 rounded-xl p-6 text-left hover:shadow-lg transition-all duration-300 hover:scale-[1.02] disabled:opacity-70 disabled:cursor-not-allowed"
        >
          <div className="absolute top-0 right-0 w-32 h-32 bg-white opacity-5 rounded-full -mr-16 -mt-16"></div>
          <div className="absolute bottom-0 left-0 w-24 h-24 bg-white opacity-5 rounded-full -ml-12 -mb-12"></div>
          
          <div className="relative">
            <div className="w-12 h-12 bg-white bg-opacity-20 backdrop-blur-sm rounded-xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
              {isStartingMeeting ? (
                <svg className="animate-spin w-6 h-6 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              ) : (
                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
              )}
            </div>
            <h3 className="text-xl font-bold text-white mb-2">
              {isStartingMeeting ? 'Starting...' : 'Instant Meeting'}
            </h3>
            <p className="text-blue-100 text-sm leading-relaxed">
              Start an instant meeting right now
            </p>
            <div className="mt-4 flex items-center text-white text-sm font-medium">
              <span>Start now</span>
              <svg className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </div>
          </div>
        </button>

        {/* Schedule Meeting Card */}
        <button
          onClick={() => setIsScheduleDialogOpen(true)}
          className="group relative overflow-hidden bg-gradient-to-br from-purple-600 to-purple-700 rounded-xl p-6 text-left hover:shadow-lg transition-all duration-300 hover:scale-[1.02]"
        >
          <div className="absolute top-0 right-0 w-32 h-32 bg-white opacity-5 rounded-full -mr-16 -mt-16"></div>
          <div className="absolute bottom-0 left-0 w-24 h-24 bg-white opacity-5 rounded-full -ml-12 -mb-12"></div>
          
          <div className="relative">
            <div className="w-12 h-12 bg-white bg-opacity-20 backdrop-blur-sm rounded-xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            <h3 className="text-xl font-bold text-white mb-2">Schedule Meeting</h3>
            <p className="text-purple-100 text-sm leading-relaxed">
              Plan ahead and invite participants
            </p>
            <div className="mt-4 flex items-center text-white text-sm font-medium">
              <span>Schedule</span>
              <svg className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </div>
          </div>
        </button>

        {/* Join Meeting Card */}
        <button
          onClick={() => setIsJoinDialogOpen(true)}
          className="group relative overflow-hidden bg-gradient-to-br from-green-600 to-green-700 rounded-xl p-6 text-left hover:shadow-lg transition-all duration-300 hover:scale-[1.02]"
        >
          <div className="absolute top-0 right-0 w-32 h-32 bg-white opacity-5 rounded-full -mr-16 -mt-16"></div>
          <div className="absolute bottom-0 left-0 w-24 h-24 bg-white opacity-5 rounded-full -ml-12 -mb-12"></div>
          
          <div className="relative">
            <div className="w-12 h-12 bg-white bg-opacity-20 backdrop-blur-sm rounded-xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </div>
            <h3 className="text-xl font-bold text-white mb-2">Join Meeting</h3>
            <p className="text-green-100 text-sm leading-relaxed">
              Enter a meeting code or link
            </p>
            <div className="mt-4 flex items-center text-white text-sm font-medium">
              <span>Join</span>
              <svg className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </div>
          </div>
        </button>
      </div>

      {/* Dialogs */}
      <ScheduleMeetingDialog
        isOpen={isScheduleDialogOpen}
        onClose={() => setIsScheduleDialogOpen(false)}
      />
      
      <JoinMeetingDialog
        isOpen={isJoinDialogOpen}
        onClose={() => setIsJoinDialogOpen(false)}
      />
    </>
  );
}
