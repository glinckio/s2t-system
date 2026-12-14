-- The venue charges one hour per class: the court fee is a single setting
-- (system_settings "finance".courtFeePerClassCents), not a column per class.
ALTER TABLE "training_classes" DROP COLUMN "court_cost_cents";
