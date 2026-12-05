import apiClient from '../api/client';

export const notificationsService = {
  getNotifications: async (): Promise<any[]> => {
    const res: any = await apiClient.get('/notifications');
    const data = res.data ?? res;
    return Array.isArray(data) ? data : data?.notifications || [];
  },

  markAsRead: async (id: string): Promise<any> => {
    return apiClient.put(`/notifications/${id}/read`);
  },

  markAllAsRead: async (): Promise<any> => {
    const list = await notificationsService.getNotifications();
    const unread = list.filter((n: any) => !n.isRead && !n.read);
    return Promise.all(unread.map((n: any) => notificationsService.markAsRead(n.id)));
  },
};

export const feedbackService = {
  getFeedback: async (sessionId: string): Promise<any[]> => {
    const res: any = await apiClient.get(`/feedback/session/${sessionId}`);
    const data = res.data ?? res;
    return Array.isArray(data) ? data : data?.feedbacks || [];
  },

  submitFeedback: async (sessionId: string, payload: { rating: number; comment?: string }): Promise<any> => {
    return apiClient.post('/feedback/session', { sessionId, ...payload });
  },

  submitPeerReview: async (payload: { submissionId: string; revieweeId: string; rating: number; comment?: string }): Promise<any> => {
    return apiClient.post('/feedback/peer-review', payload);
  },
};

export const resourcesService = {
  getResources: async (bootcampId?: string, sessionId?: string): Promise<any[]> => {
    const params: Record<string, string> = {};
    if (bootcampId) params.bootcampId = bootcampId;
    if (sessionId) params.sessionId = sessionId;
    const res: any = await apiClient.get('/resources', { params });
    const data = res.data ?? res;
    return Array.isArray(data) ? data : data?.resources || [];
  },

  uploadResource: async (formData: FormData, sessionId?: string): Promise<any> => {
    const targetSessionId = sessionId || (formData.get('sessionId') as string);
    const endpoint = targetSessionId
      ? `/resources/session/${targetSessionId}`
      : '/resources';
    return apiClient.post(endpoint, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  downloadResource: async (id: string): Promise<any> => {
    return apiClient.get(`/resources/${id}/download`, { responseType: 'blob' });
  },
};

export const projectsService = {
  getProjectsByBootcamp: async (bootcampId: string): Promise<any[]> => {
    const res: any = await apiClient.get(`/projects/bootcamp/${bootcampId}`);
    const data = res.data ?? res;
    return Array.isArray(data) ? data : data?.projects || [];
  },

  createProject: async (bootcampId: string, payload: any): Promise<any> => {
    return apiClient.post('/projects', { bootcampId, ...payload });
  },
};

export const progressService = {
  getMyProgress: async (bootcampId: string): Promise<{
    attendanceRate: number;
    taskCompletionRate: number;
    avgScore: number;
    overallProgress: number;
  }> => {
    const res: any = await apiClient.get(`/progress/${bootcampId}/me`);
    return res.data ?? res;
  },
};

export const auditService = {
  getActivities: async (limit?: number): Promise<any[]> => {
    const res: any = await apiClient.get('/audit', { params: { limit: limit || 25 } });
    const data = res.data ?? res;
    return Array.isArray(data) ? data : data?.activities || [];
  },
};

export type InductionDecisionValue = 'INDUCTED' | 'NOT_INDUCTED';

export interface InductionDecisionRecord {
  id: string;
  enrollmentId: string;
  decision: InductionDecisionValue | string;
  computedScoreAtDecision: number;
  overrideNote?: string | null;
  decidedById?: string;
  decidedAt?: string;
}

export interface InductionLeaderboardSignals {
  attendanceRate: number;
  avgIndividualScore: number;
  avgMilestoneScore: number;
  avgPeerReviewScore: number;
}

export interface InductionLeaderboardEntry {
  enrollmentId: string;
  userId: string;
  fullName: string;
  currentStatus: string;
  inductionDecision: InductionDecisionRecord | null;
  computedScore: number;
  rank: number;
  recommendation?: 'RECOMMENDED_PASS' | 'RECOMMENDED_FAIL' | string;
  signals: InductionLeaderboardSignals;
}

export interface RecordInductionDecisionPayload {
  enrollmentId: string;
  decision: InductionDecisionValue;
  overrideNote?: string;
}

export const inductionService = {
  getLeaderboard: async (bootcampId: string): Promise<InductionLeaderboardEntry[]> => {
    const res: any = await apiClient.get(`/induction/leaderboard/${bootcampId}`);
    const data = res.data ?? res;
    return Array.isArray(data) ? data : data?.leaderboard || [];
  },

  recordDecision: async (payload: RecordInductionDecisionPayload): Promise<any> => {
    return apiClient.post('/induction/decide', {
      enrollmentId: payload.enrollmentId,
      decision: payload.decision,
      overrideNote: payload.overrideNote,
    });
  },
};
