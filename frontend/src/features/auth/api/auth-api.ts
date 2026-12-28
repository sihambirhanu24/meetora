import apiClient from '@/lib/api/axios'
import type {
  AuthResponse,
  ChangePasswordRequest,
  ForgotPasswordRequest,
  LoginRequest,
  MessageResponse,
  RegisterRequest,
  ResendVerificationRequest,
  ResetPasswordRequest,
  SessionItem,
  User,
  VerifyEmailRequest,
} from '../types'

export const authApi = {
  getCsrfToken: async (): Promise<{ csrfToken: string }> => {
    const response = await apiClient.get('/auth/csrf')
    return response.data
  },

  getCapabilities: async (): Promise<{ emailDeliveryConfigured: boolean }> => {
    const response = await apiClient.get('/auth/capabilities')
    return response.data
  },

  register: async (data: RegisterRequest): Promise<AuthResponse> => {
    const response = await apiClient.post('/auth/register', data)
    return response.data
  },

  login: async (data: LoginRequest): Promise<AuthResponse> => {
    const response = await apiClient.post('/auth/login', data)
    return response.data
  },

  logout: async (): Promise<MessageResponse> => {
    const response = await apiClient.post('/auth/logout')
    return response.data
  },

  logoutAll: async (): Promise<MessageResponse & { count: number }> => {
    const response = await apiClient.post('/auth/logout-all')
    return response.data
  },

  getCurrentUser: async (): Promise<User> => {
    const response = await apiClient.get('/auth/me')
    return response.data
  },

  verifyEmail: async (data: VerifyEmailRequest): Promise<MessageResponse> => {
    const response = await apiClient.post('/auth/verify-email', data)
    return response.data
  },

  sendVerificationCode: async (): Promise<{
    message: string
    expiresInMinutes?: number
    alreadyVerified?: boolean
  }> => {
    const response = await apiClient.post('/auth/verify-email/send-code')
    return response.data
  },

  verifyEmailCode: async (
    code: string
  ): Promise<MessageResponse & { user: User }> => {
    const response = await apiClient.post('/auth/verify-email/code', { code })
    return response.data
  },

  resendVerification: async (
    data: ResendVerificationRequest
  ): Promise<MessageResponse> => {
    const response = await apiClient.post('/auth/resend-verification', data)
    return response.data
  },

  forgotPassword: async (
    data: ForgotPasswordRequest
  ): Promise<MessageResponse> => {
    const response = await apiClient.post('/auth/forgot-password', data)
    return response.data
  },

  resetPassword: async (
    data: ResetPasswordRequest
  ): Promise<MessageResponse> => {
    const response = await apiClient.post('/auth/reset-password', data)
    return response.data
  },

  changePassword: async (
    data: ChangePasswordRequest
  ): Promise<MessageResponse> => {
    const response = await apiClient.post('/auth/change-password', data)
    return response.data
  },

  getSessions: async (): Promise<SessionItem[]> => {
    const response = await apiClient.get('/auth/sessions')
    return response.data
  },

  revokeSession: async (sessionId: string): Promise<MessageResponse> => {
    const response = await apiClient.delete(`/auth/sessions/${encodeURIComponent(sessionId)}`)
    return response.data
  },

  prepareGoogleLink: async (
    currentPassword: string
  ): Promise<{ redirectUrl: string }> => {
    const response = await apiClient.post('/auth/google/link/prepare', {
      currentPassword,
    })
    return response.data
  },

  unlinkGoogle: async (currentPassword: string): Promise<MessageResponse> => {
    const response = await apiClient.delete('/auth/google/link', {
      data: { currentPassword },
    })
    return response.data
  },
}
