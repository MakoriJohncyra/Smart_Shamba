ALTER TABLE "user"
  ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS staff_invitation (
  invitation_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE REFERENCES "user"(user_id) ON DELETE CASCADE,
  farm_id BIGINT NOT NULL REFERENCES farm(farm_id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_by BIGINT REFERENCES "user"(user_id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_invitation_farm
  ON staff_invitation(farm_id);

CREATE INDEX IF NOT EXISTS idx_staff_invitation_expires
  ON staff_invitation(expires_at);