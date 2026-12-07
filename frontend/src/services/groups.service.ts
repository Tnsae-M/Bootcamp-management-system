import apiClient from '../api/client';
import { Group } from '../types';

export const groupsService = {
  // C-10 fix: backend expects path param /groups/bootcamp/:bootcampId, not query string
  getGroupsByBootcamp: async (bootcampId: string): Promise<Group[]> => {
    const res: any = await apiClient.get(`/groups/bootcamp/${bootcampId}`);
    const data = res.data ?? res;
    return Array.isArray(data) ? data : data?.groups || [];
  },

  createGroup: async (data: {
    bootcampId: string;
    name: string;
    memberIds?: string[];
    leaderId?: string;
  }): Promise<Group> => {
    const res: any = await apiClient.post('/groups', data);
    return res.data ?? res;
  },

  updateGroup: async (groupId: string, data: { name: string }): Promise<Group> => {
    const res: any = await apiClient.put(`/groups/${groupId}`, data);
    return res.data ?? res;
  },

  assignLeader: async (groupId: string, newLeaderId: string): Promise<Group> => {
    const res: any = await apiClient.put(`/groups/${groupId}/leader`, { newLeaderId });
    return res.data ?? res;
  },

  addMember: async (groupId: string, userId: string): Promise<any> => {
    return apiClient.post(`/groups/${groupId}/members`, { userId });
  },

  removeMember: async (groupId: string, userId: string): Promise<any> => {
    return apiClient.delete(`/groups/${groupId}/members/${userId}`);
  },
};

