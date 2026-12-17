-- When the "session complete" push went out (so it goes out once).
ALTER TABLE "sessions" ADD COLUMN "notified_at" TIMESTAMP(3);
