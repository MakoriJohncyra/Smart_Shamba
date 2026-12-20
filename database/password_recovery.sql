CREATE TABLE IF NOT EXISTS password_reset_token (
  user_id BIGINT PRIMARY KEY REFERENCES "user"(user_id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_token_expires
  ON password_reset_token(expires_at);