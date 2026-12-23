'use client';

import { useWorkspaceActivity } from '@/features/workspaces/hooks/use-workspaces';
import type { WorkspaceActivity } from '@/features/workspaces/types';

export function WorkspaceActivityTab({ workspaceId }: { workspaceId: string }) {
  const { data: activities, isLoading, error } = useWorkspaceActivity(workspaceId);

  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'member_joined':
        return (
          <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center">
            <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
            </svg>
          </div>
        );
      case 'invitation_sent':
        return (
          <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
            <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
        );
      case 'invitation_accepted':
        return (
          <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center">
            <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
        );
      case 'invitation_declined':
        return (
          <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
            <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
        );
      default:
        return (
          <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center">
            <svg className="w-5 h-5 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
        );
    }
  };

  const getActivityMessage = (activity: WorkspaceActivity) => {
    switch (activity.type) {
      case 'member_joined':
        return (
          <p className="text-sm text-[#14213D]">
            <strong className="font-semibold">
              {activity.user?.firstName} {activity.user?.lastName}
            </strong>{' '}
            joined the workspace as{' '}
            <span className="capitalize font-medium text-blue-600">{activity.metadata.role}</span>
          </p>
        );
      case 'invitation_sent':
        return (
          <p className="text-sm text-[#14213D]">
            <strong className="font-semibold">
              {activity.user?.firstName} {activity.user?.lastName}
            </strong>{' '}
            sent an invitation to{' '}
            <span className="font-medium">{activity.metadata.email}</span>
            {' '}as{' '}
            <span className="capitalize font-medium text-blue-600">{activity.metadata.role}</span>
          </p>
        );
      case 'invitation_accepted':
        return (
          <p className="text-sm text-[#14213D]">
            <strong className="font-semibold">
              {activity.user?.firstName} {activity.user?.lastName}
            </strong>{' '}
            accepted the invitation from{' '}
            <strong className="font-semibold">
              {activity.metadata.inviter?.firstName} {activity.metadata.inviter?.lastName}
            </strong>
          </p>
        );
      case 'invitation_declined':
        return (
          <p className="text-sm text-[#14213D]">
            <strong className="font-semibold">
              {activity.user?.firstName} {activity.user?.lastName}
            </strong>{' '}
            declined the invitation from{' '}
            <strong className="font-semibold">
              {activity.metadata.inviter?.firstName} {activity.metadata.inviter?.lastName}
            </strong>
          </p>
        );
      default:
        return (
          <p className="text-sm text-[#64748B]">Unknown activity</p>
        );
    }
  };

  const getRelativeTime = (timestamp: string) => {
    const now = new Date();
    const activityTime = new Date(timestamp);
    const diffTime = Math.abs(now.getTime() - activityTime.getTime());
    const diffMinutes = Math.floor(diffTime / (1000 * 60));
    const diffHours = Math.floor(diffTime / (1000 * 60 * 60));
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

    if (diffMinutes < 1) return 'Just now';
    if (diffMinutes < 60) return `${diffMinutes} ${diffMinutes === 1 ? 'minute' : 'minutes'} ago`;
    if (diffHours < 24) return `${diffHours} ${diffHours === 1 ? 'hour' : 'hours'} ago`;
    if (diffDays < 7) return `${diffDays} ${diffDays === 1 ? 'day' : 'days'} ago`;
    return activityTime.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-start space-x-4 animate-pulse">
            <div className="w-10 h-10 rounded-full bg-slate-200"></div>
            <div className="flex-1">
              <div className="h-4 bg-slate-200 rounded w-3/4 mb-2"></div>
              <div className="h-3 bg-slate-200 rounded w-1/4"></div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
        <svg className="w-12 h-12 text-red-400 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <h3 className="text-sm font-semibold text-red-800 mb-1">Failed to load activity</h3>
        <p className="text-xs text-red-600">{(error as any).message || 'An error occurred'}</p>
      </div>
    );
  }

  if (!activities || activities.length === 0) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-12 text-center">
        <div className="max-w-md mx-auto">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-slate-100 flex items-center justify-center">
            <svg className="w-8 h-8 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-[#14213D] mb-2">No Activity Yet</h3>
          <p className="text-sm text-[#64748B]">
            Workspace activity will appear here as members join, invitations are sent, and other events occur.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-lg font-semibold text-[#14213D]">Activity Feed</h3>
          <p className="text-sm text-[#64748B] mt-1">
            Recent workspace events and member activity
          </p>
        </div>
      </div>

      {/* Activity Timeline */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg divide-y divide-[#E2E8F0]">
        {activities.map((activity) => (
          <div key={activity.id} className="p-4 hover:bg-slate-50 transition-colors">
            <div className="flex items-start space-x-4">
              {getActivityIcon(activity.type)}
              <div className="flex-1 min-w-0">
                {getActivityMessage(activity)}
                <p className="text-xs text-[#64748B] mt-1">
                  {getRelativeTime(activity.timestamp)}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Stats Footer */}
      <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
        <div className="flex items-center justify-center text-xs text-[#64748B]">
          <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          Showing last {activities.length} {activities.length === 1 ? 'activity' : 'activities'}
        </div>
      </div>
    </div>
  );
}
