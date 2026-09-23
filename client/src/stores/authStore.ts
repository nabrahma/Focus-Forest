import { create } from 'zustand';
import toast from 'react-hot-toast';
import apiClient, { installDevAdapter } from '../api/client';
import { isDevMode, setDevModeFlag } from '../dev/devMode';
import { queryClient } from '../lib/queryClient';
import { useSessionStore } from './sessionStore';
import type { User } from '../types';

interface AuthState {
  user: User | null;
  isLoading: boolean;
  isInitialized: boolean;
  checkAuth: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  signup: (email: string, password: string, name: string) => Promise<void>;
  updateProfile: (data: { name?: string; avatarUrl?: string | null; isPrivate?: boolean; utcOffset?: number; default_variant?: string }) => Promise<void>;
  uploadAvatar: (file: File) => Promise<string>;
  /** Dev mode: sign in as the demo user against the in-browser mock API. */
  enterDevMode: () => Promise<void>;
  exitDevMode: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isLoading: true,
  isInitialized: false,

  checkAuth: async () => {
    const { isInitialized, user } = get();
    if (isInitialized && user) {
      return;
    }

    try {
      const response = await apiClient.get<User>('/auth/me');
      set({ 
        user: response.data, 
        isLoading: false,
        isInitialized: true 
      });

      // Keep the stored UTC offset in step with the browser. The daily tree
      // rolls over at the user's local midnight, so a stale offset (OAuth and
      // phone sign-ups are created at 0, and people travel or cross a DST
      // boundary) resets their tree at the wrong hour.
      const browserOffset = new Date().getTimezoneOffset() * -1;
      if (response.data.utcOffset !== browserOffset) {
        try {
          const updated = await apiClient.patch<User>('/auth/profile', {
            utcOffset: browserOffset,
          });
          set({ user: updated.data });
        } catch (err) {
          console.error('Could not sync timezone offset', err);
        }
      }
    } catch (error: any) {
      // 401 is normal — just means not logged in
      set({ 
        user: null, 
        isLoading: false,
        isInitialized: true 
      });
    }
  },

  login: async (email: string, password: string) => {
    try {
      // The API sets httpOnly session cookies — nothing is persisted here.
      const response = await apiClient.post<{ user: User }>('/auth/login', {
        email,
        password,
      });

      set({ 
        user: response.data.user,
        isLoading: false,
        isInitialized: true 
      });
    } catch (error) {
      console.error('   Error:', error);
      throw error; // Re-throw so LoginPage can handle it
    }
  },

  logout: async () => {
    try {
      await apiClient.post('/auth/logout');
    } catch (error) {
      console.error('❌ Logout request failed, clearing local state anyway');
    }
    
    const wasLoggedIn = !!get().user;

    // Always clear local state, even if API call fails — including the cached
    // forest and any in-flight timer, so the next person on this browser
    // doesn't see the previous user's data.
    queryClient.clear();
    useSessionStore.getState().resetLoop();
    useSessionStore.getState().set({ carryForwardTask: null, lastResult: null });
    set({ 
      user: null, 
      isLoading: false,
      isInitialized: true
    });
    
    if (isDevMode()) {
      // Leaving dev mode: reload so requests go to the real API again.
      setDevModeFlag(false);
      window.location.assign('/login');
      return;
    }
    if (wasLoggedIn) toast('Logged out');
  },

  signup: async (email: string, password: string, name: string) => {
    try {
      const utcOffset = new Date().getTimezoneOffset() * -1;
      const response = await apiClient.post<{ user: User }>('/auth/signup', {
        email,
        password,
        name,
        utcOffset,
      });

      set({ 
        user: response.data.user,
        isLoading: false,
        isInitialized: true 
      });
      
    } catch (error) {
      console.error('❌ Signup failed');
      throw error; // Re-throw so SignupPage can handle it
    }
  },

  updateProfile: async (data: { name?: string; avatarUrl?: string | null; isPrivate?: boolean; utcOffset?: number; default_variant?: string }) => {
    const response = await apiClient.patch<User>('/auth/profile', data);
    set({ user: response.data });
    toast.success('Profile updated');
  },

  uploadAvatar: async (file: File) => {
    const formData = new FormData();
    formData.append('avatar', file);

    const response = await apiClient.post<{ status: string, data: { avatar_url: string } }>('/auth/avatar', formData);
    
    set((state) => ({
      user: state.user ? { ...state.user, avatarUrl: response.data.data.avatar_url } : null
    }));

    return response.data.data.avatar_url;
  },

  enterDevMode: async () => {
    setDevModeFlag(true);
    installDevAdapter();
    const { setDevAuthed } = await import('../dev/mockBackend');
    setDevAuthed(true);
    queryClient.clear();
    set({ user: null, isInitialized: false, isLoading: true });
    await get().checkAuth();
  },

  exitDevMode: () => {
    setDevModeFlag(false);
    queryClient.clear();
    useSessionStore.getState().resetLoop();
    useSessionStore.getState().set({ carryForwardTask: null, lastResult: null });
    // A full reload drops the mock adapter and returns to the real API.
    window.location.assign('/login');
  },
}));
