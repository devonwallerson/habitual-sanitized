-- Oura integration schema updates

-- Add Oura fields + sleep source to daily_entries
ALTER TABLE daily_entries
  ADD COLUMN IF NOT EXISTS oura_readiness INTEGER,
  ADD COLUMN IF NOT EXISTS oura_sleep_score INTEGER,
  ADD COLUMN IF NOT EXISTS oura_sleep_minutes INTEGER,
  ADD COLUMN IF NOT EXISTS oura_activity_score INTEGER,
  ADD COLUMN IF NOT EXISTS oura_steps INTEGER,
  ADD COLUMN IF NOT EXISTS oura_sleep_start_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS oura_sleep_end_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS oura_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sleep_duration_source TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'daily_entries_sleep_duration_source_check'
  ) THEN
    ALTER TABLE daily_entries
      ADD CONSTRAINT daily_entries_sleep_duration_source_check
      CHECK (sleep_duration_source IS NULL OR sleep_duration_source IN ('manual', 'oura'));
  END IF;
END
$$;

-- Table to store Oura OAuth tokens
CREATE TABLE IF NOT EXISTS oura_tokens (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  access_token TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  token_type TEXT,
  scope TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  last_sync_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Auto-update updated_at for Oura tokens
CREATE TRIGGER update_oura_tokens_updated_at
  BEFORE UPDATE ON oura_tokens
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- RLS for Oura tokens
ALTER TABLE oura_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own Oura tokens"
  ON oura_tokens
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own Oura tokens"
  ON oura_tokens
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own Oura tokens"
  ON oura_tokens
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own Oura tokens"
  ON oura_tokens
  FOR DELETE
  USING (auth.uid() = user_id);
