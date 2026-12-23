'use client';

import { useState } from 'react';
import {
  useWorkspaceInvitations,
  useCancelInvitation,
  useResendInvitation,
} from '@/features/workspaces/hooks/use-workspaces';
import { InviteMemberModal } from './InviteMemberModal';
import type { WorkspaceInvitation } from '@/features/workspaces/types';

interface WorkspaceInvitationsTabProps {
  workspaceId: string;
  workspaceName: string;
}

export function WorkspaceInvitationsTab({
  workspaceId,
  workspaceName,
}: WorkspaceInvitationsTabProps) {
  const { data: invitations, isLoading, error } = useWorkspaceInvitations(workspaceId);
  const cancelInvitation = useCancelInvitation();
  const resendInvitation = useResendInvitation();

  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [cancelInvitationData, setCancelInvitationData] = useState<WorkspaceInvitation | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);

  const handleCancelInvitation = async () => {
    if (!cancelInvitationData) return;

    try {
      await cancelInvitation.mutateAsync({
        workspaceId,
        invitationId: cancelInvitationData.id,
      });
      setCancelInvitationData(null);
    } catch (error: any) {
      alert(error.response?.data?.message || 'Failed to cancel invitation');
    }
  };

  const handleResendInvitation = async (invitation: WorkspaceInvitation) => {
    setResendingId(invitation.id);
    try {
      await resendInvitation.mutateAsync({
        workspaceId,
        invitationId: invitation.id,
      });
      alert('Invitation resent successfully!');
    } catch (error: any) {
      alert(error.response?.data?.message || 'Failed to resend invitation');
    } finally {
      setResendingId(null);
    }
  };

  const getTimeRemaining = (expiresAt: string) => {
    const now = new Date();
    const expiry = new Date(expiresAt);
    const diffTime = expiry.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return 'Expired';
    if (diffDays === 0) return 'Expires today';
    if (diffDays === 1) return 'Expires tomorrow';
    if (diffDays < 7) return `Expires in ${diffDays} days`;
    return `Expires ${expiry.toLocaleDateString()}`;
  };

  const isExpired = (expiresAt: string) => {
    return new Date(expiresAt) < new Date();
  };

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case 'admin':
        return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'member':
        return 'bg-green-100 text-green-700 border-green-200';
      case 'guest':
        return 'bg-gray-100 text-gray-700 border-gray-200';
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-10 bg-slate-200 rounded animate-pulse"></div>
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-24 bg-slate-200 rounded animate-pulse"></div>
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
        <h3 className="text-sm font-semibold text-red-800 mb-1">Failed to load invitations</h3>
        <p className="text-xs text-red-600">{(error as any).message || 'An error occurred'}</p>
      </div>
    );
  }

  const pendingInvitations = invitations?.filter((inv) => inv.status === 'pending' && !isExpired(inv.expiresAt)) || [];
  const expiredInvitations = invitations?.filter((inv) => inv.status === 'pending' && isExpired(inv.expiresAt)) || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-[#14213D]">Pending Invitations</h3>
          <p className="text-sm text-[#64748B] mt-1">
            {pendingInvitations.length} pending {pendingInvitations.length === 1 ? 'invitation' : 'invitations'}
          </p>
        </div>
        <button
          onClick={() => setIsInviteModalOpen(true)}
          className="px-4 py-2.5 text-sm font-medium text-white bg-[#2563EB] rounded-lg hover:bg-blue-600 transition-colors inline-flex items-center justify-center"
        >
          <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
          </svg>
          Send New Invitation
        </button>
      </div>

      {/* Pending Invitations */}
      {pendingInvitations.length > 0 ? (
        <div className="space-y-3">
          {pendingInvitations.map((invitation) => (
            <div
              key={invitation.id}
              className="bg-white border border-[#E2E8F0] rounded-lg p-4 hover:shadow-sm transition-shadow"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <div className="flex items-center space-x-2 mb-1">
                        <p className="text-sm font-medium text-[#14213D]">{invitation.email}</p>
                        <span className={`px-2.5 py-0.5 text-xs font-medium rounded-full border capitalize ${getRoleBadgeColor(invitation.role)}`}>
                          {invitation.role}
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B]">
                        Invited by {invitation.inviter.firstName} {invitation.inviter.lastName}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748B]">
                    <div className="flex items-center">
                      <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                      Sent {new Date(invitation.createdAt).toLocaleDateString()}
                    </div>
                    <div className="flex items-center">
                      <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      {getTimeRemaining(invitation.expiresAt)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center space-x-2 ml-4">
                  <button
                    onClick={() => handleResendInvitation(invitation)}
                    disabled={resendingId === invitation.id}
                    className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors disabled:opacity-50"
                  >
                    {resendingId === invitation.id ? (
                      <span className="flex items-center">
                        <svg className="animate-spin -ml-1 mr-2 h-3 w-3 text-blue-700" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        Sending...
                      </span>
                    ) : (
                      'Resend'
                    )}
                  </button>
                  <button
                    onClick={() => setCancelInvitationData(invitation)}
                    className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>

              {invitation.invitee && (
                <div className="mt-3 p-2 bg-blue-50 border border-blue-200 rounded-lg">
                  <p className="text-xs text-blue-800">
                    <span className="font-medium">Registered user:</span> {invitation.invitee.firstName} {invitation.invitee.lastName}
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-12 text-center">
          <div className="max-w-md mx-auto">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-blue-100 flex items-center justify-center">
              <svg className="w-8 h-8 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-[#14213D] mb-2">No Pending Invitations</h3>
            <p className="text-sm text-[#64748B] mb-6">
              All invitations have been accepted or expired. Invite new members to collaborate.
            </p>
            <button
              onClick={() => setIsInviteModalOpen(true)}
              className="px-6 py-3 text-sm font-medium text-white bg-[#2563EB] rounded-lg hover:bg-blue-600 transition-colors inline-flex items-center"
            >
              <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
              </svg>
              Invite Members
            </button>
          </div>
        </div>
      )}

      {/* Expired Invitations */}
      {expiredInvitations.length > 0 && (
        <div className="mt-8">
          <h3 className="text-lg font-semibold text-[#14213D] mb-4">
            Expired Invitations ({expiredInvitations.length})
          </h3>
          <div className="space-y-3">
            {expiredInvitations.map((invitation) => (
              <div
                key={invitation.id}
                className="bg-slate-50 border border-slate-200 rounded-lg p-4 opacity-75"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center space-x-2 mb-1">
                      <p className="text-sm font-medium text-[#64748B]">{invitation.email}</p>
                      <span className="px-2.5 py-0.5 text-xs font-medium text-slate-600 bg-slate-200 rounded-full border border-slate-300 capitalize">
                        {invitation.role}
                      </span>
                      <span className="px-2.5 py-0.5 text-xs font-medium text-red-700 bg-red-100 rounded-full border border-red-200">
                        Expired
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B]">
                      Invited by {invitation.inviter.firstName} {invitation.inviter.lastName} •{' '}
                      Expired on {new Date(invitation.expiresAt).toLocaleDateString()}
                    </p>
                  </div>
                  
                  <button
                    onClick={() => setCancelInvitationData(invitation)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-200 rounded-lg hover:bg-slate-300 transition-colors"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cancel Invitation Confirmation Modal */}
      {cancelInvitationData && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-md w-full p-6">
            <div className="flex items-start mb-4">
              <div className="w-12 h-12 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
                <svg className="w-6 h-6 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div className="ml-4">
                <h3 className="text-lg font-semibold text-[#14213D]">Cancel Invitation</h3>
                <p className="text-sm text-[#64748B] mt-1">
                  Are you sure you want to cancel the invitation for <strong>{cancelInvitationData.email}</strong>? They will not be able to join using this invitation link.
                </p>
              </div>
            </div>
            
            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => setCancelInvitationData(null)}
                disabled={cancelInvitation.isPending}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Keep Invitation
              </button>
              <button
                onClick={handleCancelInvitation}
                disabled={cancelInvitation.isPending}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {cancelInvitation.isPending ? 'Cancelling...' : 'Cancel Invitation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invite Member Modal */}
      <InviteMemberModal
        isOpen={isInviteModalOpen}
        onClose={() => setIsInviteModalOpen(false)}
        workspaceId={workspaceId}
        workspaceName={workspaceName}
      />
    </div>
  );
}
