import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { groupApi, islandApi, leaderboardApi, preferencesApi, sessionApi, statsApi, treeApi } from '../api';
import type { LeaderboardScope } from '../types';

// Query keys are grouped by resource so a completed session can invalidate
// ['trees'], ['stats'] and ['sessions'] in one go.

export function useTreeToday() {
  return useQuery({ queryKey: ['trees', 'today'], queryFn: treeApi.today, staleTime: 30_000, refetchInterval: 60_000 });
}

export function useTreeCalendar(month?: number, year?: number) {
  return useQuery({
    queryKey: ['trees', 'calendar', year ?? 'all', month ?? 'all'],
    queryFn: () => treeApi.calendar(month, year),
    staleTime: 5 * 60_000,
  });
}

export function useWeek(weekId: string | null) {
  return useQuery({
    queryKey: ['trees', 'week', weekId],
    queryFn: () => treeApi.week(weekId!),
    enabled: !!weekId,
    staleTime: 60_000,
  });
}

export function useSessions(params: { startDate?: string; endDate?: string; limit?: number } = {}, enabled = true) {
  return useQuery({
    queryKey: ['sessions', params],
    queryFn: () => sessionApi.list(params),
    staleTime: 60_000,
    enabled,
  });
}

/** Paged session history for the log table. */
export function useSessionHistory(pageSize = 15) {
  return useInfiniteQuery({
    queryKey: ['sessions', 'history', pageSize],
    queryFn: ({ pageParam }) => sessionApi.list({ limit: pageSize, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.sessions.length, 0);
      return loaded < last.total ? loaded : undefined;
    },
    staleTime: 60_000,
  });
}

export function useStatsSummary() {
  return useQuery({ queryKey: ['stats', 'summary'], queryFn: statsApi.summary, staleTime: 60_000 });
}

export function useStreak() {
  return useQuery({ queryKey: ['stats', 'streak'], queryFn: statsApi.streak, staleTime: 30_000 });
}

export function useWeekStats() {
  return useQuery({ queryKey: ['stats', 'week'], queryFn: statsApi.week, staleTime: 60_000 });
}

export function useUserPreferences() {
  return useQuery({ queryKey: ['user', 'preferences'], queryFn: preferencesApi.get, staleTime: 5 * 60_000 });
}

// ── Leaderboard ───────────────────────────────────────────────────────────────
/** Keepers focusing right now, refreshed every minute while you focus. */
export function useLiveKeepers(on: boolean) {
  return useQuery({ queryKey: ['stats', 'live'], queryFn: statsApi.live, enabled: on, refetchInterval: on ? 60_000 : false, staleTime: 30_000 });
}

export function useLeague() {
  return useQuery({ queryKey: ['leaderboard', 'league'], queryFn: leaderboardApi.league, staleTime: 60_000 });
}

export function useSoloLeaderboard(scope: LeaderboardScope) {
  return useInfiniteQuery({
    queryKey: ['leaderboard', 'solo', scope],
    queryFn: ({ pageParam }) => leaderboardApi.solo(scope, pageParam),
    placeholderData: keepPreviousData,
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (pages.length * last.limit < last.total ? pages.length + 1 : undefined),
    staleTime: 60_000,
  });
}

export function useGroupLeaderboard(scope: LeaderboardScope) {
  return useInfiniteQuery({
    queryKey: ['leaderboard', 'groups', scope],
    queryFn: ({ pageParam }) => leaderboardApi.groups(scope, pageParam),
    placeholderData: keepPreviousData,
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (pages.length * last.limit < last.total ? pages.length + 1 : undefined),
    staleTime: 60_000,
  });
}

// ── Groups ────────────────────────────────────────────────────────────────────
export function useGroups() {
  return useQuery({ queryKey: ['groups'], queryFn: groupApi.list, staleTime: 30_000 });
}

export function useGroupDetails(groupId: string | null) {
  return useQuery({ queryKey: ['group', groupId], queryFn: () => groupApi.get(groupId!), enabled: !!groupId, staleTime: 30_000 });
}

export function useGroupStats(groupId: string | null) {
  return useQuery({ queryKey: ['group', groupId, 'stats'], queryFn: () => groupApi.stats(groupId!), enabled: !!groupId, staleTime: 60_000 });
}

export function useGroupMemberStatus(groupId: string | null) {
  return useQuery({
    queryKey: ['group', groupId, 'status'],
    queryFn: () => groupApi.memberStatus(groupId!),
    enabled: !!groupId,
    staleTime: 20_000,
    refetchInterval: 30_000, // live "in a focus session" indicators
  });
}

export function useGroupCalendar(groupId: string | null, month?: number, year?: number) {
  return useQuery({
    queryKey: ['group', groupId, 'calendar', year, month],
    queryFn: () => groupApi.calendar(groupId!, month, year),
    enabled: !!groupId,
    staleTime: 60_000,
  });
}

// ── Island building ──
export function useMyIsland() {
  return useQuery({ queryKey: ['island', 'me'], queryFn: islandApi.mine, staleTime: 30_000 });
}

export function useVisitIsland(userId: string | null) {
  return useQuery({ queryKey: ['island', 'visit', userId], queryFn: () => islandApi.visit(userId!), enabled: !!userId, staleTime: 60_000 });
}

export function useIslandBoard() {
  return useQuery({ queryKey: ['island', 'board'], queryFn: islandApi.board, staleTime: 60_000 });
}
