'use client';

import { useState } from 'react';
import { useUpdateMemberRole } from '@/features/workspaces/hooks/use-workspaces';
import type { WorkspaceMember } from '@/features/workspaces/types';

interface ChangeRoleModalProps {
  workspaceId: string;
  member: WorkspaceMember;
  currentRole: string;
  onClose: () => void;
}

export function ChangeRoleModal({
  workspaceId,
  member,
  currentRole,
  onClose,
}: ChangeRoleModalProps) {
  const updateMemberRole = useUpdateMemberRole();
  const [selectedRole, setSelectedRole] = useState(member.role);

  const isOwner = currentRole === 'owner';

  const availableRoles = [
    { value: 'admin', label: 'Admin', description: 'Can manage members and settings' },
    { value: 'member', label: 'Member', description: 'Can access workspace resources' },
    { value: 'guest', label: 'Guest', description: 'Limited access to workspace' },
  ];

  // Filter roles based on current user's permission
  const filteredRoles = isOwner
    ? availableRoles
    : availableRoles.filter((role) => role.value !== 'admin');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (selectedRole === member.role) {
      onClose();
      return;
    }

    try {
      await updateMemberRole.mutateAsync({
        workspaceId,
        memberId: member.id,
        role: selectedRole,
      });
      onClose();
    } catch (error: any) {
      alert(error.response?.data?.message || 'Failed to update member role');
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-md w-full p-6">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold text-[#14213D]">Change Member Role</h3>
            <p className="text-sm text-[#64748B] mt-1">
              Update role for {member.user.firstName} {member.user.lastName}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 transition-colors"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {/* Current Role */}
          <div className="mb-4 p-3 bg-slate-50 rounded-lg border border-slate-200">
            <p className="text-xs text-[#64748B] mb-1">Current Role</p>
            <p className="text-sm font-medium text-[#14213D] capitalize">{member.role}</p>
          </div>

          {/* Role Selection */}
          <div className="space-y-3 mb-6">
            <label className="block text-sm font-medium text-[#14213D]">
              Select New Role
            </label>
            {filteredRoles.map((role) => (
              <label
                key={role.value}
                className={`
                  flex items-start p-4 border-2 rounded-lg cursor-pointer transition-all
                  ${
                    selectedRole === role.value
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-[#E2E8F0] hover:border-blue-200 hover:bg-slate-50'
                  }
                `}
              >
                <input
                  type="radio"
                  name="role"
                  value={role.value}
                  checked={selectedRole === role.value}
                  onChange={(e) => setSelectedRole(e.target.value)}
                  className="mt-1 w-4 h-4 text-blue-600 focus:ring-blue-500"
                />
                <div className="ml-3">
                  <p className="text-sm font-medium text-[#14213D]">{role.label}</p>
                  <p className="text-xs text-[#64748B] mt-0.5">{role.description}</p>
                </div>
              </label>
            ))}
          </div>

          {/* Permission Notice */}
          {!isOwner && (
            <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
              <div className="flex items-start">
                <svg className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p className="text-xs text-amber-800 ml-2">
                  As an admin, you cannot assign admin roles. Only the workspace owner can do that.
                </p>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end space-x-3">
            <button
              type="button"
              onClick={onClose}
              disabled={updateMemberRole.isPending}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={updateMemberRole.isPending || selectedRole === member.role}
              className="px-4 py-2 text-sm font-medium text-white bg-[#2563EB] rounded-lg hover:bg-blue-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {updateMemberRole.isPending ? 'Updating...' : 'Update Role'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
