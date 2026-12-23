-- Add death lifecycle details without changing existing animal records.

BEGIN;

ALTER TABLE animal
  ADD COLUMN IF NOT EXISTS death_date DATE,
  ADD COLUMN IF NOT EXISTS cause_of_death VARCHAR(180),
  ADD COLUMN IF NOT EXISTS death_notes TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'animal_death_date_after_birth'
      AND conrelid = 'animal'::regclass
  ) THEN
    ALTER TABLE animal
      ADD CONSTRAINT animal_death_date_after_birth
      CHECK (
        death_date IS NULL
        OR date_of_birth IS NULL
        OR death_date >= date_of_birth
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_animal_farm_status
  ON animal(farm_id, status);

COMMIT;
