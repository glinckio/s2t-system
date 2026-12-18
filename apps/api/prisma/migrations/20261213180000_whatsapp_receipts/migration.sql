-- CreateEnum
CREATE TYPE "ReceiptStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REVIEW', 'IGNORED', 'FAILED');

-- AlterTable
ALTER TABLE "student_payments" ADD COLUMN     "receipt_id" UUID,
ADD COLUMN     "verified_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "students" ADD COLUMN     "payer_names" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "payment_receipts" (
    "id" UUID NOT NULL,
    "message_id" TEXT NOT NULL,
    "sender_phone" TEXT NOT NULL,
    "sender_name" TEXT,
    "message" TEXT,
    "file_key" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "status" "ReceiptStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT,
    "payer_name" TEXT,
    "receiver_name" TEXT,
    "receiver_key" TEXT,
    "amount_cents" INTEGER,
    "paid_at" TIMESTAMP(3),
    "transaction_id" TEXT,
    "candidate_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "student_id" UUID,
    "month" TEXT,
    "received_at" TIMESTAMP(3) NOT NULL,
    "analyzed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "payment_receipts_message_id_key" ON "payment_receipts"("message_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_receipts_transaction_id_key" ON "payment_receipts"("transaction_id");

-- CreateIndex
CREATE INDEX "payment_receipts_status_idx" ON "payment_receipts"("status");

-- CreateIndex
CREATE UNIQUE INDEX "student_payments_receipt_id_key" ON "student_payments"("receipt_id");

-- AddForeignKey
ALTER TABLE "student_payments" ADD CONSTRAINT "student_payments_receipt_id_fkey" FOREIGN KEY ("receipt_id") REFERENCES "payment_receipts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_receipts" ADD CONSTRAINT "payment_receipts_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE SET NULL ON UPDATE CASCADE;

