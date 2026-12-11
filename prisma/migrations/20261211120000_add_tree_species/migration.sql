-- Tree species: picked when a session starts, fixed on the day's tree by the
-- first session that grows it. Cosmetic only; null means "derive from the date".
ALTER TABLE "sessions" ADD COLUMN "species" TEXT;
ALTER TABLE "daily_trees" ADD COLUMN "species" TEXT;
