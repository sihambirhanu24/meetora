import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { workspacesApi } from '../api/workspaces-api';
import type {
  CreateWorkspaceData,
  UpdateWorkspaceData,
  InviteMemberData,
  TransferOwnershipData,
  RespondInvitationData,
} from '../api/workspaces-api';

export const WORKSPACES_QUERY_KEYS = {
  all: ['workspaces'] as const,
  detail: (id: string) => ['workspaces', id] as const,
  members: (id: string) => ['workspaces', id, 'members'] as const,
  invitations: (id: string) => ['workspaces', id, 'invitations'] as const,
  myInvitations: ['workspaces', 'invitations', 'me'] as const,
  activity: (id: string) => ['workspaces', id, 'activity'] as const,
};

// Get all workspaces
export function useWorkspaces() {
  return useQuery({
    queryKey: WORKSPACES_QUERY_KEYS.all,
    queryFn: () => workspacesApi.getAllWorkspaces(),
    staleTime: 30000, // 30 seconds
  });
}

// Get single workspace
export function useWorkspace(id: string) {
  return useQuery({
    queryKey: WORKSPACES_QUERY_KEYS.detail(id),
    queryFn: () => workspacesApi.getWorkspace(id),
    enabled: !!id,
    staleTime: 30000,
  });
}

// Get workspace members
export function useWorkspaceMembers(id: string) {
  return useQuery({
    queryKey: WORKSPACES_QUERY_KEYS.members(id),
    queryFn: () => workspacesApi.getWorkspaceMembers(id),
    enabled: !!id,
    staleTime: 30000,
  });
}

// Get workspace invitations
export function useWorkspaceInvitations(id: string) {
  return useQuery({
    queryKey: WORKSPACES_QUERY_KEYS.invitations(id),
    queryFn: () => workspacesApi.getWorkspaceInvitations(id),
    enabled: !!id,
    staleTime: 30000,
  });
}

// Get user's received invitations
export function useMyInvitations() {
  return useQuery({
    queryKey: WORKSPACES_QUERY_KEYS.myInvitations,
    queryFn: () => workspacesApi.getMyInvitations(),
    staleTime: 30000,
  });
}

// Get workspace activity
export function useWorkspaceActivity(id: string) {
  return useQuery({
    queryKey: WORKSPACES_QUERY_KEYS.activity(id),
    queryFn: () => workspacesApi.getWorkspaceActivity(id),
    enabled: !!id,
    staleTime: 30000,
  });
}

// Create workspace
export function useCreateWorkspace() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateWorkspaceData) => workspacesApi.createWorkspace(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: WORKSPACES_QUERY_KEYS.all });
    },
  });
}

// Update workspace
export function useUpdateWorkspace() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateWorkspaceData }) =>
      workspacesApi.updateWorkspace(id, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: WORKSPACES_QUERY_KEYS.all });
      queryClient.invalidateQueries({ queryKey: WORKSPACES_QUERY_KEYS.detail(variables.id) });
    },
  });
}

// Delete workspace
export function useDeleteWorkspace() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => workspacesApi.deleteWorkspace(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: WORKSPACES_QUERY_KEYS.all });
    },
  });
}

// Invite member
export function useInviteMember() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ workspaceId, data }: { workspaceId: string; data: InviteMemberData }) =>
      workspacesApi.inviteMember(workspaceId, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: WORKSPACES_QUERY_KEYS.detail(variables.workspaceId)
      });
      queryClient.invalidateQueries({
        queryKey: WORKSPACES_QUERY_KEYS.invitations(variables.workspaceId)
      });
    },
  });
}

// Update member role
export function useUpdateMemberRole() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ workspaceId, memberId, role }: { workspaceId: string; memberId: string; role: string }) =>
      workspacesApi.updateMemberRole(workspaceId, memberId, role),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: WORKSPACES_QUERY_KEYS.members(variables.workspaceId)
      });
      queryClient.invalidateQueries({
        queryKey: WORKSPACES_QUERY_KEYS.activity(variables.workspaceId)
      });
    },
  });
}

// Remove member
export function useRemoveMember() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ workspaceId, memberId }: { workspaceId: string; memberId: string }) =>
      workspacesApi.removeMember(workspaceId, memberId),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: WORKSPACES_QUERY_KEYS.members(variables.workspaceId)
      });
      queryClient.invalidateQueries({
        queryKey: WORKSPACES_QUERY_KEYS.detail(variables.workspaceId)
      });
      queryClient.invalidateQueries({
        queryKey: WORKSPACES_QUERY_KEYS.activity(variables.workspaceId)
      });
    },
  });
}

// Respond to invitation
export function useRespondToInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ invitationId, data }: { invitationId: string; data: RespondInvitationData }) =>
      workspacesApi.respondToInvitation(invitationId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: WORKSPACES_QUERY_KEYS.myInvitations });
      queryClient.invalidateQueries({ queryKey: WORKSPACES_QUERY_KEYS.all });
    },
  });
}

// Cancel invitation
export function useCancelInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ workspaceId, invitationId }: { workspaceId: string; invitationId: string }) =>
      workspacesApi.cancelInvitation(workspaceId, invitationId),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: WORKSPACES_QUERY_KEYS.invitations(variables.workspaceId)
      });
      queryClient.invalidateQueries({
        queryKey: WORKSPACES_QUERY_KEYS.activity(variables.workspaceId)
      });
    },
  });
}

// Resend invitation
export function useResendInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ workspaceId, invitationId }: { workspaceId: string; invitationId: string }) =>
      workspacesApi.resendInvitation(workspaceId, invitationId),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: WORKSPACES_QUERY_KEYS.invitations(variables.workspaceId)
      });
    },
  });
}

// Leave workspace
export function useLeaveWorkspace() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (workspaceId: string) => workspacesApi.leaveWorkspace(workspaceId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: WORKSPACES_QUERY_KEYS.all });
    },
  });
}

// Transfer ownership
export function useTransferOwnership() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ workspaceId, data }: { workspaceId: string; data: TransferOwnershipData }) =>
      workspacesApi.transferOwnership(workspaceId, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: WORKSPACES_QUERY_KEYS.detail(variables.workspaceId)
      });
      queryClient.invalidateQueries({
        queryKey: WORKSPACES_QUERY_KEYS.members(variables.workspaceId)
      });
      queryClient.invalidateQueries({
        queryKey: WORKSPACES_QUERY_KEYS.activity(variables.workspaceId)
      });
      queryClient.invalidateQueries({ queryKey: WORKSPACES_QUERY_KEYS.all });
    },
  });
}
