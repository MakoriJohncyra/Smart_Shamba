-- Link positive feed costs to synchronized financial expenses.
-- Review existing manually entered feed expenses before running this backfill.

BEGIN;

ALTER TABLE feed_record
  ADD COLUMN IF NOT EXISTS transaction_id BIGINT;

DO $$
DECLARE
  feed_row RECORD;
  linked_transaction_id BIGINT;
BEGIN
  FOR feed_row IN
    SELECT
      feed_record_id,
      farm_id,
      recorded_by,
      feed_type,
      quantity,
      unit,
      cost,
      recorded_at
    FROM feed_record
    WHERE transaction_id IS NULL
      AND cost > 0
  LOOP
    INSERT INTO financial_transaction (
      farm_id,
      transaction_type,
      category,
      amount,
      transaction_date,
      description,
      recorded_by
    )
    VALUES (
      feed_row.farm_id,
      'EXPENSE',
      'Feed',
      feed_row.cost,
      feed_row.recorded_at::date,
      'Feed: ' || feed_row.feed_type || ' — ' ||
        feed_row.quantity || ' ' || feed_row.unit,
      feed_row.recorded_by
    )
    RETURNING transaction_id INTO linked_transaction_id;

    UPDATE feed_record
    SET transaction_id = linked_transaction_id
    WHERE feed_record_id = feed_row.feed_record_id;
  END LOOP;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'feed_record_transaction_id_fk'
      AND conrelid = 'feed_record'::regclass
  ) THEN
    ALTER TABLE feed_record
      ADD CONSTRAINT feed_record_transaction_id_fk
      FOREIGN KEY (transaction_id)
      REFERENCES financial_transaction(transaction_id) ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'feed_record_transaction_id_unique'
      AND conrelid = 'feed_record'::regclass
  ) THEN
    ALTER TABLE feed_record
      ADD CONSTRAINT feed_record_transaction_id_unique UNIQUE (transaction_id);
  END IF;
END $$;

COMMIT;
