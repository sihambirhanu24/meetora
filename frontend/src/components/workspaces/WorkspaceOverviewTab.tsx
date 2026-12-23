'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useWorkspaceMembers, useLeaveWorkspace } from '@/features/workspaces/hooks/use-workspaces';
import { InviteMemberModal } from './InviteMemberModal';
import type { Workspace } from '@/features/workspaces/types';

interface WorkspaceOverviewTabProps {
  workspace: Workspace;
  canManage: boolean;
  isOwner: boolean;
  userId: string;
}

export function WorkspaceOverviewTab({
  workspace,
  canManage,
  isOwner,
  userId,
}: WorkspaceOverviewTabProps) {
  const router = useRouter();
  const { data: members, isLoading: membersLoading } = useWorkspaceMembers(workspace.id);
  const leaveWorkspace = useLeaveWorkspace();
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);

  const handleLeave = async () => {
    try {
      await leaveWorkspace.mutateAsync(workspace.id);
      router.push('/workspaces');
    } catch (error: any) {
      alert(error.response?.data?.message || 'Failed to leave workspace');
    }
  };

  const recentMembers = members?.slice(0, 5) || [];

  return (
    <div className="space-y-6">
      {/* Quick Actions */}
      <div>
        <h3 className="text-lg font-semibold text-[#14213D] mb-4">Quick Actions</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {canManage && (
            <button
              onClick={() => setIsInviteModalOpen(true)}
              className="p-4 bg-gradient-to-br from-blue-50 to-blue-100 border border-blue-200 rounded-lg hover:shadow-md transition-all text-left group"
            >
              <div className="w-10 h-10 rounded-lg bg-blue-500 flex items-center justify-center mb-3">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
                </svg>
              </div>
              <h4 className="text-sm font-semibold text-[#14213D] mb-1 group-hover:text-blue-600 transition-colors">
                Invite Members
              </h4>
              <p className="text-xs text-[#64748B]">Add team members to this workspace</p>
            </button>
          )}

          <button
            onClick={() => router.push(`/meetings?workspace=${workspace.id}`)}
            className="p-4 bg-gradient-to-br from-purple-50 to-purple-100 border border-purple-200 rounded-lg hover:shadow-md transition-all text-left group"
          >
            <div className="w-10 h-10 rounded-lg bg-purple-500 flex items-center justify-center mb-3">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
            </div>
            <h4 className="text-sm font-semibold text-[#14213D] mb-1 group-hover:text-purple-600 transition-colors">
              Schedule Meeting
            </h4>
            <p className="text-xs text-[#64748B]">Create a new meeting for this workspace</p>
          </button>

          {!isOwner && (
            <button
              onClick={() => setShowLeaveConfirm(true)}
              className="p-4 bg-gradient-to-br from-red-50 to-red-100 border border-red-200 rounded-lg hover:shadow-md transition-all text-left group"
            >
              <div className="w-10 h-10 rounded-lg bg-red-500 flex items-center justify-center mb-3">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
              </div>
              <h4 className="text-sm font-semibold text-[#14213D] mb-1 group-hover:text-red-600 transition-colors">
                Leave Workspace
              </h4>
              <p className="text-xs text-[#64748B]">Remove yourself from this workspace</p>
            </button>
          )}
        </div>
      </div>

      {/* Workspace Stats */}
      <div>
        <h3 className="text-lg font-semibold text-[#14213D] mb-4">Workspace Stats</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-[#64748B]">Total Members</p>
                <p className="text-2xl font-bold text-[#14213D] mt-1">{workspace.memberCount || 0}</p>
              </div>
              <div className="w-12 h-12 rounded-lg bg-blue-100 flex items-center justify-center">
                <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-[#64748B]">Pending Invitations</p>
                <p className="text-2xl font-bold text-[#14213D] mt-1">{workspace.invitationCount || 0}</p>
              </div>
              <div className="w-12 h-12 rounded-lg bg-purple-100 flex items-center justify-center">
                <svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-[#64748B]">Workspace Type</p>
                <p className="text-2xl font-bold text-[#14213D] mt-1 capitalize">
                  {workspace.isPublic ? 'Public' : 'Private'}
                </p>
              </div>
              <div className="w-12 h-12 rounded-lg bg-green-100 flex items-center justify-center">
                <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  {workspace.isPublic ? (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  ) : (
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  )}
                </svg>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Members */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-[#14213D]">Recent Members</h3>
          <button
            onClick={() => {}} // Will be handled by parent tab switch
            className="text-sm text-[#2563EB] hover:text-blue-600 font-medium"
          >
            View All →
          </button>
        </div>
        
        {membersLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white border border-[#E2E8F0] rounded-lg p-4 animate-pulse">
                <div className="flex items-center">
                  <div className="w-10 h-10 rounded-full bg-slate-200"></div>
                  <div className="ml-3 flex-1">
                    <div className="h-4 bg-slate-200 rounded w-1/3 mb-2"></div>
                    <div className="h-3 bg-slate-200 rounded w-1/2"></div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : recentMembers.length > 0 ? (
          <div className="space-y-2">
            {recentMembers.map((member) => (
              <div key={member.id} className="bg-white border border-[#E2E8F0] rounded-lg p-4 hover:shadow-sm transition-shadow">
                <div className="flex items-center justify-between">
                  <div className="flex items-center">
                    {member.user.profileImage ? (
                      <img
                        src={member.user.profileImage}
                        alt={`${member.user.firstName} ${member.user.lastName}`}
                        className="w-10 h-10 rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
                        <span className="text-sm font-semibold text-blue-600">
                          {member.user.firstName.charAt(0)}
                          {member.user.lastName.charAt(0)}
                        </span>
                      </div>
                    )}
                    <div className="ml-3">
                      <p className="text-sm font-medium text-[#14213D]">
                        {member.user.firstName} {member.user.lastName}
                      </p>
                      <p className="text-xs text-[#64748B]">{member.user.email}</p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-100 rounded-full capitalize">
                    {member.role}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-8 text-center">
            <p className="text-sm text-[#64748B]">No members found</p>
          </div>
        )}
      </div>

      {/* Leave Workspace Confirmation Modal */}
      {showLeaveConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-md w-full p-6">
            <div className="flex items-start mb-4">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div className="ml-4">
                <h3 className="text-lg font-semibold text-[#14213D]">Leave Workspace</h3>
                <p className="text-sm text-[#64748B] mt-1">
                  Are you sure you want to leave &quot;{workspace.name}&quot;? You will lose access to all workspace resources.
                </p>
              </div>
            </div>
            
            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => setShowLeaveConfirm(false)}
                disabled={leaveWorkspace.isPending}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleLeave}
                disabled={leaveWorkspace.isPending}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {leaveWorkspace.isPending ? 'Leaving...' : 'Leave Workspace'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invite Member Modal */}
      <InviteMemberModal
        isOpen={isInviteModalOpen}
        onClose={() => setIsInviteModalOpen(false)}
        workspaceId={workspace.id}
        workspaceName={workspace.name}
      />
    </div>
  );
}
