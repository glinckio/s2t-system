-- CreateEnum
CREATE TYPE "ChargeStatus" AS ENUM ('PENDING', 'PAID', 'EXPIRED', 'CANCELLED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "ChargeKind" AS ENUM ('MANUAL', 'TEAM_REGISTRATION');

-- CreateTable
CREATE TABLE "charges" (
    "id" UUID NOT NULL,
    "kind" "ChargeKind" NOT NULL,
    "description" TEXT NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "payer_name" TEXT NOT NULL,
    "payer_email" TEXT,
    "payer_phone" TEXT,
    "status" "ChargeStatus" NOT NULL DEFAULT 'PENDING',
    "provider_payment_id" TEXT,
    "pix_code" TEXT,
    "pix_qr_base64" TEXT,
    "ticket_url" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "paid_at" TIMESTAMP(3),
    "synced_at" TIMESTAMP(3),
    "whatsapp_sent_at" TIMESTAMP(3),
    "email_sent_at" TIMESTAMP(3),
    "team_id" UUID,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "charges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "charges_provider_payment_id_key" ON "charges"("provider_payment_id");

-- CreateIndex
CREATE INDEX "charges_status_idx" ON "charges"("status");

-- CreateIndex
CREATE INDEX "charges_team_id_idx" ON "charges"("team_id");

-- AddForeignKey
ALTER TABLE "charges" ADD CONSTRAINT "charges_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charges" ADD CONSTRAINT "charges_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

