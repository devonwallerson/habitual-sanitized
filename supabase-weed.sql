-- Weed encyclopedia schema (run manually in Supabase SQL editor)
-- NOTE: If you already have a places.poi_subtype check constraint, update it to include 'dispensary'.
-- Example:
-- ALTER TABLE places DROP CONSTRAINT IF EXISTS places_poi_subtype_check;
-- ALTER TABLE places ADD CONSTRAINT places_poi_subtype_check
--   CHECK (poi_subtype IN ('airport','poi','house','hotel','airbnb','beach','park','national_park','food','mall','school','library','cafe','restaurant','gym','dispensary'));

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Brands
CREATE TABLE IF NOT EXISTS weed_brands (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  notes TEXT,
  photo_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, name)
);

CREATE INDEX IF NOT EXISTS idx_weed_brands_user_id ON weed_brands(user_id);
CREATE INDEX IF NOT EXISTS idx_weed_brands_name ON weed_brands(name);

DROP TRIGGER IF EXISTS update_weed_brands_updated_at ON weed_brands;
CREATE TRIGGER update_weed_brands_updated_at
  BEFORE UPDATE ON weed_brands
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE weed_brands ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own weed brands" ON weed_brands;
DROP POLICY IF EXISTS "Users can insert own weed brands" ON weed_brands;
DROP POLICY IF EXISTS "Users can update own weed brands" ON weed_brands;
DROP POLICY IF EXISTS "Users can delete own weed brands" ON weed_brands;

CREATE POLICY "Users can view own weed brands"
  ON weed_brands FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own weed brands"
  ON weed_brands FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own weed brands"
  ON weed_brands FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own weed brands"
  ON weed_brands FOR DELETE USING (auth.uid() = user_id);

-- Strains
CREATE TABLE IF NOT EXISTS weed_strains (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id UUID REFERENCES weed_brands(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  strain_type TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, name, brand_id),
  CONSTRAINT weed_strain_type_check
    CHECK (strain_type IN ('indica','sativa','hybrid_indica','hybrid_sativa','hybrid'))
);

CREATE INDEX IF NOT EXISTS idx_weed_strains_user_id ON weed_strains(user_id);
CREATE INDEX IF NOT EXISTS idx_weed_strains_brand_id ON weed_strains(brand_id);
CREATE INDEX IF NOT EXISTS idx_weed_strains_type ON weed_strains(strain_type);

DROP TRIGGER IF EXISTS update_weed_strains_updated_at ON weed_strains;
CREATE TRIGGER update_weed_strains_updated_at
  BEFORE UPDATE ON weed_strains
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE weed_strains ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own weed strains" ON weed_strains;
DROP POLICY IF EXISTS "Users can insert own weed strains" ON weed_strains;
DROP POLICY IF EXISTS "Users can update own weed strains" ON weed_strains;
DROP POLICY IF EXISTS "Users can delete own weed strains" ON weed_strains;

CREATE POLICY "Users can view own weed strains"
  ON weed_strains FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own weed strains"
  ON weed_strains FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own weed strains"
  ON weed_strains FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own weed strains"
  ON weed_strains FOR DELETE USING (auth.uid() = user_id);

-- Terpenes (per-user)
CREATE TABLE IF NOT EXISTS weed_terpenes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, name)
);

CREATE INDEX IF NOT EXISTS idx_weed_terpenes_user_id ON weed_terpenes(user_id);

ALTER TABLE weed_terpenes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own weed terpenes" ON weed_terpenes;
DROP POLICY IF EXISTS "Users can insert own weed terpenes" ON weed_terpenes;
DROP POLICY IF EXISTS "Users can update own weed terpenes" ON weed_terpenes;
DROP POLICY IF EXISTS "Users can delete own weed terpenes" ON weed_terpenes;

CREATE POLICY "Users can view own weed terpenes"
  ON weed_terpenes FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own weed terpenes"
  ON weed_terpenes FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own weed terpenes"
  ON weed_terpenes FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own weed terpenes"
  ON weed_terpenes FOR DELETE USING (auth.uid() = user_id);

-- Context tags (per-user)
CREATE TABLE IF NOT EXISTS weed_context_tags (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, name)
);

CREATE INDEX IF NOT EXISTS idx_weed_context_tags_user_id ON weed_context_tags(user_id);

ALTER TABLE weed_context_tags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own weed context tags" ON weed_context_tags;
DROP POLICY IF EXISTS "Users can insert own weed context tags" ON weed_context_tags;
DROP POLICY IF EXISTS "Users can update own weed context tags" ON weed_context_tags;
DROP POLICY IF EXISTS "Users can delete own weed context tags" ON weed_context_tags;

CREATE POLICY "Users can view own weed context tags"
  ON weed_context_tags FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own weed context tags"
  ON weed_context_tags FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own weed context tags"
  ON weed_context_tags FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own weed context tags"
  ON weed_context_tags FOR DELETE USING (auth.uid() = user_id);

-- Items (products + stash entries)
CREATE TABLE IF NOT EXISTS weed_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  strain_id UUID NOT NULL REFERENCES weed_strains(id) ON DELETE RESTRICT,
  brand_id UUID REFERENCES weed_brands(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  product_type TEXT NOT NULL,
  extraction_type TEXT,
  dispensary_place_id UUID REFERENCES places(id) ON DELETE SET NULL,
  amount_grams NUMERIC(6,2),
  edible_mg_each NUMERIC(6,2),
  edible_count INTEGER,
  thc_percent NUMERIC(5,2),
  hardware_quality NUMERIC(2,1),
  clogging_rate NUMERIC(2,1),
  burn_quality NUMERIC(2,1),
  edible_duration NUMERIC(2,1),
  price NUMERIC(10,2),
  purchase_date DATE,
  end_date DATE,
  track_stash BOOLEAN DEFAULT FALSE,
  notes TEXT,
  photo_url TEXT,
  rating_effects NUMERIC(2,1),
  rating_flavor NUMERIC(2,1),
  rating_comfort_side_effects NUMERIC(2,1),
  rating_potency_control NUMERIC(2,1),
  rating_value NUMERIC(2,1),
  method_ratings JSONB,
  enjoyment_grade TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT weed_product_type_check
    CHECK (product_type IN ('flower','cartridge','disposable','preroll','edible','concentrate')),
  CONSTRAINT weed_extraction_type_check
    CHECK (extraction_type IS NULL OR extraction_type IN ('live_rosin','live_resin','distillate')),
  CONSTRAINT weed_item_amount_check
    CHECK (
      (product_type = 'edible' AND edible_mg_each IS NOT NULL AND edible_count IS NOT NULL AND amount_grams IS NULL)
      OR (product_type <> 'edible' AND amount_grams IS NOT NULL AND edible_mg_each IS NULL AND edible_count IS NULL)
    ),
  CONSTRAINT weed_item_thc_check
    CHECK (thc_percent IS NULL OR (thc_percent >= 0 AND thc_percent <= 100)),
  CONSTRAINT weed_item_hardware_quality_check
    CHECK (hardware_quality IS NULL OR (hardware_quality >= 0 AND hardware_quality <= 5 AND mod(hardware_quality * 2, 1) = 0)),
  CONSTRAINT weed_item_clogging_rate_check
    CHECK (clogging_rate IS NULL OR (clogging_rate >= 0 AND clogging_rate <= 5 AND mod(clogging_rate * 2, 1) = 0)),
  CONSTRAINT weed_item_burn_quality_check
    CHECK (burn_quality IS NULL OR (burn_quality >= 0 AND burn_quality <= 5 AND mod(burn_quality * 2, 1) = 0)),
  CONSTRAINT weed_item_edible_duration_check
    CHECK (edible_duration IS NULL OR (edible_duration >= 0 AND edible_duration <= 5 AND mod(edible_duration * 2, 1) = 0)),
  CONSTRAINT weed_item_date_check
    CHECK (end_date IS NULL OR purchase_date IS NULL OR end_date >= purchase_date),
  CONSTRAINT weed_item_rating_effects_check
    CHECK (rating_effects IS NULL OR (rating_effects >= 0 AND rating_effects <= 5 AND mod(rating_effects * 2, 1) = 0)),
  CONSTRAINT weed_item_rating_flavor_check
    CHECK (rating_flavor IS NULL OR (rating_flavor >= 0 AND rating_flavor <= 5 AND mod(rating_flavor * 2, 1) = 0)),
  CONSTRAINT weed_item_rating_comfort_check
    CHECK (rating_comfort_side_effects IS NULL OR (rating_comfort_side_effects >= 0 AND rating_comfort_side_effects <= 5 AND mod(rating_comfort_side_effects * 2, 1) = 0)),
  CONSTRAINT weed_item_rating_potency_check
    CHECK (rating_potency_control IS NULL OR (rating_potency_control >= 0 AND rating_potency_control <= 5 AND mod(rating_potency_control * 2, 1) = 0)),
  CONSTRAINT weed_item_rating_value_check
    CHECK (rating_value IS NULL OR (rating_value >= 0 AND rating_value <= 5 AND mod(rating_value * 2, 1) = 0)),
  CONSTRAINT weed_item_enjoyment_grade_check
    CHECK (enjoyment_grade IS NULL OR enjoyment_grade IN ('F','D','D+','C-','C','C+','B-','B','B+','A-','A','A+'))
);

ALTER TABLE weed_items DROP CONSTRAINT IF EXISTS weed_product_type_check;
ALTER TABLE weed_items ADD CONSTRAINT weed_product_type_check
  CHECK (product_type IN ('flower','cartridge','disposable','preroll','edible','concentrate'));

CREATE INDEX IF NOT EXISTS idx_weed_items_user_id ON weed_items(user_id);
CREATE INDEX IF NOT EXISTS idx_weed_items_strain_id ON weed_items(strain_id);
CREATE INDEX IF NOT EXISTS idx_weed_items_brand_id ON weed_items(brand_id);
CREATE INDEX IF NOT EXISTS idx_weed_items_product_type ON weed_items(product_type);
CREATE INDEX IF NOT EXISTS idx_weed_items_purchase_date ON weed_items(purchase_date);

DROP TRIGGER IF EXISTS update_weed_items_updated_at ON weed_items;
CREATE TRIGGER update_weed_items_updated_at
  BEFORE UPDATE ON weed_items
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE weed_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own weed items" ON weed_items;
DROP POLICY IF EXISTS "Users can insert own weed items" ON weed_items;
DROP POLICY IF EXISTS "Users can update own weed items" ON weed_items;
DROP POLICY IF EXISTS "Users can delete own weed items" ON weed_items;

CREATE POLICY "Users can view own weed items"
  ON weed_items FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own weed items"
  ON weed_items FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own weed items"
  ON weed_items FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own weed items"
  ON weed_items FOR DELETE USING (auth.uid() = user_id);

-- Strain terpenes
CREATE TABLE IF NOT EXISTS weed_strain_terpenes (
  strain_id UUID NOT NULL REFERENCES weed_strains(id) ON DELETE CASCADE,
  terpene_id UUID NOT NULL REFERENCES weed_terpenes(id) ON DELETE CASCADE,
  PRIMARY KEY (strain_id, terpene_id)
);

ALTER TABLE weed_strain_terpenes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own weed strain terpenes" ON weed_strain_terpenes;
DROP POLICY IF EXISTS "Users can insert own weed strain terpenes" ON weed_strain_terpenes;
DROP POLICY IF EXISTS "Users can delete own weed strain terpenes" ON weed_strain_terpenes;

CREATE POLICY "Users can view own weed strain terpenes"
  ON weed_strain_terpenes FOR SELECT USING (
    auth.uid() = (SELECT user_id FROM weed_strains WHERE id = strain_id)
  );
CREATE POLICY "Users can insert own weed strain terpenes"
  ON weed_strain_terpenes FOR INSERT WITH CHECK (
    auth.uid() = (SELECT user_id FROM weed_strains WHERE id = strain_id)
  );
CREATE POLICY "Users can delete own weed strain terpenes"
  ON weed_strain_terpenes FOR DELETE USING (
    auth.uid() = (SELECT user_id FROM weed_strains WHERE id = strain_id)
  );

-- Item terpenes
CREATE TABLE IF NOT EXISTS weed_item_terpenes (
  item_id UUID NOT NULL REFERENCES weed_items(id) ON DELETE CASCADE,
  terpene_id UUID NOT NULL REFERENCES weed_terpenes(id) ON DELETE CASCADE,
  PRIMARY KEY (item_id, terpene_id)
);

ALTER TABLE weed_item_terpenes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own weed item terpenes" ON weed_item_terpenes;
DROP POLICY IF EXISTS "Users can insert own weed item terpenes" ON weed_item_terpenes;
DROP POLICY IF EXISTS "Users can delete own weed item terpenes" ON weed_item_terpenes;

CREATE POLICY "Users can view own weed item terpenes"
  ON weed_item_terpenes FOR SELECT USING (
    auth.uid() = (SELECT user_id FROM weed_items WHERE id = item_id)
  );
CREATE POLICY "Users can insert own weed item terpenes"
  ON weed_item_terpenes FOR INSERT WITH CHECK (
    auth.uid() = (SELECT user_id FROM weed_items WHERE id = item_id)
  );
CREATE POLICY "Users can delete own weed item terpenes"
  ON weed_item_terpenes FOR DELETE USING (
    auth.uid() = (SELECT user_id FROM weed_items WHERE id = item_id)
  );

-- Item context tags
CREATE TABLE IF NOT EXISTS weed_item_context_tags (
  item_id UUID NOT NULL REFERENCES weed_items(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES weed_context_tags(id) ON DELETE CASCADE,
  PRIMARY KEY (item_id, tag_id)
);

ALTER TABLE weed_item_context_tags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own weed item context tags" ON weed_item_context_tags;
DROP POLICY IF EXISTS "Users can insert own weed item context tags" ON weed_item_context_tags;
DROP POLICY IF EXISTS "Users can delete own weed item context tags" ON weed_item_context_tags;

CREATE POLICY "Users can view own weed item context tags"
  ON weed_item_context_tags FOR SELECT USING (
    auth.uid() = (SELECT user_id FROM weed_items WHERE id = item_id)
  );
CREATE POLICY "Users can insert own weed item context tags"
  ON weed_item_context_tags FOR INSERT WITH CHECK (
    auth.uid() = (SELECT user_id FROM weed_items WHERE id = item_id)
  );
CREATE POLICY "Users can delete own weed item context tags"
  ON weed_item_context_tags FOR DELETE USING (
    auth.uid() = (SELECT user_id FROM weed_items WHERE id = item_id)
  );

-- Optional migrations:
-- 1) Move legacy overall ratings into method_ratings by product type (does not overwrite existing method ratings).
-- 2) Clear legacy overall rating columns once migrated.
-- 3) Merge legacy pipe/blunt method ratings into "other".

-- 1) Legacy overall ratings -> method_ratings
-- WITH legacy AS (
--   SELECT
--     id,
--     CASE
--       WHEN product_type IN ('flower','preroll') THEN 'dry_herb_vape'
--       WHEN product_type IN ('cartridge','disposable') THEN 'vape_cart'
--       WHEN product_type = 'edible' THEN 'edible'
--       WHEN product_type = 'concentrate' THEN 'dab'
--       ELSE NULL
--     END AS method_key,
--     jsonb_strip_nulls(jsonb_build_object(
--       'effects', rating_effects,
--       'flavor', rating_flavor,
--       'comfortSideEffects', rating_comfort_side_effects,
--       'potencyControl', rating_potency_control,
--       'value', rating_value
--     )) AS ratings_json
--   FROM weed_items
--   WHERE rating_effects IS NOT NULL
--      OR rating_flavor IS NOT NULL
--      OR rating_comfort_side_effects IS NOT NULL
--      OR rating_potency_control IS NOT NULL
--      OR rating_value IS NOT NULL
-- )
-- UPDATE weed_items w
-- SET method_ratings = COALESCE(w.method_ratings, '{}'::jsonb)
--   || jsonb_build_object(legacy.method_key, legacy.ratings_json)
-- FROM legacy
-- WHERE w.id = legacy.id
--   AND legacy.method_key IS NOT NULL
--   AND legacy.ratings_json <> '{}'::jsonb
--   AND (w.method_ratings IS NULL OR NOT w.method_ratings ? legacy.method_key);

-- 2) Clear legacy overall rating columns (run after verifying migration)
-- UPDATE weed_items
-- SET rating_effects = NULL,
--     rating_flavor = NULL,
--     rating_comfort_side_effects = NULL,
--     rating_potency_control = NULL,
--     rating_value = NULL
-- WHERE rating_effects IS NOT NULL
--    OR rating_flavor IS NOT NULL
--    OR rating_comfort_side_effects IS NOT NULL
--    OR rating_potency_control IS NOT NULL
--    OR rating_value IS NOT NULL;

-- 3) Merge legacy pipe/blunt ratings into "other" and drop keys
-- UPDATE weed_items
-- SET method_ratings = (
--   jsonb_set(
--     COALESCE(method_ratings, '{}'::jsonb),
--     '{other}',
--     COALESCE(method_ratings->'pipe','{}'::jsonb)
--       || COALESCE(method_ratings->'blunt','{}'::jsonb)
--       || COALESCE(method_ratings->'other','{}'::jsonb),
--     true
--   ) - 'pipe' - 'blunt'
-- )
-- WHERE method_ratings ? 'pipe' OR method_ratings ? 'blunt';
