import apiClient from './client';
import type {
  User,
  DailyTree,
  WeekData,
  Session,
  CompleteSessionResponse,
  Group,
  GroupDetails,
  GroupStats,
  GroupMemberStatus,
  GroupCalendarDay,
  LeaderboardEntry,
  GroupLeaderboardEntry,
  LeaderboardScope,
  Paged,
  StatsSummary,
  StreakData,
  WeekStats,
  UserPreferences,
  SessionVariant,
  MyIsland,
  VisitIsland,
  IslandBoardEntry,
  IslandLayout,
  ItemId,
} from '../types';

// ── Auth ──────────────────────────────────────────────────────────────────────
export const authApi = {
  me: () => apiClient.get<User>('/auth/me').then(r => r.data),
  login: (email: string, password: string) =>
    apiClient.post<{ user: User }>('/auth/login', { email, password }).then(r => r.data),
  signup: (payload: { name: string; email: string; password: string; utcOffset: number }) =>
    apiClient.post<{ user: User }>('/auth/signup', payload).then(r => r.data),
  logout: () => apiClient.post('/auth/logout'),
  refresh: () => apiClient.post<{ user: User }>('/auth/refresh').then(r => r.data),
  updateProfile: (data: { name?: string; isPrivate?: boolean; utcOffset?: number; default_variant?: SessionVariant; avatarUrl?: string | null }) =>
    apiClient.patch<User>('/auth/profile', data).then(r => r.data),
  uploadAvatar: (file: File) => {
    const form = new FormData();
    form.append('avatar', file);
    return apiClient
      .post<{ status: string; data: { avatar_url: string } }>('/auth/avatar', form)
      .then(r => r.data.data.avatar_url);
  },
};

// ── Preferences ───────────────────────────────────────────────────────────────
export const preferencesApi = {
  get: () => apiClient.get<UserPreferences>('/user/preferences').then(r => r.data),
  update: (data: Partial<Pick<UserPreferences, 'selectedVariant' | 'alwaysUseVariant' | 'lastTaskText'>>) =>
    apiClient.patch<{ ok: boolean }>('/user/preferences', data).then(r => r.data),
};

// ── Trees & calendar ─────────────────────────────────────────────────────────
export const treeApi = {
  today: () => apiClient.get<DailyTree>('/trees/today').then(r => r.data),
  calendar: (month?: number, year?: number) =>
    apiClient
      .get<{ trees: DailyTree[] }>('/trees/calendar', { params: month && year ? { month, year } : year ? { year } : {} })
      .then(r => r.data.trees),
  week: (weekId: string) => apiClient.get<WeekData>(`/trees/week/${weekId}`).then(r => r.data),
};

// ── Sessions ──────────────────────────────────────────────────────────────────
export const sessionApi = {
  start: (body: { variant: SessionVariant; focusMinutes: number; taskText?: string | null; clientSessionId: string; species?: string | null }) =>
    apiClient.post<{ sessionId: string; expectedEndAt: string }>('/sessions/start', body).then(r => r.data),
  complete: (sessionId: string, taskStatus: 'completed' | 'carried' | 'none') =>
    apiClient.post<CompleteSessionResponse>(`/sessions/${sessionId}/complete`, { taskStatus }).then(r => r.data),
  abandon: (sessionId: string) =>
    apiClient.post<{ message: string }>(`/sessions/${sessionId}/abandon`).then(r => r.data),
  /** startDate / endDate are local calendar days ("YYYY-MM-DD"). */
  list: (params: { startDate?: string; endDate?: string; limit?: number; offset?: number } = {}) =>
    apiClient.get<{ sessions: Session[]; total: number }>('/sessions', { params }).then(r => r.data),
};

// ── Stats ─────────────────────────────────────────────────────────────────────
export const statsApi = {
  summary: () => apiClient.get<StatsSummary>('/stats/summary').then(r => r.data),
  streak: () => apiClient.get<StreakData>('/stats/streak').then(r => r.data),
  week: () => apiClient.get<WeekStats>('/stats/week').then(r => r.data),
};

// ── Groups ────────────────────────────────────────────────────────────────────
export const groupApi = {
  list: () => apiClient.get<{ groups: Group[] }>('/groups').then(r => r.data.groups),
  create: (name: string) => apiClient.post<Group>('/groups', { name }).then(r => r.data),
  join: (inviteCode: string) =>
    apiClient.post<{ id: string; name: string; memberCount: number }>('/groups/join', { inviteCode }).then(r => r.data),
  get: (groupId: string) => apiClient.get<GroupDetails>(`/groups/${groupId}`).then(r => r.data),
  stats: (groupId: string) => apiClient.get<GroupStats>(`/groups/${groupId}/stats`).then(r => r.data),
  memberStatus: (groupId: string) =>
    apiClient.get<{ members: GroupMemberStatus[] }>(`/groups/${groupId}/members/status`).then(r => r.data.members),
  calendar: (groupId: string, month?: number, year?: number) =>
    apiClient
      .get<{ days: GroupCalendarDay[] }>(`/groups/${groupId}/calendar`, { params: month && year ? { month, year } : {} })
      .then(r => r.data.days),
  delete: (groupId: string) => apiClient.delete(`/groups/${groupId}`),
  removeMember: (groupId: string, userId: string) => apiClient.delete(`/groups/${groupId}/members/${userId}`),
};

// ── Leaderboard ───────────────────────────────────────────────────────────────
export const leaderboardApi = {
  solo: (scope: LeaderboardScope, page = 1) =>
    apiClient.get<Paged<LeaderboardEntry>>('/leaderboard/solo', { params: { scope, page, limit: 20 } }).then(r => r.data),
  groups: (scope: LeaderboardScope, page = 1) =>
    apiClient.get<Paged<GroupLeaderboardEntry>>('/leaderboard/groups', { params: { scope, page, limit: 20 } }).then(r => r.data),
};

// ── Island building ───────────────────────────────────────────────────────────
export const islandApi = {
  mine: () => apiClient.get<MyIsland>('/island/me').then(r => r.data),
  save: (layout: IslandLayout) => apiClient.put<MyIsland>('/island/me/layout', { layout }).then(r => r.data),
  buy: (item: ItemId) => apiClient.post<{ uid: string; island: MyIsland }>('/island/me/buy', { item }).then(r => r.data),
  sell: (uid: string) => apiClient.post<MyIsland>('/island/me/sell', { uid }).then(r => r.data),
  expand: () => apiClient.post<MyIsland>('/island/me/expand').then(r => r.data),
  visit: (userId: string) => apiClient.get<VisitIsland>(`/island/${encodeURIComponent(userId)}`).then(r => r.data),
  like: (userId: string, liked: boolean) =>
    (liked ? apiClient.put : apiClient.delete)<{ likesThisWeek: number; likedByMe: boolean }>(`/island/${encodeURIComponent(userId)}/like`).then(r => r.data),
  board: () => apiClient.get<{ entries: IslandBoardEntry[] }>('/island/board').then(r => r.data.entries),
};
