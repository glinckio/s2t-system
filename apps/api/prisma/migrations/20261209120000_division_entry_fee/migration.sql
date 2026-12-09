-- Registration fee per team (per pair in DUO), in cents; null until announced.
ALTER TABLE "divisions" ADD COLUMN "entry_fee_cents" INTEGER;
