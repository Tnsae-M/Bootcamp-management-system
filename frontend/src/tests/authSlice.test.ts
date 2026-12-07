import { describe, it, expect, vi, beforeEach } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import authReducer, {
  setActiveRole,
  clearError,
  setToken,
  fetchCurrentUser,
  login,
  register,
  updateProfile,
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

  it('updates Redux user state when updateProfile thunk succeeds', async () => {
    const initialUser = {
      id: 'u-g1',
      fullName: 'Helen Berhanu',
      email: 'new.guest@csec.astu.edu.et',
      telegramUsername: null,
      isEmailVerified: true,
      roles: ['GUEST'],
    };
    const updatedUser = {
      ...initialUser,
      telegramUsername: 'helen_csec',
    };
    vi.spyOn(authService, 'updateProfile').mockResolvedValue(updatedUser);

    const store = configureStore({
      reducer: { auth: authReducer },
      preloadedState: {
        auth: {
          ...initialTestState,
          user: initialUser,
          isAuthenticated: true,
        },
      },
    });

    await store.dispatch(updateProfile({ telegramUsername: 'helen_csec' }));
    expect(store.getState().auth.user?.telegramUsername).toBe('helen_csec');
  });

  it('auto-promotes stored GUEST activeRole to STUDENT on session refresh when STUDENT is present in user.roles', async () => {
    const mockUser = {
      id: 'u-g2',
      fullName: 'Promoted Student',
      email: 'promoted@csec.astu.edu.et',
      isEmailVerified: true,
      roles: ['GUEST', 'STUDENT'],
    };
    vi.spyOn(authService, 'getSession').mockResolvedValue({
      authenticated: true,
      accessToken: 'refreshed-token',
      user: mockUser,
    });

    const store = configureStore({
      reducer: { auth: authReducer },
      preloadedState: {
        auth: {
          ...initialTestState,
          activeRole: 'GUEST',
        },
      },
    });

    await store.dispatch(fetchCurrentUser());
    expect(store.getState().auth.activeRole).toBe('STUDENT');
  });

  it('auto-promotes stored GUEST activeRole to STUDENT on login when STUDENT is present in user.roles', async () => {
    const mockUser = {
      id: 'u-g3',
      fullName: 'Admitted Guest',
      email: 'admitted@csec.astu.edu.et',
      isEmailVerified: true,
      roles: ['GUEST', 'STUDENT'],
    };
    vi.spyOn(authService, 'login').mockResolvedValue({
      user: mockUser,
      tokens: { accessToken: 'login-token' },
    });

    const store = configureStore({
      reducer: { auth: authReducer },
      preloadedState: {
        auth: {
          ...initialTestState,
          activeRole: 'GUEST',
        },
      },
    });

    await store.dispatch(login({ email: 'admitted@csec.astu.edu.et', password: 'secret' }));
    expect(store.getState().auth.activeRole).toBe('STUDENT');
  });

  it('auto-promotes stored GUEST activeRole to DIVISION_ADMIN or INSTRUCTOR on session refresh and login', async () => {
    const divAdminUser = {
      id: 'u-g-div',
      fullName: 'Promoted Div Admin',
      email: 'div.promoted@csec.astu.edu.et',
      isEmailVerified: true,
      roles: ['GUEST', 'DIVISION_ADMIN'],
    };
    vi.spyOn(authService, 'getSession').mockResolvedValue({
      authenticated: true,
      accessToken: 'refreshed-div-token',
      user: divAdminUser,
    });

    const refreshStore = configureStore({
      reducer: { auth: authReducer },
      preloadedState: {
        auth: {
          ...initialTestState,
          activeRole: 'GUEST',
        },
      },
    });

    await refreshStore.dispatch(fetchCurrentUser());
    expect(refreshStore.getState().auth.activeRole).toBe('DIVISION_ADMIN');

    const instructorUser = {
      id: 'u-g-inst',
      fullName: 'Promoted Instructor',
      email: 'inst.promoted@csec.astu.edu.et',
      isEmailVerified: true,
      roles: ['GUEST', 'INSTRUCTOR'],
    };
    vi.spyOn(authService, 'login').mockResolvedValue({
      user: instructorUser,
      tokens: { accessToken: 'login-inst-token' },
    });

    const loginStore = configureStore({
      reducer: { auth: authReducer },
      preloadedState: {
        auth: {
          ...initialTestState,
          activeRole: 'GUEST',
        },
      },
    });

    await loginStore.dispatch(login({ email: 'inst.promoted@csec.astu.edu.et', password: 'secret' }));
    expect(loginStore.getState().auth.activeRole).toBe('INSTRUCTOR');
  });

  it('validates stored activeRole against user.roles (resets invalid role, preserves valid non-GUEST role)', async () => {
    const guestOnlyUser = {
      id: 'u-g4',
      fullName: 'Guest User',
      email: 'guest@csec.astu.edu.et',
      isEmailVerified: true,
      roles: ['GUEST'],
    };
    vi.spyOn(authService, 'getSession').mockResolvedValue({
      authenticated: true,
      accessToken: 'guest-token',
      user: guestOnlyUser,
    });

    const invalidRoleStore = configureStore({
      reducer: { auth: authReducer },
      preloadedState: {
        auth: {
          ...initialTestState,
          activeRole: 'INSTRUCTOR',
        },
      },
    });

    await invalidRoleStore.dispatch(fetchCurrentUser());
    expect(invalidRoleStore.getState().auth.activeRole).toBe('GUEST');

    const instructorStudentUser = {
      id: 'u-i1',
      fullName: 'Instructor User',
      email: 'instructor@csec.astu.edu.et',
      isEmailVerified: true,
      roles: ['INSTRUCTOR', 'STUDENT'],
    };
    vi.spyOn(authService, 'getSession').mockResolvedValue({
      authenticated: true,
      accessToken: 'inst-token',
      user: instructorStudentUser,
    });

    const validRoleStore = configureStore({
      reducer: { auth: authReducer },
      preloadedState: {
        auth: {
          ...initialTestState,
          activeRole: 'INSTRUCTOR',
        },
      },
    });

    await validRoleStore.dispatch(fetchCurrentUser());
    expect(validRoleStore.getState().auth.activeRole).toBe('INSTRUCTOR');
  });

  it('allows multi-role STUDENT+GUEST user to explicitly switch activeRole to GUEST', () => {
    const store = configureStore({
      reducer: { auth: authReducer },
      preloadedState: {
        auth: {
          ...initialTestState,
          user: {
            id: 'u-multi',
            fullName: 'Multi Role',
            email: 'multi@csec.astu.edu.et',
            isEmailVerified: true,
            roles: ['GUEST', 'STUDENT'],
          },
          isAuthenticated: true,
          activeRole: 'STUDENT',
        },
      },
    });

    store.dispatch(setActiveRole('GUEST'));
    expect(store.getState().auth.activeRole).toBe('GUEST');
  });

  it('sets activeRole to GUEST on register even if roles array is omitted and only roleAssignments is returned', async () => {
    const registeredUser: any = {
      id: 'u-reg-1',
      fullName: 'New Guest',
      email: 'newguest@astu.edu.et',
      isEmailVerified: false,
      roleAssignments: [{ role: 'GUEST', scopeType: 'GLOBAL', scopeId: null }],
    };
    vi.spyOn(authService, 'register').mockResolvedValue({
      user: registeredUser,
      tokens: { accessToken: 'reg-access-token' },
    } as any);

    const store = configureStore({ reducer: { auth: authReducer } });
    await store.dispatch(
      register({ fullName: 'New Guest', email: 'newguest@astu.edu.et', password: 'Password123!' })
    );

    expect(store.getState().auth.isAuthenticated).toBe(true);
    expect(store.getState().auth.activeRole).toBe('GUEST');
    expect(store.getState().auth.user?.roles).toEqual(['GUEST']);
  });
});

