import { createSlice, PayloadAction, createAsyncThunk } from '@reduxjs/toolkit';
import { authService } from '../../services/auth.service';
import { setAccessToken, getAccessToken } from '../../api/client';
import type { User } from '../../types';

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  loading: boolean;
  error: string | null;
  activeRole: string | null;
  isInitializing: boolean;
}

const getStorageItem = (key: string): string | null => {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  return null;
};

const setStorageItem = (key: string, val: string): void => {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.setItem(key, val);
    } catch {}
  }
};

const removeStorageItem = (key: string): void => {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.removeItem(key);
    } catch {}
  }
};

const activeRole = getStorageItem('activeRole');

// Access token lives in memory only (ADR-0012); page reloads re-hydrate via httpOnly refresh cookie
const initialState: AuthState = {
  user: null,
  token: null,
  isAuthenticated: false,
  loading: false,
  error: null,
  activeRole,
  isInitializing: true,
};

const ROLE_PRIORITY = ['SUPER_ADMIN', 'SUPER ADMIN', 'ADMIN', 'DIVISION_ADMIN', 'INSTRUCTOR', 'STUDENT', 'GUEST'];

const getHighestRole = (roles: string[] = []): string | null => {
  const normalized = roles.map((r) => r.toUpperCase());
  return ROLE_PRIORITY.find((p) => normalized.includes(p)) || roles[0] || null;
};

/**
 * Validates activeRole against user.roles and auto-promotes a stored GUEST
 * activeRole once a higher portal role (e.g. STUDENT, INSTRUCTOR, DIVISION_ADMIN,
 * SUPER_ADMIN) is present in user.roles.
 */
const resolveActiveRole = (currentActiveRole: string | null, roles: string[] = []): string | null => {
  const normalizedRoles = roles.map((r) => r.toUpperCase());
  if (normalizedRoles.length === 0) return null;

  const current = currentActiveRole ? currentActiveRole.toUpperCase() : null;
  if (!current || !normalizedRoles.includes(current)) {
    return getHighestRole(normalizedRoles);
  }

  if (current === 'GUEST') {
    const highest = getHighestRole(normalizedRoles);
    if (highest && highest !== 'GUEST') {
      return highest;
    }
  }

  return current;
};

const deriveUserRoles = (user: any): string[] => {
  if (Array.isArray(user?.roles) && user.roles.length > 0) {
    return user.roles;
  }
  if (Array.isArray(user?.roleAssignments) && user.roleAssignments.length > 0) {
    return Array.from(
      new Set(
        user.roleAssignments
          .map((a: any) => a?.role)
          .filter((r: unknown): r is string => typeof r === 'string' && r.length > 0)
      )
    );
  }
  return [];
};

const normalizeUserWithRoles = (user: any): User => {
  const roles = deriveUserRoles(user);
  return roles.length > 0 ? { ...user, roles } : user;
};

const syncActiveRole = (state: AuthState, roles: string[] = []): void => {
  const resolved = resolveActiveRole(state.activeRole, roles);
  state.activeRole = resolved;
  if (resolved) {
    setStorageItem('activeRole', resolved);
  } else {
    removeStorageItem('activeRole');
  }
};

export const login = createAsyncThunk(
  'auth/login',
  async (credentials: { email: string; password: string }, { rejectWithValue }) => {
    try {
      const response = await authService.login(credentials);
      return response;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Login failed');
    }
  }
);

export const register = createAsyncThunk(
  'auth/register',
  async (userData: any, { rejectWithValue }) => {
    try {
      const response = await authService.register(userData);
      return response;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Registration failed');
    }
  }
);

export const fetchCurrentUser = createAsyncThunk(
  'auth/fetchCurrentUser',
  async (_, { rejectWithValue }) => {
    try {
      const existingToken = getAccessToken();
      if (existingToken) {
        const user = await authService.getCurrentUser();
        return { user, accessToken: existingToken };
      }

      const session = await authService.getSession();
      if (session?.authenticated && session.user && session.accessToken) {
        setAccessToken(session.accessToken);
        return { user: session.user, accessToken: session.accessToken };
      }

      return { user: null, accessToken: null };
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Session expired');
    }
  }
);

export const logout = createAsyncThunk('auth/logout', async () => {
  await authService.logout();
});

export const updateProfile = createAsyncThunk(
  'auth/updateProfile',
  async (
    payload: Partial<Pick<User, 'fullName' | 'email' | 'universityId' | 'department' | 'telegramUsername'>>,
    { rejectWithValue }
  ) => {
    try {
      const updatedUser = await authService.updateProfile(payload);
      return updatedUser;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update profile');
    }
  }
);

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setActiveRole: (state, action: PayloadAction<string>) => {
      const roleUpper = action.payload.toUpperCase();
      const userRoles = (state.user?.roles || []).map((r) => r.toUpperCase());
      if (userRoles.length > 0 && !userRoles.includes(roleUpper)) {
        return;
      }
      state.activeRole = roleUpper;
      setStorageItem('activeRole', roleUpper);
    },
    clearError: (state) => {
      state.error = null;
    },
    setToken: (state, action: PayloadAction<string>) => {
      state.token = action.payload;
      state.isAuthenticated = true;
      setAccessToken(action.payload);
    },
  },
  extraReducers: (builder) => {
    builder
      // Login
      .addCase(login.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        state.loading = false;
        const payload: any = action.payload || {};
        const accessToken = payload.accessToken || payload.tokens?.accessToken || payload.data?.accessToken || payload.data?.tokens?.accessToken;
        const user = payload.user || payload.data?.user;

        if (accessToken && user) {
          const normalizedUser = normalizeUserWithRoles(user);
          state.isAuthenticated = true;
          state.user = normalizedUser;
          state.token = accessToken;
          setAccessToken(accessToken);
          syncActiveRole(state, normalizedUser.roles);
        }
      })
      .addCase(login.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // Register
      .addCase(register.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(register.fulfilled, (state, action) => {
        state.loading = false;
        const payload: any = action.payload || {};
        const accessToken = payload.accessToken || payload.tokens?.accessToken || payload.data?.accessToken || payload.data?.tokens?.accessToken;
        const user = payload.user || payload.data?.user;

        if (accessToken && user) {
          const normalizedUser = normalizeUserWithRoles(user);
          state.isAuthenticated = true;
          state.user = normalizedUser;
          state.token = accessToken;
          setAccessToken(accessToken);
          syncActiveRole(state, normalizedUser.roles);
        }
      })
      .addCase(register.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      // Fetch Current User
      .addCase(fetchCurrentUser.pending, (state) => {
        state.isInitializing = true;
      })
      .addCase(fetchCurrentUser.fulfilled, (state, action) => {
        state.isInitializing = false;
        const { user, accessToken } = action.payload || {};
        if (user) {
          const normalizedUser = normalizeUserWithRoles(user);
          state.user = normalizedUser;
          state.token = accessToken || state.token;
          state.isAuthenticated = true;
          syncActiveRole(state, normalizedUser.roles);
        } else {
          state.isAuthenticated = false;
          state.user = null;
          state.token = null;
          state.activeRole = null;
          setAccessToken(null);
          removeStorageItem('activeRole');
        }
      })
      .addCase(fetchCurrentUser.rejected, (state) => {
        state.isInitializing = false;
        state.isAuthenticated = false;
        state.user = null;
        state.token = null;
        setAccessToken(null);
        removeStorageItem('activeRole');
      })
      // Logout
      .addCase(logout.fulfilled, (state) => {
        state.user = null;
        state.token = null;
        state.isAuthenticated = false;
        state.activeRole = null;
        state.isInitializing = false;
        setAccessToken(null);
        removeStorageItem('activeRole');
      })
      // Update Profile
      .addCase(updateProfile.fulfilled, (state, action) => {
        if (action.payload) {
          state.user = action.payload;
        }
      });
  },
});

export const { setActiveRole, clearError, setToken } = authSlice.actions;
export default authSlice.reducer;
