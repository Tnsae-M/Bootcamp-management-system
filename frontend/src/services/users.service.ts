import apiClient from '../api/client';
import { User, UserRoleAssignment } from '../types';

export const usersService = {
  getUsers: async (role?: string): Promise<User[]> => {
    const params = role ? { role } : {};
    const res: any = await apiClient.get('/users', { params });
    const data = res.data ?? res;
    return Array.isArray(data) ? data : data?.users || [];
  },

  getUserById: async (id: string): Promise<User> => {
    const res: any = await apiClient.get(`/users/${id}`);
    return res.data ?? res;
  },

  adminResetPassword: async (userId: string, newPassword: string): Promise<any> => {
    return apiClient.put(`/auth/admin/reset-password/${userId}`, { newPassword });
  },

  // C-12 / ADR-0017: PUT /users/:id with scoped roleAssignments (or legacy roles array)
  updateRoles: async (
    userId: string,
    payload: string[] | { roles?: string[]; roleAssignments?: UserRoleAssignment[] }
  ): Promise<User> => {
    const body = Array.isArray(payload) ? { roles: payload } : payload;
    const res: any = await apiClient.put(`/users/${userId}`, body);
    return res.data ?? res;
  },
};

