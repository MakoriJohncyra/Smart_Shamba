-- Link every sale to exactly one income transaction and support in-app due-event alerts.
-- Existing sales are backfilled with linked INCOME transactions. Before running this
-- migration, review any manually entered income rows that duplicate existing sales.

BEGIN;

ALTER TABLE sale
  ADD COLUMN IF NOT EXISTS transaction_id BIGINT;

DO $$
DECLARE
  sale_record RECORD;
  linked_transaction_id BIGINT;
BEGIN
  FOR sale_record IN
    SELECT *
    FROM sale
    WHERE transaction_id IS NULL
    ORDER BY sale_id
    FOR UPDATE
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
      sale_record.farm_id,
      'INCOME',
      'Sales',
      sale_record.total_amount,
      sale_record.sale_date,
      'Sale: ' || sale_record.product_description ||
        COALESCE(' — Buyer: ' || sale_record.buyer_name, ''),
      sale_record.recorded_by
    )
    RETURNING transaction_id INTO linked_transaction_id;

    UPDATE sale
    SET transaction_id = linked_transaction_id
    WHERE sale_id = sale_record.sale_id;
  END LOOP;
END $$;

ALTER TABLE sale
  ALTER COLUMN transaction_id SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'sale_transaction_id_fk'
      AND conrelid = 'sale'::regclass
  ) THEN
    ALTER TABLE sale
      ADD CONSTRAINT sale_transaction_id_fk
      FOREIGN KEY (transaction_id)
      REFERENCES financial_transaction(transaction_id)
      ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'sale_transaction_id_unique'
      AND conrelid = 'sale'::regclass
  ) THEN
    ALTER TABLE sale
      ADD CONSTRAINT sale_transaction_id_unique UNIQUE (transaction_id);
  END IF;
END $$;

ALTER TABLE notification
  ADD COLUMN IF NOT EXISTS event_type VARCHAR(40),
  ADD COLUMN IF NOT EXISTS due_date DATE,
  ADD COLUMN IF NOT EXISTS event_key VARCHAR(180);

-- SMS and EMAIL were metadata only; notifications are now explicitly in-app.
UPDATE notification
SET channel = 'IN_APP'
WHERE channel <> 'IN_APP';

ALTER TABLE notification
  DROP CONSTRAINT IF EXISTS notification_channel_check;

ALTER TABLE notification
  ADD CONSTRAINT notification_channel_check
  CHECK (channel = 'IN_APP');

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'notification_user_event_key_unique'
      AND conrelid = 'notification'::regclass
  ) THEN
    ALTER TABLE notification
      ADD CONSTRAINT notification_user_event_key_unique
      UNIQUE (user_id, event_key);
  END IF;
END $$;

COMMIT;
