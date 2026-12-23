import axios from '@/lib/api/axios';

// User type
export interface WorkspaceUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  profileImage?: string;
  jobTitle?: string;
}

// Workspace type
export interface Workspace {
  id: string;
  name: string;
  description?: string;
  slug: string;
  isPublic: boolean;
  ownerId: string;
  owner?: WorkspaceUser;
  myRole?: string;
  memberCount?: number;
  invitationCount?: number;
  createdAt: string;
  updatedAt: string;
}

// Workspace member type
export interface WorkspaceMember {
  id: string;
  role: string;
  joinedAt: string;
  user: WorkspaceUser;
}

// Workspace invitation type
export interface WorkspaceInvitation {
  id: string;
  email: string;
  role: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  inviter: WorkspaceUser;
  invitee?: WorkspaceUser;
  expiresAt: string;
  createdAt: string;
  respondedAt?: string;
  workspace?: {
    id: string;
    name: string;
    slug: string;
    description?: string;
  };
}

// Workspace activity type
export interface WorkspaceActivity {
  id: string;
  type: 'member_joined' | 'invitation_sent' | 'invitation_accepted' | 'invitation_declined';
  timestamp: string;
  user?: WorkspaceUser;
  metadata: {
    role?: string;
    email?: string;
    inviter?: WorkspaceUser;
    expiresAt?: string;
  };
}

// Request/Response types
export interface CreateWorkspaceData {
  name: string;
  description?: string;
  slug?: string;
  isPublic?: boolean;
}

export interface UpdateWorkspaceData {
  name?: string;
  description?: string;
  isPublic?: boolean;
}

export interface InviteMemberData {
  email?: string;
  userId?: string;
  role: 'admin' | 'member' | 'guest';
}

export interface TransferOwnershipData {
  newOwnerId: string;
}

export interface RespondInvitationData {
  status: 'accepted' | 'declined';
}

export const workspacesApi = {
  // Get all workspaces for current user
  getAllWorkspaces: async (): Promise<Workspace[]> => {
    const { data } = await axios.get('/workspaces');
    return data;
  },

  // Get single workspace by ID
  getWorkspace: async (id: string): Promise<Workspace> => {
    const { data } = await axios.get(`/workspaces/${id}`);
    return data;
  },

  // Create new workspace
  createWorkspace: async (workspaceData: CreateWorkspaceData): Promise<Workspace> => {
    const { data } = await axios.post('/workspaces', workspaceData);
    return data;
  },

  // Update workspace
  updateWorkspace: async (id: string, workspaceData: UpdateWorkspaceData): Promise<Workspace> => {
    const { data } = await axios.patch(`/workspaces/${id}`, workspaceData);
    return data;
  },

  // Delete workspace
  deleteWorkspace: async (id: string): Promise<{ message: string }> => {
    const { data } = await axios.delete(`/workspaces/${id}`);
    return data;
  },

  // Get workspace members
  getWorkspaceMembers: async (id: string): Promise<WorkspaceMember[]> => {
    const { data } = await axios.get(`/workspaces/${id}/members`);
    return data;
  },

  // Invite member to workspace
  inviteMember: async (
    workspaceId: string,
    inviteData: InviteMemberData
  ): Promise<WorkspaceInvitation> => {
    const { data } = await axios.post(`/workspaces/${workspaceId}/members/invite`, inviteData);
    return data;
  },

  // Update member role
  updateMemberRole: async (
    workspaceId: string,
    memberId: string,
    role: string
  ): Promise<WorkspaceMember> => {
    const { data } = await axios.patch(`/workspaces/${workspaceId}/members/${memberId}/role`, { role });
    return data;
  },

  // Remove member from workspace
  removeMember: async (workspaceId: string, memberId: string): Promise<{ message: string }> => {
    const { data } = await axios.delete(`/workspaces/${workspaceId}/members/${memberId}`);
    return data;
  },

  // Get workspace invitations (pending)
  getWorkspaceInvitations: async (workspaceId: string): Promise<WorkspaceInvitation[]> => {
    const { data } = await axios.get(`/workspaces/${workspaceId}/invitations`);
    return data;
  },

  // Get user's received invitations
  getMyInvitations: async (): Promise<WorkspaceInvitation[]> => {
    const { data } = await axios.get('/workspaces/invitations/me');
    return data;
  },

  // Respond to invitation (accept/decline)
  respondToInvitation: async (
    invitationId: string,
    responseData: RespondInvitationData
  ): Promise<{ message: string }> => {
    const { data } = await axios.post(`/workspaces/invitations/${invitationId}/respond`, responseData);
    return data;
  },

  // Cancel invitation
  cancelInvitation: async (
    workspaceId: string,
    invitationId: string
  ): Promise<{ message: string }> => {
    const { data } = await axios.delete(`/workspaces/${workspaceId}/invitations/${invitationId}`);
    return data;
  },

  // Resend invitation
  resendInvitation: async (
    workspaceId: string,
    invitationId: string
  ): Promise<{ message: string }> => {
    const { data } = await axios.post(`/workspaces/${workspaceId}/invitations/${invitationId}/resend`);
    return data;
  },

  // Leave workspace
  leaveWorkspace: async (workspaceId: string): Promise<{ message: string }> => {
    const { data } = await axios.post(`/workspaces/${workspaceId}/leave`);
    return data;
  },

  // Transfer ownership
  transferOwnership: async (
    workspaceId: string,
    transferData: TransferOwnershipData
  ): Promise<{ message: string }> => {
    const { data } = await axios.post(`/workspaces/${workspaceId}/transfer-ownership`, transferData);
    return data;
  },

  // Get workspace activity
  getWorkspaceActivity: async (workspaceId: string): Promise<WorkspaceActivity[]> => {
    const { data } = await axios.get(`/workspaces/${workspaceId}/activity`);
    return data;
  },
};
