-- Bills (fixed expenses and court rent) marked as paid in a month.
-- CreateTable
CREATE TABLE "bill_payments" (
    "id" UUID NOT NULL,
    "month" TEXT NOT NULL,
    "expense_id" UUID,
    "class_id" UUID,
    "amount_cents" INTEGER NOT NULL,
    "paid_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bill_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "bill_payments_month_idx" ON "bill_payments"("month");

-- CreateIndex
CREATE UNIQUE INDEX "bill_payments_expense_id_month_key" ON "bill_payments"("expense_id", "month");

-- CreateIndex
CREATE UNIQUE INDEX "bill_payments_class_id_month_key" ON "bill_payments"("class_id", "month");

-- AddForeignKey
ALTER TABLE "bill_payments" ADD CONSTRAINT "bill_payments_expense_id_fkey" FOREIGN KEY ("expense_id") REFERENCES "expenses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bill_payments" ADD CONSTRAINT "bill_payments_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "training_classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Exactly one of expense/class per payment.
ALTER TABLE "bill_payments" ADD CONSTRAINT "bill_payments_one_target" CHECK (num_nonnulls("expense_id", "class_id") = 1);
