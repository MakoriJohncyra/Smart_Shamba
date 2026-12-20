
-- Smart Shamba
-- Calf Management lifecycle migration
-- Adds weaning and heifer herd-entry information.

BEGIN;

-- 1. Add weaning and herd-entry fields.
ALTER TABLE calf
  ADD COLUMN IF NOT EXISTS weaning_date DATE,
  ADD COLUMN IF NOT EXISTS weaning_weight_kg NUMERIC(8,2),
  ADD COLUMN IF NOT EXISTS weaning_notes TEXT,
  ADD COLUMN IF NOT EXISTS weaned_by BIGINT
    REFERENCES "user"(user_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS herd_entry_date DATE,
  ADD COLUMN IF NOT EXISTS herd_entry_by BIGINT
    REFERENCES "user"(user_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS herd_entry_notes TEXT;

-- 2. Ensure weaning weight is positive when provided.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'calf_weaning_weight_positive'
      AND conrelid = 'calf'::regclass
  ) THEN
    ALTER TABLE calf
      ADD CONSTRAINT calf_weaning_weight_positive
      CHECK (
        weaning_weight_kg IS NULL
        OR weaning_weight_kg > 0
      );
  END IF;
END $$;

-- 3. Ensure weaning cannot occur before birth.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'calf_weaning_after_birth'
      AND conrelid = 'calf'::regclass
  ) THEN
    ALTER TABLE calf
      ADD CONSTRAINT calf_weaning_after_birth
      CHECK (
        weaning_date IS NULL
        OR weaning_date >= birth_date
      );
  END IF;
END $$;

-- 4. Ensure herd entry cannot occur before birth.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'calf_herd_entry_after_birth'
      AND conrelid = 'calf'::regclass
  ) THEN
    ALTER TABLE calf
      ADD CONSTRAINT calf_herd_entry_after_birth
      CHECK (
        herd_entry_date IS NULL
        OR herd_entry_date >= birth_date
      );
  END IF;
END $$;

-- 5. If weaning and herd entry are both recorded,
-- herd entry cannot precede weaning.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'calf_herd_entry_after_weaning'
      AND conrelid = 'calf'::regclass
  ) THEN
    ALTER TABLE calf
      ADD CONSTRAINT calf_herd_entry_after_weaning
      CHECK (
        herd_entry_date IS NULL
        OR weaning_date IS NULL
        OR herd_entry_date >= weaning_date
      );
  END IF;
END $$;

COMMIT;

