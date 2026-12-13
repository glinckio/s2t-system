-- When the person accepted the registration terms (incl. parental consent for minors).
ALTER TABLE "teams" ADD COLUMN "terms_accepted_at" TIMESTAMP(3);

-- Teams registered before the terms existed count as accepted (organizers' decision),
-- stamped with the moment this migration ran.
UPDATE "teams" SET "terms_accepted_at" = CURRENT_TIMESTAMP;
