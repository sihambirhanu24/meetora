import { AccountStatus } from '@/types/account-status'

export interface User {
  id: string
  email: string
  firstName: string
  lastName: string
  profileImage?: string | null
  jobTitle?: string | null
  bio?: string | null
  emailVerified: boolean
  accountStatus: AccountStatus
  hasPassword?: boolean
  googleLinked?: boolean
  googleEmail?: string | null
  googleLinkedAt?: string | null
  passwordChangedAt?: string | null
  createdAt: string
  updatedAt: string
}

export interface RegisterRequest {
  email: string
  password: string
  firstName: string
  lastName: string
}

export interface LoginRequest {
  email: string
  password: string
}

export interface ForgotPasswordRequest {
  email: string
}

export interface ResetPasswordRequest {
  token: string
  newPassword: string
}

export interface ChangePasswordRequest {
  currentPassword: string
  newPassword: string
}

export interface VerifyEmailRequest {
  token: string
}

export interface ResendVerificationRequest {
  email: string
}

export interface AuthResponse {
  user: User
  csrfToken?: string
  message?: string
  emailSent?: boolean
  emailProviderConfigured?: boolean
}

export interface AuthCapabilities {
  emailDeliveryConfigured: boolean
}

export interface MessageResponse {
  message: string
}

export interface SessionItem {
  id: string
  deviceInfo?: string | null
  ipAddress?: string | null
  createdAt: string
  lastUsedAt?: string | null
  expiresAt: string
  isCurrent?: boolean
}
