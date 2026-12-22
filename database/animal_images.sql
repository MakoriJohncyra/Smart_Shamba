-- Cloudinary-backed animal profile photos.
-- Safe to run on an existing Smart Shamba database.

ALTER TABLE animal
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS image_public_id TEXT;
