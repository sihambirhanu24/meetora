'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  useUpdateWorkspace,
  useDeleteWorkspace,
  useWorkspaceMembers,
  useTransferOwnership,
} from '@/features/workspaces/hooks/use-workspaces';
import { TransferOwnershipModal } from './TransferOwnershipModal';
import type { Workspace } from '@/features/workspaces/types';

interface WorkspaceSettingsTabProps {
  workspace: Workspace;
  isOwner: boolean;
}

export function WorkspaceSettingsTab({ workspace, isOwner }: WorkspaceSettingsTabProps) {
  const router = useRouter();
  const updateWorkspace = useUpdateWorkspace();
  const deleteWorkspace = useDeleteWorkspace();
  const { data: members } = useWorkspaceMembers(workspace.id);

  // Form state
  const [name, setName] = useState(workspace.name);
  const [description, setDescription] = useState(workspace.description || '');
  const [isPublic, setIsPublic] = useState(workspace.isPublic);
  
  // Modal states
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const hasChanges =
    name !== workspace.name ||
    description !== (workspace.description || '') ||
    isPublic !== workspace.isPublic;

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!hasChanges) return;

    try {
      await updateWorkspace.mutateAsync({
        id: workspace.id,
        data: {
          name,
          description: description || undefined,
          isPublic,
        },
      });
      alert('Workspace settings updated successfully!');
    } catch (error: any) {
      alert(error.response?.data?.message || 'Failed to update workspace settings');
    }
  };

  const handleDeleteWorkspace = async () => {
    if (deleteConfirmText !== workspace.name) {
      alert('Please type the workspace name correctly to confirm deletion.');
      return;
    }

    try {
      await deleteWorkspace.mutateAsync(workspace.id);
      router.push('/workspaces');
    } catch (error: any) {
      alert(error.response?.data?.message || 'Failed to delete workspace');
    }
  };

  const eligibleMembers = members?.filter(
    (member) => member.role !== 'owner' && member.role !== 'guest'
  ) || [];

  return (
    <div className="space-y-6">
      {/* General Settings */}
      <div>
        <h3 className="text-lg font-semibold text-[#14213D] mb-4">General Settings</h3>
        <form onSubmit={handleSaveSettings} className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-6">
          {/* Workspace Name */}
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-[#14213D] mb-2">
              Workspace Name
            </label>
            <input
              type="text"
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={100}
              className="w-full px-4 py-2.5 text-sm border border-[#E2E8F0] rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="Enter workspace name"
            />
            <p className="text-xs text-[#64748B] mt-1.5">
              A clear name helps members identify this workspace.
            </p>
          </div>

          {/* Workspace Description */}
          <div>
            <label htmlFor="description" className="block text-sm font-medium text-[#14213D] mb-2">
              Description
            </label>
            <textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={500}
              className="w-full px-4 py-2.5 text-sm border border-[#E2E8F0] rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
              placeholder="Describe what this workspace is for..."
            />
            <div className="flex items-center justify-between mt-1.5">
              <p className="text-xs text-[#64748B]">
                Optional description to explain the workspace purpose.
              </p>
              <p className="text-xs text-[#64748B]">
                {description.length}/500
              </p>
            </div>
          </div>

          {/* Workspace Visibility */}
          <div>
            <label className="block text-sm font-medium text-[#14213D] mb-3">
              Workspace Visibility
            </label>
            <div className="space-y-3">
              <label className="flex items-start p-4 border-2 rounded-lg cursor-pointer transition-all hover:border-blue-200 hover:bg-slate-50">
                <input
                  type="radio"
                  name="visibility"
                  checked={!isPublic}
                  onChange={() => setIsPublic(false)}
                  className="mt-1 w-4 h-4 text-blue-600 focus:ring-blue-500"
                />
                <div className="ml-3">
                  <p className="text-sm font-medium text-[#14213D]">Private</p>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Only invited members can access this workspace
                  </p>
                </div>
              </label>

              <label className="flex items-start p-4 border-2 rounded-lg cursor-pointer transition-all hover:border-blue-200 hover:bg-slate-50">
                <input
                  type="radio"
                  name="visibility"
                  checked={isPublic}
                  onChange={() => setIsPublic(true)}
                  className="mt-1 w-4 h-4 text-blue-600 focus:ring-blue-500"
                />
                <div className="ml-3">
                  <p className="text-sm font-medium text-[#14213D]">Public</p>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Anyone in your organization can discover and join this workspace
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* Save Button */}
          <div className="flex justify-end pt-4 border-t border-[#E2E8F0]">
            <button
              type="submit"
              disabled={!hasChanges || updateWorkspace.isPending}
              className="px-6 py-2.5 text-sm font-medium text-white bg-[#2563EB] rounded-lg hover:bg-blue-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {updateWorkspace.isPending ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>

      {/* Workspace Information */}
      <div>
        <h3 className="text-lg font-semibold text-[#14213D] mb-4">Workspace Information</h3>
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-[#64748B] mb-1">Workspace ID</p>
              <p className="text-sm font-mono text-[#14213D] bg-slate-50 px-3 py-2 rounded border border-slate-200">
                {workspace.id}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B] mb-1">Workspace Slug</p>
              <p className="text-sm font-mono text-[#14213D] bg-slate-50 px-3 py-2 rounded border border-slate-200">
                {workspace.slug}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B] mb-1">Created</p>
              <p className="text-sm text-[#14213D]">
                {new Date(workspace.createdAt).toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B] mb-1">Last Updated</p>
              <p className="text-sm text-[#14213D]">
                {new Date(workspace.updatedAt).toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Transfer Ownership (Owner Only) */}
      {isOwner && (
        <div>
          <h3 className="text-lg font-semibold text-[#14213D] mb-4">Transfer Ownership</h3>
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-6">
            <div className="flex items-start">
              <div className="w-10 h-10 rounded-lg bg-purple-100 flex items-center justify-center flex-shrink-0">
                <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                </svg>
              </div>
              <div className="ml-4 flex-1">
                <h4 className="text-sm font-semibold text-[#14213D] mb-1">
                  Transfer workspace ownership
                </h4>
                <p className="text-sm text-[#64748B] mb-4">
                  Transfer ownership to another admin or member. You will become an admin after the transfer.
                </p>
                <button
                  onClick={() => setShowTransferModal(true)}
                  disabled={eligibleMembers.length === 0}
                  className="px-4 py-2 text-sm font-medium text-purple-700 bg-purple-50 rounded-lg hover:bg-purple-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {eligibleMembers.length === 0
                    ? 'No eligible members'
                    : 'Transfer Ownership'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Danger Zone (Owner Only) */}
      {isOwner && (
        <div>
          <h3 className="text-lg font-semibold text-red-600 mb-4">Danger Zone</h3>
          <div className="bg-red-50 border-2 border-red-200 rounded-lg p-6">
            <div className="flex items-start">
              <div className="w-10 h-10 rounded-lg bg-red-100 flex items-center justify-center flex-shrink-0">
                <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div className="ml-4 flex-1">
                <h4 className="text-sm font-semibold text-red-900 mb-1">
                  Delete this workspace
                </h4>
                <p className="text-sm text-red-800 mb-4">
                  Once you delete a workspace, there is no going back. All members will lose access, and all data will be permanently deleted.
                </p>
                <button
                  onClick={() => setShowDeleteConfirm(true)}
                  className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors"
                >
                  Delete Workspace
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Transfer Ownership Modal */}
      {showTransferModal && (
        <TransferOwnershipModal
          workspaceId={workspace.id}
          workspaceName={workspace.name}
          members={eligibleMembers}
          onClose={() => setShowTransferModal(false)}
        />
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-md w-full p-6">
            <div className="flex items-start mb-4">
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div className="ml-4">
                <h3 className="text-lg font-semibold text-[#14213D]">Delete Workspace</h3>
                <p className="text-sm text-[#64748B] mt-1">
                  This action <strong>cannot be undone</strong>. This will permanently delete the workspace, remove all members, and delete all associated data.
                </p>
              </div>
            </div>

            <div className="mb-4">
              <label className="block text-sm font-medium text-[#14213D] mb-2">
                Type <span className="font-mono font-semibold">{workspace.name}</span> to confirm:
              </label>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                className="w-full px-4 py-2.5 text-sm border-2 border-red-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent"
                placeholder={workspace.name}
              />
            </div>
            
            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => {
                  setShowDeleteConfirm(false);
                  setDeleteConfirmText('');
                }}
                disabled={deleteWorkspace.isPending}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteWorkspace}
                disabled={deleteWorkspace.isPending || deleteConfirmText !== workspace.name}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {deleteWorkspace.isPending ? 'Deleting...' : 'Delete Workspace'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
