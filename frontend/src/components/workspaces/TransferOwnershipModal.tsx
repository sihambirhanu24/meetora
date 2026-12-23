'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTransferOwnership } from '@/features/workspaces/hooks/use-workspaces';
import type { WorkspaceMember } from '@/features/workspaces/types';

interface TransferOwnershipModalProps {
  workspaceId: string;
  workspaceName: string;
  members: WorkspaceMember[];
  onClose: () => void;
}

export function TransferOwnershipModal({
  workspaceId,
  workspaceName,
  members,
  onClose,
}: TransferOwnershipModalProps) {
  const router = useRouter();
  const transferOwnership = useTransferOwnership();
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [confirmText, setConfirmText] = useState('');

  const selectedMember = members.find((m) => m.user.id === selectedMemberId);
  const confirmPhrase = 'transfer ownership';

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedMemberId) {
      alert('Please select a member to transfer ownership to.');
      return;
    }

    if (confirmText.toLowerCase() !== confirmPhrase) {
      alert(`Please type "${confirmPhrase}" to confirm.`);
      return;
    }

    try {
      await transferOwnership.mutateAsync({
        workspaceId,
        data: { newOwnerId: selectedMemberId },
      });
      alert('Ownership transferred successfully!');
      onClose();
      router.refresh();
    } catch (error: any) {
      alert(error.response?.data?.message || 'Failed to transfer ownership');
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between mb-6">
          <div>
            <h3 className="text-xl font-semibold text-[#14213D]">Transfer Workspace Ownership</h3>
            <p className="text-sm text-[#64748B] mt-1">
              Transfer ownership of &quot;{workspaceName}&quot; to another member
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

        <form onSubmit={handleTransfer}>
          {/* Warning Notice */}
          <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-lg">
            <div className="flex items-start">
              <svg className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <div className="ml-3">
                <p className="text-sm font-semibold text-amber-900 mb-1">Important</p>
                <ul className="text-sm text-amber-800 space-y-1 list-disc list-inside">
                  <li>You will become an admin after the transfer</li>
                  <li>The new owner will have full control of the workspace</li>
                  <li>This action cannot be undone without the new owner&apos;s approval</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Member Selection */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-[#14213D] mb-3">
              Select New Owner
            </label>
            <div className="space-y-2 max-h-64 overflow-y-auto border border-[#E2E8F0] rounded-lg p-2">
              {members.map((member) => (
                <label
                  key={member.id}
                  className={`
                    flex items-center p-3 border-2 rounded-lg cursor-pointer transition-all
                    ${
                      selectedMemberId === member.user.id
                        ? 'border-purple-500 bg-purple-50'
                        : 'border-[#E2E8F0] hover:border-purple-200 hover:bg-slate-50'
                    }
                  `}
                >
                  <input
                    type="radio"
                    name="newOwner"
                    value={member.user.id}
                    checked={selectedMemberId === member.user.id}
                    onChange={(e) => setSelectedMemberId(e.target.value)}
                    className="w-4 h-4 text-purple-600 focus:ring-purple-500"
                  />
                  <div className="ml-3 flex items-center flex-1">
                    {member.user.profileImage ? (
                      <img
                        src={member.user.profileImage}
                        alt={`${member.user.firstName} ${member.user.lastName}`}
                        className="w-10 h-10 rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center">
                        <span className="text-sm font-semibold text-purple-600">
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
                    <span className="ml-auto px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-100 rounded-full border border-blue-200 capitalize">
                      {member.role}
                    </span>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Confirmation */}
          {selectedMember && (
            <div className="mb-6 p-4 bg-purple-50 border border-purple-200 rounded-lg">
              <p className="text-sm text-purple-900 mb-3">
                <strong>{selectedMember.user.firstName} {selectedMember.user.lastName}</strong> will become the new owner of this workspace.
              </p>
              <label className="block text-sm font-medium text-purple-900 mb-2">
                Type <span className="font-mono font-semibold">{confirmPhrase}</span> to confirm:
              </label>
              <input
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                className="w-full px-4 py-2.5 text-sm border-2 border-purple-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                placeholder={confirmPhrase}
              />
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end space-x-3 pt-4 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              disabled={transferOwnership.isPending}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                transferOwnership.isPending ||
                !selectedMemberId ||
                confirmText.toLowerCase() !== confirmPhrase
              }
              className="px-4 py-2 text-sm font-medium text-white bg-purple-600 rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {transferOwnership.isPending ? 'Transferring...' : 'Transfer Ownership'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
