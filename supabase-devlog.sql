-- Devlog entries schema (run manually in Supabase SQL editor)
-- Requires update_updated_at_column() from supabase-setup.md.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS devlog_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  title TEXT NOT NULL,
  summary TEXT,
  details TEXT,
  highlights TEXT[],
  blockers TEXT[],
  next_steps TEXT[],
  tags TEXT[],
  commit_hashes TEXT[],
  lines_added INTEGER,
  lines_deleted INTEGER,
  files_changed INTEGER,
  source TEXT NOT NULL DEFAULT 'manual',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT devlog_source_check
    CHECK (source IN ('manual','agent','commit','import'))
);

CREATE INDEX IF NOT EXISTS idx_devlog_entries_user_id ON devlog_entries(user_id);
CREATE INDEX IF NOT EXISTS idx_devlog_entries_occurred_at ON devlog_entries(occurred_at DESC);

DROP TRIGGER IF EXISTS update_devlog_entries_updated_at ON devlog_entries;
CREATE TRIGGER update_devlog_entries_updated_at
  BEFORE UPDATE ON devlog_entries
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE devlog_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own devlog entries" ON devlog_entries;
DROP POLICY IF EXISTS "Users can insert own devlog entries" ON devlog_entries;
DROP POLICY IF EXISTS "Users can update own devlog entries" ON devlog_entries;
DROP POLICY IF EXISTS "Users can delete own devlog entries" ON devlog_entries;

CREATE POLICY "Users can view own devlog entries"
  ON devlog_entries FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own devlog entries"
  ON devlog_entries FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own devlog entries"
  ON devlog_entries FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own devlog entries"
  ON devlog_entries FOR DELETE USING (auth.uid() = user_id);

-- If the table already exists, run these safe alters to add stats columns.
ALTER TABLE devlog_entries ADD COLUMN IF NOT EXISTS lines_added INTEGER;
ALTER TABLE devlog_entries ADD COLUMN IF NOT EXISTS lines_deleted INTEGER;
ALTER TABLE devlog_entries ADD COLUMN IF NOT EXISTS files_changed INTEGER;
