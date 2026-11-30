-- A tournament happens on one day: keep the local (Brazil) calendar day of the old start,
-- drop the start/end timestamps.
ALTER TABLE "tournaments" ADD COLUMN "date" DATE;

UPDATE "tournaments"
SET "date" = (("starts_at" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date
WHERE "starts_at" IS NOT NULL;

ALTER TABLE "tournaments" DROP COLUMN "starts_at",
DROP COLUMN "ends_at";
