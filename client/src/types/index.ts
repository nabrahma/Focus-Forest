// ─────────────────────────────────────────────────────────────────────────────
// FocusForest — API types. These mirror the backend response shapes exactly.
// ─────────────────────────────────────────────────────────────────────────────

export type SessionVariant = 'sprint' | 'classic' | 'deep_work' | 'flow' | 'custom';
export type TaskStatus = 'completed' | 'carried' | 'none';
export type TreeStage = 0 | 1 | 2 | 3 | 4;
export type GlowLevel = 0 | 1 | 2 | 3 | 4;

// ── User ──────────────────────────────────────────────────────────────────────
export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  phone?: string | null;
  authProvider?: string | null;
  utcOffset: number; // minutes east of UTC, e.g. IST = +330
  isPrivate: boolean;
  default_variant?: SessionVariant | null;
  createdAt: string;
}

// ── Trees & calendar ─────────────────────────────────────────────────────────
export interface DailyTree {
  date: string; // "YYYY-MM-DD", the user's local day
  stage: number;
  glowLevel: number;
  /** Cumulative stage points for the day — only on /trees/today. */
  stageProgress?: number;
  totalSessions: number;
  sessionsWithTask: number;
  isBare: boolean;
  finalisedAt: string | null;
  /** Species picked for the day's tree; null = derived from the date. */
  species?: string | null;
}

export interface WeekData {
  weekId: string; // "2026-W39"
  startDate: string;
  endDate: string;
  complete: boolean; // all 7 days had at least one session
  days: DailyTree[];
}

// ── Sessions ──────────────────────────────────────────────────────────────────
export interface Session {
  id: string;
  variant: SessionVariant;
  focusMinutes: number;
  taskText: string | null;
  taskStatus: TaskStatus;
  stageProgress: number; // server-computed, display only
  state?: 'active' | 'completed' | 'abandoned';
  createdAt: string;
}

export interface CompleteSessionResponse {
  tree: {
    stage: number;
    glowLevel: number;
    stageProgress: number;
    totalSessions: number;
    sessionsWithTask: number;
    species?: string | null;
  };
  streak: { currentStreak: number; longestStreak: number };
}

// ── Stats ─────────────────────────────────────────────────────────────────────
export interface StatsSummary {
  totalMinutes: number;
  treesCompleted: number;
  sessions: number;
  taskCompletionRate: number; // 0.0–1.0
}

export interface StreakData {
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null;
  /** Rest days banked (0–2); a missed day spends one instead of breaking the streak. */
  restDays?: number;
}

export interface WeekStats {
  weekId: string;
  weekStart: string;
  weekEnd: string;
  sessions: number;
  focusMinutes: number;
  tasksSet: number;
  tasksCompleted: number;
  taskCompletionRate: number;
  daysActive: number;
}

// ── Groups ────────────────────────────────────────────────────────────────────
export interface Group {
  id: string;
  name: string;
  inviteCode: string;
  memberCount: number;
  activeMemberCount?: number;
  isAdmin?: boolean;
  createdAt: string;
}

export interface GroupMember {
  userId: string;
  name: string;
  avatarUrl: string | null;
  currentStreak: number;
  joinedAt: string;
}

export interface GroupDetails {
  id: string;
  name: string;
  inviteCode: string;
  memberCount: number;
  adminUserId: string;
  members: GroupMember[];
  forestStats: { totalCompletedTrees: number };
  createdAt: string;
}

export interface GroupStats {
  totalMinutes: number;
  treesCompleted: number;
  sessions: number;
  todayTreeCount: number;
}

export interface GroupMemberStatus {
  userId: string;
  name: string;
  avatarUrl: string | null;
  status: 'focus_session' | 'afk';
  personalStreak: number;
  contribution: number; // focus minutes
}

export interface GroupCalendarMember {
  userId: string;
  name: string;
  avatarUrl: string | null;
  stage: number;
  glowLevel: number;
  totalSessions: number;
  currentStreak: number;
  species?: string | null;
}

export interface GroupCalendarDay {
  date: string;
  members: GroupCalendarMember[];
}

// ── Leaderboard ───────────────────────────────────────────────────────────────
export type LeaderboardScope = 'global' | 'friends';

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  avatarUrl: string | null;
  totalTrees: number;
  currentStreak: number;
  isCurrentUser: boolean;
}

export interface GroupLeaderboardEntry {
  rank: number;
  groupId: string;
  name: string;
  totalTrees: number;
  memberCount: number;
  isMember: boolean;
}

export interface Paged<T> {
  scope: string;
  page: number;
  limit: number;
  total: number;
  entries: T[];
}

// ── Preferences ───────────────────────────────────────────────────────────────
export interface LeagueData {
  league: string;
  tier: number;
  weekStart: string;
  endsAt: string;
  promote: number;
  relegate: number;
  entries: { rank: number; userId: string; name: string; avatarUrl: string | null; points: number; isCurrentUser: boolean }[];
}

export interface StorySaveData {
  seen: string[];
  tutorialDone: boolean;
  focusSinceRead: number;
  choices?: Record<string, string>;
}

export interface UserPreferences {
  selectedVariant: SessionVariant;
  alwaysUseVariant: boolean;
  leafCount: number;
  lastTaskText: string | null;
  /** Mio's story, saved with the account so it follows you to every device. */
  story?: StorySaveData | null;
}

/** A session logged after the fact (offline, or a guest saving their island). */
export interface BackfillSession {
  clientSessionId: string;
  variant: SessionVariant;
  focusMinutes: number;
  taskText: string | null;
  taskStatus: 'completed' | 'carried' | 'none';
  species?: string | null;
  startedAt: string;
  completedAt: string;
}

export interface ActiveSession {
  id: string;
  variant: SessionVariant;
  focusMinutes: number;
  taskText: string | null;
  startedAt: string;
  expectedEndAt: string;
  species: string | null;
}

// ── Island building (rules in src/shared/island.ts, at the repo root) ──
import type { IslandLayout, ItemId, ScoreBreakdown } from '../../../src/shared/island';
export type { IslandLayout, ItemId, ScoreBreakdown } from '../../../src/shared/island';

export interface MyIsland {
  layout: IslandLayout;
  leaves: { earned: number; spent: number; balance: number };
  score: ScoreBreakdown;
  likesThisWeek: number;
  updatedAt: string;
}

export interface VisitIsland {
  owner: { id: string; name: string; avatarUrl: string | null };
  trees: { date: string; stage: number; glowLevel: number; species: string | null; totalSessions: number; isBare: boolean }[];
  bestStreak: number;
  layout: IslandLayout;
  score: ScoreBreakdown;
  likesThisWeek: number;
  likedByMe: boolean;
  isMe: boolean;
}

export interface IslandBoardEntry {
  rank: number;
  userId: string;
  name: string;
  avatarUrl: string | null;
  likesThisWeek: number;
  score: number;
  isCurrentUser: boolean;
}

export type { ItemId as IslandItemId };
