-- Sessions logged after the fact (offline, or a guest saving their island).
ALTER TABLE "sessions" ADD COLUMN "offline" BOOLEAN NOT NULL DEFAULT false;
