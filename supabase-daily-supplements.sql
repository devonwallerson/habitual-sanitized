-- Daily supplements schema pack
-- Run manually in Supabase SQL Editor.
-- Assumes `daily_entries` and `update_updated_at_column()` already exist.

CREATE TABLE IF NOT EXISTS daily_supplement_definitions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  supplement_key TEXT NOT NULL,
  name TEXT NOT NULL,
  tracking_mode TEXT NOT NULL CHECK (tracking_mode IN ('toggle', 'scheduled', 'dose')),
  default_slots TEXT[] NOT NULL DEFAULT ARRAY['am']::TEXT[],
  unit TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  required BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, supplement_key)
);

CREATE INDEX IF NOT EXISTS idx_daily_supplement_definitions_user_sort
  ON daily_supplement_definitions(user_id, sort_order, name);

DROP TRIGGER IF EXISTS update_daily_supplement_definitions_updated_at ON daily_supplement_definitions;
CREATE TRIGGER update_daily_supplement_definitions_updated_at
  BEFORE UPDATE ON daily_supplement_definitions
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE daily_supplement_definitions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own supplement definitions" ON daily_supplement_definitions;
CREATE POLICY "Users can view own supplement definitions"
  ON daily_supplement_definitions FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own supplement definitions" ON daily_supplement_definitions;
CREATE POLICY "Users can insert own supplement definitions"
  ON daily_supplement_definitions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own supplement definitions" ON daily_supplement_definitions;
CREATE POLICY "Users can update own supplement definitions"
  ON daily_supplement_definitions FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own supplement definitions" ON daily_supplement_definitions;
CREATE POLICY "Users can delete own supplement definitions"
  ON daily_supplement_definitions FOR DELETE
  USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS daily_entry_supplements (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entry_id UUID NOT NULL REFERENCES daily_entries(id) ON DELETE CASCADE,
  supplement_key TEXT NOT NULL,
  taken BOOLEAN NOT NULL DEFAULT FALSE,
  amount NUMERIC(10,2),
  unit TEXT,
  slots JSONB,
  raw_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(entry_id, supplement_key)
);

CREATE INDEX IF NOT EXISTS idx_daily_entry_supplements_entry
  ON daily_entry_supplements(entry_id, supplement_key);

DROP TRIGGER IF EXISTS update_daily_entry_supplements_updated_at ON daily_entry_supplements;
CREATE TRIGGER update_daily_entry_supplements_updated_at
  BEFORE UPDATE ON daily_entry_supplements
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE daily_entry_supplements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own daily supplement logs" ON daily_entry_supplements;
CREATE POLICY "Users can view own daily supplement logs"
  ON daily_entry_supplements FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM daily_entries
      WHERE daily_entries.id = daily_entry_supplements.entry_id
        AND daily_entries.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can insert own daily supplement logs" ON daily_entry_supplements;
CREATE POLICY "Users can insert own daily supplement logs"
  ON daily_entry_supplements FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM daily_entries
      WHERE daily_entries.id = daily_entry_supplements.entry_id
        AND daily_entries.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can update own daily supplement logs" ON daily_entry_supplements;
CREATE POLICY "Users can update own daily supplement logs"
  ON daily_entry_supplements FOR UPDATE
  USING (
    EXISTS (
      SELECT 1
      FROM daily_entries
      WHERE daily_entries.id = daily_entry_supplements.entry_id
        AND daily_entries.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM daily_entries
      WHERE daily_entries.id = daily_entry_supplements.entry_id
        AND daily_entries.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can delete own daily supplement logs" ON daily_entry_supplements;
CREATE POLICY "Users can delete own daily supplement logs"
  ON daily_entry_supplements FOR DELETE
  USING (
    EXISTS (
      SELECT 1
      FROM daily_entries
      WHERE daily_entries.id = daily_entry_supplements.entry_id
        AND daily_entries.user_id = auth.uid()
    )
  );
