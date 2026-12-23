import apiClient from '@/lib/api/axios';
import {
  User,
  UpdateProfileRequest,
  DeleteAccountRequest,
} from '../types';

export const profileApi = {
  getProfile: async (): Promise<User> => {
    const response = await apiClient.get('/users/me');
    return response.data;
  },

  updateProfile: async (data: UpdateProfileRequest): Promise<User> => {
    const response = await apiClient.patch('/users/me', data);
    return response.data;
  },

  updateAvatar: async (dataUrl: string): Promise<User> => {
    const response = await apiClient.post('/users/me/avatar', { dataUrl });
    return response.data;
  },

  removeAvatar: async (): Promise<User> => {
    const response = await apiClient.delete('/users/me/avatar');
    return response.data;
  },

  deleteAccount: async (
    payload: DeleteAccountRequest
  ): Promise<{ message: string }> => {
    const response = await apiClient.delete('/users/me', { data: payload });
    return response.data;
  },
};
