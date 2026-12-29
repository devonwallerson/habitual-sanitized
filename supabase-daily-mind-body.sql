-- Daily mind + body schema pack
-- Run manually in Supabase SQL Editor.
-- Assumes `daily_entries` already exists.

ALTER TABLE daily_entries
  ADD COLUMN IF NOT EXISTS mind_headline_word TEXT,
  ADD COLUMN IF NOT EXISTS mind_descriptors TEXT[],
  ADD COLUMN IF NOT EXISTS mind_tone_score INTEGER,
  ADD COLUMN IF NOT EXISTS mind_note TEXT,
  ADD COLUMN IF NOT EXISTS body_state JSONB;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'daily_entries_mind_tone_score_check'
  ) THEN
    ALTER TABLE daily_entries
      ADD CONSTRAINT daily_entries_mind_tone_score_check
      CHECK (mind_tone_score IS NULL OR mind_tone_score BETWEEN 1 AND 5);
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_daily_entries_user_mind_tone
  ON daily_entries(user_id, mind_tone_score)
  WHERE mind_tone_score IS NOT NULL;
