-- Decision-support features: recurring feeding schedules and animal growth targets.
-- Run after database/schema.sql and database/calf_management.sql.

CREATE TABLE IF NOT EXISTS feeding_schedule (
  schedule_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  farm_id BIGINT NOT NULL REFERENCES farm(farm_id) ON DELETE CASCADE,
  animal_id BIGINT REFERENCES animal(animal_id) ON DELETE CASCADE,
  feed_type VARCHAR(120) NOT NULL,
  quantity NUMERIC(10,2) NOT NULL CHECK (quantity > 0),
  unit VARCHAR(30) NOT NULL,
  frequency VARCHAR(10) NOT NULL CHECK (frequency IN ('DAILY', 'WEEKLY')),
  day_of_week SMALLINT CHECK (day_of_week BETWEEN 0 AND 6),
  feeding_time TIME NOT NULL,
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_by BIGINT REFERENCES "user"(user_id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (frequency = 'DAILY' AND day_of_week IS NULL)
    OR (frequency = 'WEEKLY' AND day_of_week IS NOT NULL)
  ),
  CHECK (end_date IS NULL OR end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_feeding_schedule_farm
  ON feeding_schedule(farm_id, is_active);

CREATE INDEX IF NOT EXISTS idx_feeding_schedule_animal
  ON feeding_schedule(animal_id);

CREATE TABLE IF NOT EXISTS growth_target (
  growth_target_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  farm_id BIGINT NOT NULL REFERENCES farm(farm_id) ON DELETE CASCADE,
  animal_id BIGINT NOT NULL UNIQUE REFERENCES animal(animal_id) ON DELETE CASCADE,
  starting_weight_kg NUMERIC(9,2) NOT NULL CHECK (starting_weight_kg > 0),
  starting_measured_on DATE NOT NULL,
  target_weight_kg NUMERIC(9,2) NOT NULL CHECK (target_weight_kg > 0),
  target_date DATE NOT NULL,
  notes TEXT,
  created_by BIGINT REFERENCES "user"(user_id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (target_weight_kg > starting_weight_kg)
);

CREATE INDEX IF NOT EXISTS idx_growth_target_farm
  ON growth_target(farm_id, target_date);
