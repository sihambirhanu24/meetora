'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

interface JoinMeetingDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export function JoinMeetingDialog({ isOpen, onClose }: JoinMeetingDialogProps) {
  const router = useRouter();
  const [meetingInput, setMeetingInput] = useState('');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleJoin = () => {
    setError('');
    
    if (!meetingInput.trim()) {
      setError('Please enter a meeting ID or link');
      return;
    }

    // Extract meeting ID from various formats
    let meetingId = meetingInput.trim();
    
    // If it's a full URL, extract the ID
    if (meetingId.includes('/')) {
      const parts = meetingId.split('/');
      meetingId = parts[parts.length - 1];
    }
    
    // Remove any query parameters
    if (meetingId.includes('?')) {
      meetingId = meetingId.split('?')[0];
    }

    if (meetingId) {
      router.push(`/meetings/${meetingId}`);
      onClose();
      setMeetingInput('');
    } else {
      setError('Invalid meeting ID or link');
    }
  };

  const handleClose = () => {
    setMeetingInput('');
    setError('');
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-md w-full animate-in zoom-in duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              </div>
              <div>
                <h2 className="text-lg font-semibold text-[#14213D]">Join Meeting</h2>
                <p className="text-xs text-slate-500">Enter a meeting ID or link</p>
              </div>
            </div>
            <button
              onClick={handleClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="px-6 py-5">
          <div className="mb-4">
            <label htmlFor="meeting-input" className="block text-sm font-medium text-slate-700 mb-2">
              Meeting ID or Link
            </label>
            <input
              id="meeting-input"
              type="text"
              value={meetingInput}
              onChange={(e) => setMeetingInput(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleJoin()}
              placeholder="e.g., abc-def-ghi or https://meet.meetora.com/abc-def-ghi"
              className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent text-sm"
              autoFocus
            />
            {error && (
              <p className="mt-2 text-sm text-red-600 flex items-center gap-1">
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
                {error}
              </p>
            )}
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0">
                <svg className="w-5 h-5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div className="flex-1">
                <h4 className="text-sm font-semibold text-slate-700 mb-1">How to join</h4>
                <ul className="text-xs text-slate-600 space-y-1">
                  <li>• Enter the full meeting link</li>
                  <li>• Or just the meeting ID</li>
                  <li>• Meeting IDs are usually in format: abc-def-ghi</li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 rounded-b-xl flex items-center justify-end gap-3">
          <button
            onClick={handleClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleJoin}
            className="px-6 py-2 text-sm font-medium text-white bg-green-600 hover:bg-green-700 rounded-lg transition-colors shadow-sm"
          >
            Join Meeting
          </button>
        </div>
      </div>
    </div>
  );
}
