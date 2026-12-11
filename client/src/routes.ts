import { lazy, type ComponentType } from 'react';
import { queryClient } from './lib/queryClient';
import { groupApi, leaderboardApi, sessionApi, statsApi, treeApi } from './api';
import { isoWeekId, todayStr } from './lib/forest';

/**
 * One table of page chunks, shared by the router and by prefetching: hovering
 * a link loads that page's code and data before the click lands, so
 * navigation feels instant instead of showing a loader.
 */

type Loader = () => Promise<{ default: ComponentType }>;

const RELOAD_KEY = 'ff-chunk-reload';

/**
 * lazy() with one recovery step: after a deploy the old chunk names 404, so a
 * failed import reloads the page once to pick up the new build.
 */
function lazyPage(load: Loader) {
  return lazy(() =>
    load()
      .then(mod => {
        sessionStorage.removeItem(RELOAD_KEY);
        return mod;
      })
      .catch(err => {
        if (!sessionStorage.getItem(RELOAD_KEY)) {
          sessionStorage.setItem(RELOAD_KEY, '1');
          window.location.reload();
          return new Promise<never>(() => undefined);
        }
        throw err;
      })
  );
}

const loaders = {
  login: () => import('./pages/LoginPage'),
  signup: () => import('./pages/SignupPage'),
  authCallback: () => import('./pages/AuthCallbackPage'),
  home: () => import('./pages/HomePage'),
  overview: () => import('./pages/OverviewPage'),
  calendar: () => import('./pages/CalendarPage'),
  groups: () => import('./pages/GroupsPage'),
  join: () => import('./pages/JoinGroupPage'),
  leaderboard: () => import('./pages/LeaderboardPage'),
  profile: () => import('./pages/ProfilePage'),
  zen: () => import('./pages/ZenModePage'),
  notFound: () => import('./pages/NotFoundPage'),
} satisfies Record<string, Loader>;

export const Pages = {
  Login: lazyPage(loaders.login),
  Signup: lazyPage(loaders.signup),
  AuthCallback: lazyPage(loaders.authCallback),
  Home: lazyPage(loaders.home),
  Overview: lazyPage(loaders.overview),
  Calendar: lazyPage(loaders.calendar),
  Groups: lazyPage(loaders.groups),
  Join: lazyPage(loaders.join),
  Leaderboard: lazyPage(loaders.leaderboard),
  Profile: lazyPage(loaders.profile),
  Zen: lazyPage(loaders.zen),
  NotFound: lazyPage(loaders.notFound),
};

const PATH_LOADERS: Record<string, Loader> = {
  '/login': loaders.login,
  '/signup': loaders.signup,
  '/dashboard': loaders.home,
  '/stats': loaders.overview,
  '/calendar': loaders.calendar,
  '/groups': loaders.groups,
  '/leaderboard': loaders.leaderboard,
  '/profile': loaders.profile,
  '/zen': loaders.zen,
};

// Same keys and fetchers as hooks/useForestData, so a prefetch fills the exact
// cache entry the page reads.
const fresh = { staleTime: 30_000 };
// A prefetch only warms the first page; the page's own hook pages onward.
const firstPageOnly = () => undefined;
const PATH_DATA: Record<string, () => void> = {
  '/dashboard': () => {
    queryClient.prefetchQuery({ queryKey: ['trees', 'today'], queryFn: treeApi.today, ...fresh });
    queryClient.prefetchQuery({ queryKey: ['trees', 'week', isoWeekId(todayStr())], queryFn: () => treeApi.week(isoWeekId(todayStr())), ...fresh });
  },
  '/stats': () => {
    queryClient.prefetchQuery({ queryKey: ['stats', 'summary'], queryFn: statsApi.summary, ...fresh });
    queryClient.prefetchQuery({ queryKey: ['stats', 'week'], queryFn: statsApi.week, ...fresh });
    queryClient.prefetchInfiniteQuery({
      queryKey: ['sessions', 'history', 20],
      queryFn: ({ pageParam }) => sessionApi.list({ limit: 20, offset: pageParam as number }),
      initialPageParam: 0,
      getNextPageParam: firstPageOnly,
      ...fresh,
    });
  },
  '/calendar': () => {
    queryClient.prefetchQuery({ queryKey: ['trees', 'calendar', 'all', 'all'], queryFn: () => treeApi.calendar(), staleTime: 5 * 60_000 });
    queryClient.prefetchQuery({ queryKey: ['groups'], queryFn: groupApi.list, ...fresh });
  },
  '/groups': () => {
    queryClient.prefetchQuery({ queryKey: ['groups'], queryFn: groupApi.list, ...fresh });
  },
  '/leaderboard': () => {
    queryClient.prefetchInfiniteQuery({
      queryKey: ['leaderboard', 'solo', 'global'],
      queryFn: ({ pageParam }) => leaderboardApi.solo('global', pageParam as number),
      initialPageParam: 1,
      getNextPageParam: firstPageOnly,
      ...fresh,
    });
  },
  '/profile': () => {
    queryClient.prefetchQuery({ queryKey: ['trees', 'calendar', 'all', 'all'], queryFn: () => treeApi.calendar(), staleTime: 5 * 60_000 });
    queryClient.prefetchQuery({ queryKey: ['stats', 'summary'], queryFn: statsApi.summary, ...fresh });
  },
};

/** Warm a page's code and data — call on hover, focus or touch of a link. */
export function preloadRoute(to: string, withData = true) {
  const path = to.split('?')[0];
  PATH_LOADERS[path]?.().catch(() => undefined);
  if (withData) PATH_DATA[path]?.();
}

/** After the first screen settles, fetch the other page chunks in the background. */
export function preloadAllPages() {
  const run = () => Object.values(PATH_LOADERS).forEach(load => load().catch(() => undefined));
  if ('requestIdleCallback' in window) (window as Window & { requestIdleCallback: (cb: () => void) => void }).requestIdleCallback(run);
  else setTimeout(run, 1500);
}
