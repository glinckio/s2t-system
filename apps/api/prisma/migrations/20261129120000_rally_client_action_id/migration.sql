-- AlterTable
ALTER TABLE "match_rallies" ADD COLUMN "client_action_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "match_rallies_match_id_client_action_id_key" ON "match_rallies"("match_id", "client_action_id");
