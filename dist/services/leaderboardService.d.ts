export declare function updateSoloLeaderboard(userId: string): Promise<void>;
export declare function updateGroupsLeaderboard(): Promise<void>;
export type SoloLeaderboardEntry = {
    rank: number;
    userId: string;
    name: string;
    avatarUrl: string | null;
    totalTrees: number;
    currentStreak: number;
    isCurrentUser: boolean;
};
export type LeaderboardScope = "global" | "friends" | "none";
export declare function getSoloLeaderboard(page: number, limit: number, scope: LeaderboardScope, requesterId: string): Promise<{
    entries: SoloLeaderboardEntry[];
    total: number;
}>;
export type GroupLeaderboardEntry = {
    rank: number;
    groupId: string;
    name: string;
    totalTrees: number;
    memberCount: number;
    isMember: boolean;
};
export declare function getGroupsLeaderboard(page: number, limit: number, scope: LeaderboardScope, requesterId: string): Promise<{
    entries: GroupLeaderboardEntry[];
    total: number;
}>;
//# sourceMappingURL=leaderboardService.d.ts.map