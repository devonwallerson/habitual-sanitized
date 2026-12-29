-- Cars lists schema
-- Run manually in Supabase SQL Editor.
-- Assumes `cars` and `update_updated_at_column()` already exist.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS car_lists (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  notes TEXT,
  list_type TEXT NOT NULL DEFAULT 'general',
  pinned_flag BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT car_lists_type_check CHECK (list_type IN ('general', 'hot', 'comparison'))
);

CREATE INDEX IF NOT EXISTS idx_car_lists_user_sort
  ON car_lists(user_id, pinned_flag DESC, sort_order, name);

DROP TRIGGER IF EXISTS update_car_lists_updated_at ON car_lists;
CREATE TRIGGER update_car_lists_updated_at
  BEFORE UPDATE ON car_lists
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE car_lists ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own car lists" ON car_lists;
CREATE POLICY "Users can view own car lists"
  ON car_lists FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own car lists" ON car_lists;
CREATE POLICY "Users can insert own car lists"
  ON car_lists FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own car lists" ON car_lists;
CREATE POLICY "Users can update own car lists"
  ON car_lists FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own car lists" ON car_lists;
CREATE POLICY "Users can delete own car lists"
  ON car_lists FOR DELETE
  USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS car_list_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  list_id UUID NOT NULL REFERENCES car_lists(id) ON DELETE CASCADE,
  car_id UUID NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (list_id, car_id)
);

CREATE INDEX IF NOT EXISTS idx_car_list_items_list_sort
  ON car_list_items(list_id, sort_order, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_car_list_items_user_car
  ON car_list_items(user_id, car_id);

DROP TRIGGER IF EXISTS update_car_list_items_updated_at ON car_list_items;
CREATE TRIGGER update_car_list_items_updated_at
  BEFORE UPDATE ON car_list_items
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE car_list_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own car list items" ON car_list_items;
CREATE POLICY "Users can view own car list items"
  ON car_list_items FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own car list items" ON car_list_items;
CREATE POLICY "Users can insert own car list items"
  ON car_list_items FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1
      FROM car_lists
      WHERE car_lists.id = car_list_items.list_id
        AND car_lists.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1
      FROM cars
      WHERE cars.id = car_list_items.car_id
        AND cars.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can update own car list items" ON car_list_items;
CREATE POLICY "Users can update own car list items"
  ON car_list_items FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1
      FROM car_lists
      WHERE car_lists.id = car_list_items.list_id
        AND car_lists.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1
      FROM cars
      WHERE cars.id = car_list_items.car_id
        AND cars.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can delete own car list items" ON car_list_items;
CREATE POLICY "Users can delete own car list items"
  ON car_list_items FOR DELETE
  USING (auth.uid() = user_id);
