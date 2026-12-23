'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePreviousMeetings } from '@/features/meetings/hooks/use-meetings';
import { format, formatDistanceToNow } from 'date-fns';

type ViewMode = 'recent' | 'history';

export function RecentMeetingsPanel() {
  const [viewMode, setViewMode] = useState<ViewMode>('recent');
  const { data: meetings, isLoading, error, refetch } = usePreviousMeetings();

  // Split meetings into recent (last 7 days) and history (older)
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  
  const recentMeetings = meetings?.filter(
    meeting => new Date(meeting.endTime) > sevenDaysAgo
  ) || [];
  
  const historyMeetings = meetings?.filter(
    meeting => new Date(meeting.endTime) <= sevenDaysAgo
  ) || [];

  const displayedMeetings = viewMode === 'recent' ? recentMeetings : historyMeetings;

  const getDuration = (startTime: string, endTime: string) => {
    const start = new Date(startTime);
    const end = new Date(endTime);
    const durationMs = end.getTime() - start.getTime();
    const minutes = Math.floor(durationMs / 60000);
    
    if (minutes < 60) {
      return `${minutes}m`;
    } else {
      const hours = Math.floor(minutes / 60);
      const remainingMinutes = minutes % 60;
      return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
    }
  };

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-200">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-semibold text-[#14213D]">Meeting History</h2>
          <Link
            href="/meetings?tab=history"
            className="text-xs font-medium text-[#2563EB] hover:text-blue-600 transition-colors"
          >
            View all
          </Link>
        </div>

        {/* View Mode Tabs */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setViewMode('recent')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              viewMode === 'recent'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Recent ({recentMeetings.length})
          </button>
          <button
            onClick={() => setViewMode('history')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              viewMode === 'history'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Older ({historyMeetings.length})
          </button>
        </div>
      </div>

      {/* Meeting List */}
      <div className="px-5 py-4">
        {isLoading ? (
          <div className="py-8 flex items-center justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#2563EB]"></div>
          </div>
        ) : error ? (
          <div className="py-8 text-center">
            <div className="w-12 h-12 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-3">
              <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <p className="text-sm text-red-600 mb-3">Failed to load meeting history</p>
            <button
              onClick={() => refetch()}
              className="text-sm font-medium text-[#2563EB] hover:text-blue-600 transition-colors"
            >
              Try again
            </button>
          </div>
        ) : displayedMeetings.length === 0 ? (
          /* Empty State */
          <div className="py-8 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mb-4">
              <svg className="w-8 h-8 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h3 className="text-sm font-semibold text-[#14213D] mb-1">
              {viewMode === 'recent' ? 'No recent meetings' : 'No meeting history'}
            </h3>
            <p className="text-xs text-[#64748B] max-w-xs">
              {viewMode === 'recent' 
                ? 'Your completed meetings from the last 7 days will appear here.'
                : 'Older completed meetings will appear here.'
              }
            </p>
          </div>
        ) : (
          /* Meeting Cards */
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {displayedMeetings.map((meeting) => (
              <div
                key={meeting.id}
                className="p-4 border border-slate-200 rounded-lg hover:border-[#2563EB] hover:shadow-sm transition-all group"
              >
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h4 className="text-sm font-semibold text-[#14213D] truncate">
                        {meeting.title}
                      </h4>
                      <span className="px-2 py-0.5 text-xs font-medium bg-green-50 text-green-700 rounded flex-shrink-0">
                        Completed
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-[#64748B]">
                      <span className="flex items-center gap-1">
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        {format(new Date(meeting.startTime), 'MMM d, yyyy')}
                      </span>
                      <span className="flex items-center gap-1">
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        {getDuration(meeting.startTime, meeting.endTime)}
                      </span>
                      {meeting.participants && meeting.participants.length > 0 && (
                        <span className="flex items-center gap-1">
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                          </svg>
                          {meeting.participants.length} participant{meeting.participants.length !== 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0 ml-3">
                    <Link
                      href={`/meetings/details/${meeting.id}`}
                      className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-md transition-colors group-hover:text-blue-600 group-hover:bg-blue-50"
                      title="View details"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </Link>
                  </div>
                </div>
                
                {meeting.description && (
                  <p className="text-xs text-slate-600 line-clamp-2 mt-2">{meeting.description}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Stats Footer */}
      {!isLoading && !error && meetings && meetings.length > 0 && (
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 rounded-b-lg">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-1.5">
                <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                <span className="text-slate-600">Total meetings:</span>
                <span className="font-semibold text-slate-900">{meetings.length}</span>
              </div>
            </div>
            <span className="text-slate-500">
              Last updated {formatDistanceToNow(new Date(), { addSuffix: true })}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
