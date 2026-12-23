'use client';

import { useState } from 'react';
import { useWorkspaceMembers, useRemoveMember } from '@/features/workspaces/hooks/use-workspaces';
import { InviteMemberModal } from './InviteMemberModal';
import { ChangeRoleModal } from './ChangeRoleModal';
import type { WorkspaceMember } from '@/features/workspaces/types';

interface WorkspaceMembersTabProps {
  workspaceId: string;
  workspaceName: string;
  myRole: string;
  currentUserId: string;
}

export function WorkspaceMembersTab({
  workspaceId,
  workspaceName,
  myRole,
  currentUserId,
}: WorkspaceMembersTabProps) {
  const { data: members, isLoading, error } = useWorkspaceMembers(workspaceId);
  const removeMember = useRemoveMember();

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [changeRoleMember, setChangeRoleMember] = useState<WorkspaceMember | null>(null);
  const [removeMemberData, setRemoveMemberData] = useState<WorkspaceMember | null>(null);

  const canManageMembers = myRole === 'owner' || myRole === 'admin';
  const isOwner = myRole === 'owner';

  // Filter members
  const filteredMembers = members?.filter((member) => {
    const matchesSearch =
      member.user.firstName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      member.user.lastName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      member.user.email.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesRole = roleFilter === 'all' || member.role === roleFilter;

    return matchesSearch && matchesRole;
  });

  const handleRemoveMember = async () => {
    if (!removeMemberData) return;

    try {
      await removeMember.mutateAsync({
        workspaceId,
        memberId: removeMemberData.id,
      });
      setRemoveMemberData(null);
    } catch (error: any) {
      alert(error.response?.data?.message || 'Failed to remove member');
    }
  };

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case 'owner':
        return 'bg-purple-100 text-purple-700 border-purple-200';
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

  const canChangeRole = (member: WorkspaceMember) => {
    if (member.role === 'owner') return false; // Cannot change owner role
    if (member.user.id === currentUserId) return false; // Cannot change own role
    if (myRole === 'owner') return true; // Owner can change anyone's role (except owner)
    if (myRole === 'admin' && member.role !== 'admin') return true; // Admin can change non-admin roles
    return false;
  };

  const canRemove = (member: WorkspaceMember) => {
    if (member.role === 'owner') return false; // Cannot remove owner
    if (member.user.id === currentUserId) return false; // Cannot remove self
    if (myRole === 'owner') return true; // Owner can remove anyone (except owner)
    if (myRole === 'admin' && member.role !== 'admin' && member.role !== 'owner') return true; // Admin can remove non-admin/owner
    return false;
  };

  const getJoinedDate = (joinedAt: string) => {
    const date = new Date(joinedAt);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - date.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays} days ago`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
    if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`;
    return date.toLocaleDateString();
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-10 bg-slate-200 rounded animate-pulse"></div>
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-16 bg-slate-200 rounded animate-pulse"></div>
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
        <h3 className="text-sm font-semibold text-red-800 mb-1">Failed to load members</h3>
        <p className="text-xs text-red-600">{(error as any).message || 'An error occurred'}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header with Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-[#14213D]">Members</h3>
          <p className="text-sm text-[#64748B] mt-1">
            {filteredMembers?.length || 0} {filteredMembers?.length === 1 ? 'member' : 'members'}
          </p>
        </div>
        {canManageMembers && (
          <button
            onClick={() => setIsInviteModalOpen(true)}
            className="px-4 py-2.5 text-sm font-medium text-white bg-[#2563EB] rounded-lg hover:bg-blue-600 transition-colors inline-flex items-center justify-center"
          >
            <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
            </svg>
            Invite Members
          </button>
        )}
      </div>

      {/* Search and Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <input
            type="text"
            placeholder="Search members by name or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full px-4 py-2.5 pl-10 text-sm border border-[#E2E8F0] rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
          <svg
            className="absolute left-3 top-3 w-5 h-5 text-slate-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="px-4 py-2.5 text-sm border border-[#E2E8F0] rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
        >
          <option value="all">All Roles</option>
          <option value="owner">Owner</option>
          <option value="admin">Admin</option>
          <option value="member">Member</option>
          <option value="guest">Guest</option>
        </select>
      </div>

      {/* Members Table */}
      {filteredMembers && filteredMembers.length > 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-[#E2E8F0]">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-[#64748B] uppercase tracking-wider">
                    Member
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-[#64748B] uppercase tracking-wider">
                    Role
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-[#64748B] uppercase tracking-wider">
                    Joined
                  </th>
                  {canManageMembers && (
                    <th className="px-6 py-3 text-right text-xs font-medium text-[#64748B] uppercase tracking-wider">
                      Actions
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredMembers.map((member) => (
                  <tr key={member.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap">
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
                            {member.user.id === currentUserId && (
                              <span className="ml-2 text-xs text-[#64748B]">(You)</span>
                            )}
                          </p>
                          <p className="text-xs text-[#64748B]">{member.user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2.5 py-1 text-xs font-medium rounded-full border capitalize ${getRoleBadgeColor(member.role)}`}>
                        {member.role}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-[#64748B]">
                      {getJoinedDate(member.joinedAt)}
                    </td>
                    {canManageMembers && (
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                        <div className="flex items-center justify-end space-x-2">
                          {canChangeRole(member) && (
                            <button
                              onClick={() => setChangeRoleMember(member)}
                              className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
                            >
                              Change Role
                            </button>
                          )}
                          {canRemove(member) && (
                            <button
                              onClick={() => setRemoveMemberData(member)}
                              className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-[#E2E8F0]">
            {filteredMembers.map((member) => (
              <div key={member.id} className="p-4">
                <div className="flex items-start justify-between mb-3">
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
                        {member.user.id === currentUserId && (
                          <span className="ml-1 text-xs text-[#64748B]">(You)</span>
                        )}
                      </p>
                      <p className="text-xs text-[#64748B]">{member.user.email}</p>
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 text-xs font-medium rounded-full border capitalize ${getRoleBadgeColor(member.role)}`}>
                    {member.role}
                  </span>
                </div>
                
                <div className="flex items-center justify-between">
                  <p className="text-xs text-[#64748B]">Joined {getJoinedDate(member.joinedAt)}</p>
                  {canManageMembers && (canChangeRole(member) || canRemove(member)) && (
                    <div className="flex items-center space-x-2">
                      {canChangeRole(member) && (
                        <button
                          onClick={() => setChangeRoleMember(member)}
                          className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
                        >
                          Change Role
                        </button>
                      )}
                      {canRemove(member) && (
                        <button
                          onClick={() => setRemoveMemberData(member)}
                          className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-12 text-center">
          <div className="max-w-md mx-auto">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-slate-100 flex items-center justify-center">
              <svg className="w-8 h-8 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-[#14213D] mb-2">No members found</h3>
            <p className="text-sm text-[#64748B]">
              {searchQuery || roleFilter !== 'all'
                ? 'Try adjusting your search or filter.'
                : 'This workspace has no members yet.'}
            </p>
          </div>
        </div>
      )}

      {/* Remove Member Confirmation Modal */}
      {removeMemberData && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-md w-full p-6">
            <div className="flex items-start mb-4">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div className="ml-4">
                <h3 className="text-lg font-semibold text-[#14213D]">Remove Member</h3>
                <p className="text-sm text-[#64748B] mt-1">
                  Are you sure you want to remove <strong>{removeMemberData.user.firstName} {removeMemberData.user.lastName}</strong> from this workspace? They will lose access immediately.
                </p>
              </div>
            </div>
            
            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => setRemoveMemberData(null)}
                disabled={removeMember.isPending}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleRemoveMember}
                disabled={removeMember.isPending}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {removeMember.isPending ? 'Removing...' : 'Remove Member'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Change Role Modal */}
      {changeRoleMember && (
        <ChangeRoleModal
          workspaceId={workspaceId}
          member={changeRoleMember}
          currentRole={myRole}
          onClose={() => setChangeRoleMember(null)}
        />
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
