import axios from '@/lib/api/axios';
import type {
  Meeting,
  CreateMeetingData,
  UpdateMeetingData,
  UpdateParticipantStatusData,
  PendingInvite,
  TodayCountResponse,
  LiveKitTokenResponse,
  MeetingChatMessage,
  MeetingParticipantLiveStatus,
  MeetingRoomPermissions,
} from '../types';

export const meetingsApi = {
  // Get all meetings
  getAllMeetings: async (params?: { status?: string; type?: string }): Promise<Meeting[]> => {
    const { data } = await axios.get('/meetings', { params });
    return data;
  },

  // Get upcoming meetings
  getUpcomingMeetings: async (): Promise<Meeting[]> => {
    const { data } = await axios.get('/meetings/upcoming');
    return data;
  },

  // Get pending invites
  getPendingInvites: async (): Promise<PendingInvite[]> => {
    const { data } = await axios.get('/meetings/pending-invites');
    return data;
  },

  // Get previous meetings
  getPreviousMeetings: async (): Promise<Meeting[]> => {
    const { data } = await axios.get('/meetings/previous');
    return data;
  },

  // Get today's meeting count
  getTodayCount: async (): Promise<TodayCountResponse> => {
    const { data } = await axios.get('/meetings/today-count');
    return data;
  },

  // Get single meeting
  getMeeting: async (id: string): Promise<Meeting> => {
    const { data } = await axios.get(`/meetings/${id}`);
    return data;
  },

  // Join personal room (creates instant meeting if needed)
  joinPersonalRoom: async (roomId: string): Promise<Meeting> => {
    const { data } = await axios.post(`/meetings/personal/${roomId}/join`);
    return data;
  },

  // Create meeting
  createMeeting: async (meetingData: CreateMeetingData): Promise<Meeting> => {
    const { data } = await axios.post('/meetings', meetingData);
    return data;
  },

  // Update meeting
  updateMeeting: async (id: string, meetingData: UpdateMeetingData): Promise<Meeting> => {
    const { data } = await axios.patch(`/meetings/${id}`, meetingData);
    return data;
  },

  // Cancel meeting
  cancelMeeting: async (id: string): Promise<Meeting> => {
    const { data } = await axios.patch(`/meetings/${id}/cancel`);
    return data;
  },

  // Update participant status (accept/decline invite)
  updateParticipantStatus: async (
    id: string,
    statusData: UpdateParticipantStatusData
  ): Promise<any> => {
    const { data } = await axios.patch(`/meetings/${id}/status`, statusData);
    return data;
  },

  // Generate share link
  generateShareLink: async (id: string): Promise<{ shareLink: string; meetingId: string; expiresAt: string }> => {
    const { data } = await axios.post(`/meetings/${id}/share-link`);
    return data;
  },

  // Validate share token
  validateShareToken: async (token: string): Promise<Meeting> => {
    const { data } = await axios.get(`/meetings/share/${token}`);
    return data;
  },

  // Add participants
  addParticipants: async (id: string, emails: string[]): Promise<Meeting> => {
    const { data } = await axios.post(`/meetings/${id}/participants`, { emails });
    return data;
  },

  // Remove participant (host only)
  removeParticipant: async (id: string, userId: string): Promise<Meeting> => {
    const { data } = await axios.delete(`/meetings/${id}/participants/${userId}`);
    return data;
  },

  // Mint scoped LiveKit access token via HttpOnly cookie auth
  getLivekitToken: async (id: string): Promise<LiveKitTokenResponse> => {
    const { data } = await axios.post(`/meetings/${id}/livekit-token`);
    return data;
  },

  // Fetch persisted meeting chat messages (supports ?after= ISO catch-up)
  getMessages: async (id: string, after?: string): Promise<MeetingChatMessage[]> => {
    const { data } = await axios.get(`/meetings/${id}/messages`, {
      params: after ? { after } : undefined,
    });
    return data;
  },

  // Fetch participant live statuses (hand raised, muted, camera off)
  getParticipantsStatus: async (id: string): Promise<MeetingParticipantLiveStatus[]> => {
    const { data } = await axios.get(`/meetings/${id}/participants-status`);
    return data;
  },

  // End meeting for all participants (host only)
  endMeeting: async (id: string): Promise<Meeting> => {
    const { data } = await axios.post(`/meetings/${id}/end`);
    return data;
  },

  // Force mute a participant (host only)
  muteParticipant: async (
    id: string,
    userId: string
  ): Promise<{ meetingId: string; userId: string; isMuted: boolean }> => {
    const { data } = await axios.post(`/meetings/${id}/participants/${userId}/mute`);
    return data;
  },

  // Update in-meeting participant permissions (host only)
  updatePermissions: async (
    id: string,
    permissions: Partial<MeetingRoomPermissions>
  ): Promise<MeetingRoomPermissions> => {
    const { data } = await axios.patch(`/meetings/${id}/permissions`, permissions);
    return data;
  },
};
