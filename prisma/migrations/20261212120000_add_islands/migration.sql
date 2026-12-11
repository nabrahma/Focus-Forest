-- Island building: each user's layout (trees and bought items), leaves spent,
-- and a cached score; plus weekly likes from visitors.
CREATE TABLE "islands" (
    "user_id" TEXT NOT NULL,
    "layout" JSONB NOT NULL,
    "leaves_spent" INTEGER NOT NULL DEFAULT 0,
    "score" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "islands_pkey" PRIMARY KEY ("user_id")
);

CREATE TABLE "island_likes" (
    "liker_id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "week" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "island_likes_pkey" PRIMARY KEY ("liker_id","owner_id","week")
);

CREATE INDEX "islands_score_idx" ON "islands"("score");
CREATE INDEX "island_likes_owner_id_week_idx" ON "island_likes"("owner_id", "week");

ALTER TABLE "islands" ADD CONSTRAINT "islands_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "island_likes" ADD CONSTRAINT "island_likes_liker_id_fkey" FOREIGN KEY ("liker_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "island_likes" ADD CONSTRAINT "island_likes_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
