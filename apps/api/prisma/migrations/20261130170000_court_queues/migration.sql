-- AlterTable
ALTER TABLE "tournaments" ADD COLUMN     "first_match_time" TEXT NOT NULL DEFAULT '08:00';

-- CreateTable
CREATE TABLE "court_divisions" (
    "court_id" UUID NOT NULL,
    "division_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "court_divisions_pkey" PRIMARY KEY ("court_id","division_id")
);

-- CreateIndex
CREATE INDEX "court_divisions_division_id_idx" ON "court_divisions"("division_id");

-- AddForeignKey
ALTER TABLE "court_divisions" ADD CONSTRAINT "court_divisions_court_id_fkey" FOREIGN KEY ("court_id") REFERENCES "courts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "court_divisions" ADD CONSTRAINT "court_divisions_division_id_fkey" FOREIGN KEY ("division_id") REFERENCES "divisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

