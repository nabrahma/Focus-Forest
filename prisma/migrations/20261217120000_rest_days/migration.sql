-- Rest days: a missed day spends a banked rest day instead of breaking the streak.
ALTER TABLE "streaks" ADD COLUMN "rest_days" INTEGER NOT NULL DEFAULT 1;
