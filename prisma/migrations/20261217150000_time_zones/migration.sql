-- A real time zone per keeper: the offset follows daylight saving, and travel
-- can only move the day once in a while (no gaming the streak).
ALTER TABLE "users" ADD COLUMN "time_zone" TEXT;
ALTER TABLE "users" ADD COLUMN "offset_changed_at" TIMESTAMP(3);
