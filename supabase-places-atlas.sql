-- Places atlas phase 1 schema pack
-- Run manually in Supabase SQL Editor.

-- Editorial fields used by the new atlas UI.
ALTER TABLE places
  ADD COLUMN IF NOT EXISTS summary TEXT,
  ADD COLUMN IF NOT EXISTS cover_image_url TEXT,
  ADD COLUMN IF NOT EXISTS slug TEXT;

-- Helpful read indexes for atlas lookup patterns.
CREATE INDEX IF NOT EXISTS idx_places_user_parent
  ON places(user_id, parent_id);

CREATE INDEX IF NOT EXISTS idx_places_user_type_name
  ON places(user_id, place_type, name);

CREATE INDEX IF NOT EXISTS idx_places_user_slug
  ON places(user_id, slug)
  WHERE slug IS NOT NULL;

-- Optional safety checks for editorial fields.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'places_cover_image_url_check'
  ) THEN
    ALTER TABLE places
      ADD CONSTRAINT places_cover_image_url_check
      CHECK (
        cover_image_url IS NULL OR cover_image_url ~* '^https?://'
      );
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'places_slug_check'
  ) THEN
    ALTER TABLE places
      ADD CONSTRAINT places_slug_check
      CHECK (
        slug IS NULL OR slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
      );
  END IF;
END
$$;
