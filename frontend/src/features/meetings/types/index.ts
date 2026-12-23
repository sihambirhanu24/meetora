export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  profileImage?: string;
}

export interface MeetingParticipant {
  id: string;
  meetingId: string;
  userId: string;
  user: User;
  status: 'invited' | 'accepted' | 'declined' | 'tentative';
  role: 'participant' | 'co-host';
  joinedAt?: string;
  leftAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Meeting {
  id: string;
  title: string;
  description?: string;
  startTime: string;
  endTime: string;
  timezone: string;
  meetingLink?: string;
  meetingType: 'scheduled' | 'instant' | 'recurring';
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  hostId: string;
  host: User;
  participants: MeetingParticipant[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateMeetingData {
  title: string;
  description?: string;
  startTime: string;
  endTime: string;
  timezone?: string;
  meetingLink?: string;
  meetingType?: 'scheduled' | 'instant' | 'recurring';
  participantEmails?: string[];
}

export interface UpdateMeetingData {
  title?: string;
  description?: string;
  startTime?: string;
  endTime?: string;
  timezone?: string;
  meetingLink?: string;
  status?: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
}

export interface UpdateParticipantStatusData {
  status: 'accepted' | 'declined' | 'tentative';
}

export interface PendingInvite {
  id: string;
  meetingId: string;
  userId: string;
  user: User;
  status: string;
  meeting: Meeting;
  createdAt: string;
  updatedAt: string;
}

export interface TodayCountResponse {
  count: number;
}

export interface MeetingRoomPermissions {
  allowScreenShare: boolean;
  allowChat: boolean;
  allowUnmute: boolean;
}

export interface LiveKitTokenResponse {
  token: string;
  roomName: string;
  livekitUrl: string;
  role: 'host' | 'participant';
  expiresIn: string;
  permissions?: MeetingRoomPermissions;
}

export interface MeetingChatMessage {
  id: string;
  meetingId?: string;
  userId: string;
  userName?: string;
  sender?: {
    id: string;
    firstName: string;
    lastName: string;
    profileImage?: string | null;
  };
  user?: {
    id: string;
    firstName: string;
    lastName: string;
    profileImage?: string | null;
  };
  message: string;
  createdAt?: string;
  timestamp?: string;
  clientTempId?: string;
  pending?: boolean;
}

export interface MeetingParticipantLiveStatus {
  userId: string;
  isHandRaised: boolean;
  isMuted: boolean;
  isCameraOff: boolean;
  joinedAt?: string | null;
  leftAt?: string | null;
  user?: {
    id: string;
    firstName: string;
    lastName: string;
    profileImage?: string | null;
  };
}
