import { describe, it, expect, vi, beforeEach } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import authReducer, {
  setActiveRole,
  clearError,
  setToken,
  fetchCurrentUser,
} from '../features/auth/authSlice';
import { authService } from '../services/auth.service';
import { getAccessToken, setAccessToken } from '../api/client';

describe('Auth Redux Slice', () => {
  const initialTestState = {
    user: null,
    token: null,
    isAuthenticated: false,
    loading: false,
    error: 'Previous error message',
    activeRole: null,
    isInitializing: false,
  };

  beforeEach(() => {
    setAccessToken(null);
    vi.restoreAllMocks();
  });

  it('updates activeRole and persists to localStorage on setActiveRole', () => {
    const nextState = authReducer(initialTestState, setActiveRole('instructor'));
    expect(nextState.activeRole).toBe('INSTRUCTOR');
  });

  it('clears error on clearError action', () => {
    const nextState = authReducer(initialTestState, clearError());
    expect(nextState.error).toBeNull();
  });

  it('updates token and isAuthenticated flag on setToken', () => {
    const nextState = authReducer(initialTestState, setToken('mock-jwt-token-xyz'));
    expect(nextState.token).toBe('mock-jwt-token-xyz');
    expect(nextState.isAuthenticated).toBe(true);
  });

  it('uses /auth/session instead of /auth/me on cold start when no in-memory token exists', async () => {
    const getCurrentUserSpy = vi.spyOn(authService, 'getCurrentUser');
    const getSessionSpy = vi.spyOn(authService, 'getSession').mockResolvedValue({
      authenticated: false,
      accessToken: null,
      user: null,
    });

    const store = configureStore({ reducer: { auth: authReducer } });
    await store.dispatch(fetchCurrentUser());

    expect(getSessionSpy).toHaveBeenCalledTimes(1);
    expect(getCurrentUserSpy).not.toHaveBeenCalled();
    expect(store.getState().auth.isAuthenticated).toBe(false);
    expect(store.getState().auth.isInitializing).toBe(false);
    expect(store.getState().auth.user).toBeNull();
  });

  it('hydrates in-memory token and user when /auth/session returns an active session', async () => {
    const mockUser = {
      id: 'u-1',
      fullName: 'Abebe Bikila',
      email: 'student@csec.astu.edu.et',
      isEmailVerified: true,
      roles: ['STUDENT'],
    };
    vi.spyOn(authService, 'getSession').mockResolvedValue({
      authenticated: true,
      accessToken: 'fresh-memory-token',
      user: mockUser,
    });

    const store = configureStore({ reducer: { auth: authReducer } });
    await store.dispatch(fetchCurrentUser());

    expect(getAccessToken()).toBe('fresh-memory-token');
    expect(store.getState().auth.isAuthenticated).toBe(true);
    expect(store.getState().auth.user).toEqual(mockUser);
    expect(store.getState().auth.activeRole).toBe('STUDENT');
  });
});

