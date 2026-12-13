-- Registration and payment deadlines.
ALTER TABLE "tournaments" ADD COLUMN "registration_deadline" TIMESTAMP(3);
ALTER TABLE "tournaments" ADD COLUMN "payment_deadline" TIMESTAMP(3);
