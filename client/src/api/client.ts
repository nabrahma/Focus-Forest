import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import toast from 'react-hot-toast';
import { useAuthStore } from '../stores/authStore';
import { DEV_MODE_AVAILABLE, isDevMode } from '../dev/devMode';
import { isGuest } from '../lib/guest';

// PRD 3.1: the session lives in an httpOnly cookie set by the API, never in
// localStorage. The client reaches the API same-origin in every environment
// (Vite proxy in dev, the Express monolith / Vercel rewrite in production), so
// `withCredentials` is all that is needed to carry it.
const apiClient = axios.create({
  // Same-origin by default; the env var only matters for a split deployment.
  // (It used to be the only source, so a build without .env.production sent
  // every request to "/auth/me" instead of "/api/v1/auth/me".)
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  withCredentials: true,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Dev mode: answer every request from the in-browser mock backend instead of
 * the network. The mock is loaded lazily so it never ships in the main chunk.
 */
const realAdapter = apiClient.defaults.adapter;

export function installDevAdapter() {
  if (!DEV_MODE_AVAILABLE) return;
  apiClient.defaults.adapter = async config => {
    const { devAdapter } = await import('../dev/mockBackend');
    return devAdapter(config);
  };
}

/**
 * A guest (no account yet): the same in-browser backend in its "guest"
 * flavour — available in every build, nothing leaves the browser.
 */
export function installGuestAdapter() {
  apiClient.defaults.adapter = async config => {
    const { devAdapter, selectGuestBackend } = await import('../dev/mockBackend');
    selectGuestBackend();
    return devAdapter(config);
  };
}

/** Back to the real API (a guest making or signing in to an account). */
export function switchToRealApi() {
  apiClient.defaults.adapter = realAdapter;
}

if (isDevMode()) installDevAdapter();
else if (isGuest()) installGuestAdapter();

apiClient.interceptors.request.use(
  (config) => {
    // Let the browser auto-set Content-Type (with boundary) for FormData
    if (config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }
    return config;
  },
  (error) => {
    console.error('❌ Request Error:', error);
    return Promise.reject(error);
  }
);

/**
 * Requests that must never trigger a refresh-and-retry: they either establish
 * the session themselves or are the refresh call (retrying that would loop).
 */
function skipsRefresh(url: string): boolean {
  return (
    url.includes('/auth/login') ||
    url.includes('/auth/signup') ||
    url.includes('/auth/logout') ||
    url.includes('/auth/refresh')
  );
}

/**
 * /auth/me may retry after a refresh, but a 401 from it is the normal
 * "not signed in" answer during the boot check — it must not raise a toast or
 * force a logout of its own.
 */
function isBootCheck(url: string): boolean {
  return url.includes('/auth/me');
}

// Single in-flight refresh shared by every request that 401s at the same time.
let refreshPromise: Promise<void> | null = null;

function refreshSession(): Promise<void> {
  if (!refreshPromise) {
    refreshPromise = apiClient
      .post('/auth/refresh')
      .then(() => undefined)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined;
    const requestUrl = config?.url || '';
    const status = error.response?.status;

    // A 401 from the boot check or from the refresh attempt that follows it is
    // just "nobody is signed in" — not worth a console error on every visit.
    const isExpected401 =
      status === 401 && (isBootCheck(requestUrl) || requestUrl.includes('/auth/refresh'));
    if (!isExpected401) {
      console.error('❌ API Error:', {
        url: requestUrl,
        status: status,
        data: error.response?.data,
      });
    }

    if (status === 401 && config && !config._retried && !skipsRefresh(requestUrl)) {
      // The access token cookie lasts an hour. Spend the refresh token before
      // dropping the user back on the login screen mid-session. This has to
      // cover /auth/me too — that is the request that runs on every page load
      // with an hour-old cookie.
      config._retried = true;
      try {
        await refreshSession();
        return apiClient(config);
      } catch {
        if (!isBootCheck(requestUrl)) {
          const authState = useAuthStore.getState();
          if (authState.user) authState.logout();
        }
        return Promise.reject(error);
      }
    }

    if (status === 500) {
      // Only show toast if NOT during the initial auth check
      if (!requestUrl.includes('/auth/me')) {
        toast.error('Server error. Try again in a moment.');
      }
    }

    // Network errors (no response from server)
    if (!error.response) {
      console.error('❌ Connection error. Check your internet.');
      toast.error('Connection error. Check your internet.');
    }

    return Promise.reject(error);
  }
);

export default apiClient;
