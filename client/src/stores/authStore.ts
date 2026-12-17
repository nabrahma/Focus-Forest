import { create } from 'zustand';
import toast from 'react-hot-toast';
import apiClient, { installDevAdapter, installGuestAdapter, switchToRealApi } from '../api/client';
import { isGuest, markHadAccount, saveGuestIntoAccount, setGuestFlag } from '../lib/guest';
import { isDevMode, setDevModeFlag } from '../dev/devMode';
import { queryClient } from '../lib/queryClient';
import { useSessionStore } from './sessionStore';
import { resetStory } from '../story/save';

/** This device's IANA time zone ("Europe/Paris"), if the browser knows it. */
const browserZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
};

/** The last account signed in on this device, so the app still opens offline. */
const LAST_USER = 'ff-last-user';
function rememberUser(u: User | null) {
  try {
    if (u) localStorage.setItem(LAST_USER, JSON.stringify(u));
    else localStorage.removeItem(LAST_USER);
  } catch {
    /* storage blocked */
  }
}
function lastUser(): User | null {
  try {
    return JSON.parse(localStorage.getItem(LAST_USER) ?? 'null') as User | null;
  } catch {
    return null;
  }
}
import type { User } from '../types';

interface AuthState {
  user: User | null;
  isLoading: boolean;
  isInitialized: boolean;
  checkAuth: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Delete the account (or the guest island) and forget it on this device. */
  deleteAccount: () => Promise<void>;
  signup: (email: string, password: string, name: string) => Promise<void>;
  updateProfile: (data: { name?: string; avatarUrl?: string | null; isPrivate?: boolean; utcOffset?: number; default_variant?: string }) => Promise<void>;
  uploadAvatar: (file: File) => Promise<string>;
  /** Dev mode: sign in as the demo user against the in-browser mock API. */
  enterDevMode: () => Promise<void>;
  /** Start without an account: an island in this browser, saved into an account later. */
  enterGuest: () => Promise<void>;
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
      rememberUser(response.data);
      if (!isGuest() && !isDevMode()) markHadAccount();

      // Keep the stored UTC offset in step with the browser. The daily tree
      // rolls over at the user's local midnight, so a stale offset (OAuth and
      // phone sign-ups are created at 0, and people travel or cross a DST
      // boundary) resets their tree at the wrong hour.
      const browserOffset = new Date().getTimezoneOffset() * -1;
      if (response.data.utcOffset !== browserOffset) {
        try {
          const updated = await apiClient.patch<User>('/auth/profile', {
            utcOffset: browserOffset,
            timeZone: browserZone(),
          });
          set({ user: updated.data });
        } catch (err) {
          console.error('Could not sync timezone offset', err);
        }
      }
    } catch (error: any) {
      // No response at all means offline, not signed out: carry on as the
      // last person signed in here, so a session can still be focused (it
      // syncs later). A 401 is normal — just means not logged in.
      const offline = !error?.response;
      const last = offline ? lastUser() : null;
      set({ 
        user: last, 
        isLoading: false,
        isInitialized: true 
      });
    }
  },

  login: async (email: string, password: string) => {
    const guest = isGuest();
    if (guest) switchToRealApi();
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
      rememberUser(response.data.user);
      markHadAccount();
      // signing in from a guest island: bring along what's recent enough
      if (guest) await saveGuestIntoAccount(response.data.user.id).catch(() => undefined);
    } catch (error) {
      if (guest) installGuestAdapter();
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
    rememberUser(null);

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
    
    if (isGuest()) {
      // Leaving the guest island: it stays in this browser for next time.
      setGuestFlag(false);
      window.location.assign('/login');
      return;
    }
    if (isDevMode()) {
      // Leaving dev mode: reload so requests go to the real API again.
      setDevModeFlag(false);
      window.location.assign('/login');
      return;
    }
    if (wasLoggedIn) toast('Logged out');
  },

  signup: async (email: string, password: string, name: string) => {
    const guest = isGuest();
    if (guest) switchToRealApi();
    try {
      const utcOffset = new Date().getTimezoneOffset() * -1;
      const response = await apiClient.post<{ user: User }>('/auth/signup', {
        email,
        password,
        name,
        utcOffset,
        timeZone: browserZone(),
        over13: true, // the form won't submit without the box ticked
      });

      set({ 
        user: response.data.user,
        isLoading: false,
        isInitialized: true 
      });
      rememberUser(response.data.user);
      
      markHadAccount();
      // "Save your island": the guest's sessions, story and builds move in
      if (guest) {
        const { sessions } = await saveGuestIntoAccount(response.data.user.id).catch(() => ({ sessions: 0 }));
        queryClient.clear();
        if (sessions) toast.success(`Island saved: ${sessions} session${sessions === 1 ? '' : 's'} moved into your account`);
      }
    } catch (error) {
      if (guest) installGuestAdapter();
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

  deleteAccount: async () => {
    const guest = isGuest();
    const id = get().user?.id;
    if (!guest) await apiClient.delete('/auth/account', { data: { confirm: 'DELETE' } });
    else await import('../dev/mockBackend').then(m => m.clearGuest());
    if (id) resetStory(id);
    rememberUser(null);
    try {
      localStorage.removeItem('ff-outbox');
    } catch {
      /* storage blocked */
    }
    queryClient.clear();
    useSessionStore.getState().resetLoop();
    useSessionStore.getState().set({ carryForwardTask: null, lastResult: null, parked: [] });
    set({ user: null });
    // a guest starts again on a fresh island; an account goes back to sign in
    if (guest) {
      setGuestFlag(false);
      window.location.assign('/');
    } else window.location.assign('/login');
  },

  enterGuest: async () => {
    setGuestFlag(true);
    installGuestAdapter();
    queryClient.clear();
    set({ user: null, isInitialized: false, isLoading: true });
    await get().checkAuth();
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
