-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "MatchStage" ADD VALUE 'LOSERS';
ALTER TYPE "MatchStage" ADD VALUE 'GRAND_FINAL';

-- AlterTable
ALTER TABLE "matches" ADD COLUMN     "loser_next_match_id" UUID,
ADD COLUMN     "loser_next_side" "Side",
ADD COLUMN     "winner_next_match_id" UUID,
ADD COLUMN     "winner_next_side" "Side";

