-- Each division has its own banner (home carousel); the tournament banner goes away.
ALTER TABLE "divisions" ADD COLUMN "banner_url" TEXT;

-- Keep existing photos: every division inherits its tournament's banner.
UPDATE "divisions" AS d
SET "banner_url" = t."banner_url"
FROM "tournaments" AS t
WHERE d."tournament_id" = t."id" AND t."banner_url" IS NOT NULL;

ALTER TABLE "tournaments" DROP COLUMN "banner_url";
