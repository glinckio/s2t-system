-- Prizes raffled among the athletes of a tournament.
CREATE TABLE "prizes" (
    "id" UUID NOT NULL,
    "tournament_id" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "image_url" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "winner_player_id" UUID,
    "winner_name" TEXT,
    "drawn_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "prizes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "prizes_tournament_id_sort_order_idx" ON "prizes"("tournament_id", "sort_order");

ALTER TABLE "prizes" ADD CONSTRAINT "prizes_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "prizes" ADD CONSTRAINT "prizes_winner_player_id_fkey" FOREIGN KEY ("winner_player_id") REFERENCES "players"("id") ON DELETE SET NULL ON UPDATE CASCADE;
