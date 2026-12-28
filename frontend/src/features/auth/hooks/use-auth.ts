'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { authApi } from '../api/auth-api'
import { setAuthFailureHandler } from '@/lib/api/axios'
import { safeInternalPath } from '@/lib/security/url'
import { toast } from '@/components/ui/toaster'
import type { LoginRequest } from '../types'

export const AUTH_QUERY_KEY = ['currentUser'] as const

export interface UseAuthOptions {
  /** Set false on public auth pages to avoid probing /auth/me on mount */
  enabled?: boolean
}

export const useAuth = (options: UseAuthOptions = {}) => {
  const { enabled = true } = options
  const queryClient = useQueryClient()
  const router = useRouter()

  // Ensure permanent refresh failure always wipes cached user data
  useEffect(() => {
    setAuthFailureHandler(() => {
      queryClient.clear()
    })
    return () => setAuthFailureHandler(null)
  }, [queryClient])

  const {
    data: user,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: authApi.getCurrentUser,
    enabled,
    retry: false,
    staleTime: 5 * 60 * 1000,
  })

  const registerMutation = useMutation({
    mutationFn: authApi.register,
  })

  const loginMutation = useMutation({
    mutationFn: ({
      credentials,
    }: {
      credentials: LoginRequest
      returnUrl?: string | null
    }) => authApi.login(credentials),
    onSuccess: (data, variables) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, data.user)
      router.push(safeInternalPath(variables.returnUrl, '/dashboard'))
    },
  })

  const logoutMutation = useMutation({
    mutationFn: authApi.logout,
    onSettled: () => {
      // Clear ALL cached queries so no previous user's data can leak
      queryClient.clear()
      toast.success('Signed out')
      router.push('/auth/sign-in')
    },
  })

  const logoutAllMutation = useMutation({
    mutationFn: authApi.logoutAll,
    onSettled: () => {
      queryClient.clear()
      toast.success('Signed out of all devices')
      router.push('/auth/sign-in')
    },
  })

  const verifyEmailMutation = useMutation({
    mutationFn: authApi.verifyEmail,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY })
    },
  })

  const resendVerificationMutation = useMutation({
    mutationFn: authApi.resendVerification,
  })

  const forgotPasswordMutation = useMutation({
    mutationFn: authApi.forgotPassword,
  })

  const resetPasswordMutation = useMutation({
    mutationFn: authApi.resetPassword,
  })

  const changePasswordMutation = useMutation({
    mutationFn: authApi.changePassword,
  })

  return {
    user,
    isLoading: enabled ? isLoading : false,
    isAuthenticated: Boolean(user),
    error,
    refetchUser: refetch,
    register: registerMutation.mutateAsync,
    registerMutation,
    login: (credentials: LoginRequest, returnUrl?: string | null) =>
      loginMutation.mutateAsync({ credentials, returnUrl }),
    loginMutation,
    logout: logoutMutation.mutateAsync,
    logoutMutation,
    logoutAll: logoutAllMutation.mutateAsync,
    logoutAllMutation,
    verifyEmail: verifyEmailMutation.mutateAsync,
    verifyEmailMutation,
    resendVerification: resendVerificationMutation.mutateAsync,
    resendVerificationMutation,
    forgotPassword: forgotPasswordMutation.mutateAsync,
    forgotPasswordMutation,
    resetPassword: resetPasswordMutation.mutateAsync,
    resetPasswordMutation,
    changePassword: changePasswordMutation.mutateAsync,
    changePasswordMutation,
  }
}

export const AUTH_CAPABILITIES_QUERY_KEY = ['auth', 'capabilities'] as const

export const useAuthCapabilities = () => {
  const { data, isLoading } = useQuery({
    queryKey: AUTH_CAPABILITIES_QUERY_KEY,
    queryFn: authApi.getCapabilities,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  })

  return {
    emailDeliveryConfigured: data?.emailDeliveryConfigured ?? false,
    capabilitiesLoaded: Boolean(data),
    isLoading,
  }
}

export const useChangePassword = () => {
  return useMutation({
    mutationFn: authApi.changePassword,
  })
}
