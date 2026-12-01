-- Venue address of the tournament (CEP required by the API; existing rows stay null).
ALTER TABLE "tournaments"
  ADD COLUMN "postal_code" VARCHAR(8),
  ADD COLUMN "address_street" TEXT,
  ADD COLUMN "address_number" TEXT,
  ADD COLUMN "address_district" TEXT,
  ADD COLUMN "address_city" TEXT,
  ADD COLUMN "address_state" CHAR(2);
