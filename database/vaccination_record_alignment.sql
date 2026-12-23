-- Align older vaccination_record tables with the existing application schema.
-- This preserves vaccination_record_id and all existing rows. Missing historical
-- dates remain NULL rather than being replaced with fabricated values.

BEGIN;

ALTER TABLE vaccination_record
  ADD COLUMN IF NOT EXISTS vaccination_date DATE,
  ADD COLUMN IF NOT EXISTS next_due_date DATE,
  ADD COLUMN IF NOT EXISTS administered_by BIGINT
    REFERENCES "user"(user_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS batch_number VARCHAR(100),
  ADD COLUMN IF NOT EXISTS notes TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'vaccination_next_due_after_vaccination'
      AND conrelid = 'vaccination_record'::regclass
  ) THEN
    ALTER TABLE vaccination_record
      ADD CONSTRAINT vaccination_next_due_after_vaccination
      CHECK (
        next_due_date IS NULL
        OR vaccination_date IS NULL
        OR next_due_date >= vaccination_date
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_vaccination_due
  ON vaccination_record(next_due_date);

COMMIT;
