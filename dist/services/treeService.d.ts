export interface TreeState {
    /** The user's local calendar day this tree belongs to (UTC-midnight Date). */
    date: Date;
    stage: number;
    glowLevel: number;
    stageProgress: number;
    totalSessions: number;
    sessionsWithTask: number;
}
/**
 * Returns the UTC-midnight Date key for the local calendar day that `at` falls
 * on for a user at `utcOffsetMinutes`.
 */
export declare function localDateKey(at: Date, utcOffsetMinutes: number): Date;
/**
 * Upserts the daily_trees row for the local day a session belongs to.
 *
 * Every field is recomputed from the sessions table rather than incremented, so
 * the row is always consistent with the source data and re-running this for the
 * same session cannot double-count.
 *
 * NOTE: the session row is written to the DB *before* this runs (sessions.ts
 * step 4 → 5), so the aggregate below already includes the current session.
 *
 * @param userId      - the owner
 * @param sessionAt   - the session's createdAt; a session belongs to the local
 *                      day it *started*, not the day it was submitted.
 */
export declare function upsertDailyTree(userId: string, sessionAt?: Date): Promise<TreeState>;
//# sourceMappingURL=treeService.d.ts.map