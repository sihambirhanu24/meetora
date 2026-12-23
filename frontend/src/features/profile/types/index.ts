import { AccountStatus } from '@/types/account-status';

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  profileImage?: string | null;
  jobTitle?: string | null;
  bio?: string | null;
  emailVerified: boolean;
  accountStatus: AccountStatus;
  hasPassword?: boolean;
  googleLinked?: boolean;
  googleEmail?: string | null;
  googleLinkedAt?: string | null;
  passwordChangedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateProfileRequest {
  firstName?: string;
  lastName?: string;
  bio?: string;
  jobTitle?: string;
}

export interface UpdateAvatarRequest {
  dataUrl: string;
}

export interface DeleteAccountRequest {
  currentPassword?: string;
  confirmation?: string;
}
