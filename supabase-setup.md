# Supabase Database Setup for Habitual

## Overview
Based on your app structure, you'll need a Supabase database to store daily entries. Here's what you need to set up.

## 1. Create Supabase Project

1. Go to [supabase.com](https://supabase.com)
2. Sign up / Log in
3. Click "New Project"
4. Fill in:
   - Project name: `habitual` (or your choice)
   - Database password: (save this securely!)
   - Region: Choose closest to you
5. Wait for project to be created (~2 minutes)

## 2. Database Schema

Run this SQL in the Supabase SQL Editor (SQL Editor → New Query):

```sql
-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create daily_entries table
CREATE TABLE daily_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  
  -- Core metrics
  morning_weight_lbs NUMERIC(5,2),
  protein_grams INTEGER,
  calories_in INTEGER,
  calories_out INTEGER,
  social_media_usage INTEGER,
  sleep_duration_minutes INTEGER,
  
  -- Arrays/JSON fields
  supplements JSONB,   -- e.g., {"Creatine":{"taken":true,"grams":5},"Zinc":{"taken":true}}
  mood_tags TEXT[],    -- e.g., ["happy", "grateful", "anxious"]
  events JSONB,        -- Array of {id: string, drilldown?: {...}}
  thoughts TEXT[],     -- e.g., ["Finance", "Family", "Career"]
  
  -- Meta
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Ensure one entry per user per day
  UNIQUE(user_id, date)
);

-- Create index for faster lookups
CREATE INDEX idx_daily_entries_user_date ON daily_entries(user_id, date);
CREATE INDEX idx_daily_entries_date ON daily_entries(date DESC);

-- Function to auto-update updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger to auto-update updated_at
CREATE TRIGGER update_daily_entries_updated_at
  BEFORE UPDATE ON daily_entries
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Enable Row Level Security
ALTER TABLE daily_entries ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only see their own entries
CREATE POLICY "Users can view own entries"
  ON daily_entries
  FOR SELECT
  USING (auth.uid() = user_id);

-- Policy: Users can insert their own entries
CREATE POLICY "Users can insert own entries"
  ON daily_entries
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Policy: Users can update their own entries
CREATE POLICY "Users can update own entries"
  ON daily_entries
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Policy: Users can delete their own entries
CREATE POLICY "Users can delete own entries"
  ON daily_entries
  FOR DELETE
  USING (auth.uid() = user_id);

-- Create workout_entries table
CREATE TABLE workout_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  program_day TEXT NOT NULL,
  lifts JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, date, program_day)
);

CREATE INDEX idx_workout_entries_user_date ON workout_entries(user_id, date);

CREATE TRIGGER update_workout_entries_updated_at
  BEFORE UPDATE ON workout_entries
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE workout_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own workout entries"
  ON workout_entries
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own workout entries"
  ON workout_entries
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own workout entries"
  ON workout_entries
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own workout entries"
  ON workout_entries
  FOR DELETE
  USING (auth.uid() = user_id);

-- Create user_settings table
CREATE TABLE user_settings (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  vice_mode_enabled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TRIGGER update_user_settings_updated_at
  BEFORE UPDATE ON user_settings
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own settings"
  ON user_settings
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own settings"
  ON user_settings
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own settings"
  ON user_settings
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Create car_brands table
CREATE TABLE car_brands (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  logo_url TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, name)
);

CREATE INDEX idx_car_brands_user_id ON car_brands(user_id);
CREATE INDEX idx_car_brands_name ON car_brands(name);

CREATE TRIGGER update_car_brands_updated_at
  BEFORE UPDATE ON car_brands
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE car_brands ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own car brands"
  ON car_brands
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own car brands"
  ON car_brands
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own car brands"
  ON car_brands
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own car brands"
  ON car_brands
  FOR DELETE
  USING (auth.uid() = user_id);

-- Create cars table
CREATE TABLE cars (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES car_brands(id) ON DELETE RESTRICT,
  model TEXT NOT NULL,
  trim TEXT NOT NULL,
  model_year_start INT NOT NULL,
  model_year_end INT,
  is_current BOOLEAN NOT NULL DEFAULT false,
  generation TEXT,
  body_style TEXT NOT NULL,
  size_class TEXT NOT NULL,
  luxury_flag BOOLEAN NOT NULL DEFAULT false,
  premium_flag BOOLEAN NOT NULL DEFAULT false,
  sporty_flag BOOLEAN NOT NULL DEFAULT false,
  refresh_flag BOOLEAN NOT NULL DEFAULT false,
  powertrain TEXT NOT NULL,
  drivetrain TEXT NOT NULL,
  engine_displacement NUMERIC(5,1),
  engine_cylinders INT,
  engine_horsepower INT,
  engine_torque INT,
  zero_to_sixty NUMERIC(4,1),
  mpg_city NUMERIC(4,1),
  mpg_highway NUMERIC(4,1),
  mpg_combined NUMERIC(4,1),
  value_under_40k_under_40k_miles BOOLEAN NOT NULL DEFAULT false,
  photo_url TEXT,
  notes TEXT,
  rating_reliability NUMERIC(2,1),
  rating_looks_presence NUMERIC(2,1),
  rating_performance NUMERIC(2,1),
  rating_fuel_economy NUMERIC(2,1),
  rating_interior_tech NUMERIC(2,1),
  rating_driving_dynamics NUMERIC(2,1),
  rating_city_adaptability NUMERIC(2,1),
  rating_practicality NUMERIC(2,1),
  livability_grade TEXT,
  favorite_flag BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT cars_model_year_valid CHECK (
    (is_current AND model_year_end IS NULL) OR (NOT is_current AND model_year_end IS NOT NULL)
  ),
  CONSTRAINT cars_model_year_order CHECK (
    model_year_end IS NULL OR model_year_start <= model_year_end
  ),
  CONSTRAINT cars_tier_exclusive CHECK (NOT (luxury_flag AND premium_flag)),
  CONSTRAINT cars_body_style_check CHECK (body_style IN (
    'suv', 'sedan', 'coupe', 'hatchback', 'wagon', 'truck', 'convertible'
  )),
  CONSTRAINT cars_size_class_check CHECK (size_class IN (
    'subcompact', 'compact', 'midsize', 'full_size'
  )),
  CONSTRAINT cars_powertrain_check CHECK (powertrain IN (
    'gas', 'hybrid', 'phev', 'ev'
  )),
  CONSTRAINT cars_drivetrain_check CHECK (drivetrain IN (
    'fwd', 'awd', 'rwd', '4wd'
  )),
  CONSTRAINT cars_livability_grade_check CHECK (livability_grade IS NULL OR livability_grade IN (
    'A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-', 'F'
  )),
  CONSTRAINT cars_rating_reliability_check CHECK (
    rating_reliability IS NULL OR (
      rating_reliability >= 0 AND rating_reliability <= 5 AND mod(rating_reliability * 2, 1) = 0
    )
  ),
  CONSTRAINT cars_rating_looks_presence_check CHECK (
    rating_looks_presence IS NULL OR (
      rating_looks_presence >= 0 AND rating_looks_presence <= 5 AND mod(rating_looks_presence * 2, 1) = 0
    )
  ),
  CONSTRAINT cars_rating_performance_check CHECK (
    rating_performance IS NULL OR (
      rating_performance >= 0 AND rating_performance <= 5 AND mod(rating_performance * 2, 1) = 0
    )
  ),
  CONSTRAINT cars_rating_fuel_economy_check CHECK (
    rating_fuel_economy IS NULL OR (
      rating_fuel_economy >= 0 AND rating_fuel_economy <= 5 AND mod(rating_fuel_economy * 2, 1) = 0
    )
  ),
  CONSTRAINT cars_rating_interior_tech_check CHECK (
    rating_interior_tech IS NULL OR (
      rating_interior_tech >= 0 AND rating_interior_tech <= 5 AND mod(rating_interior_tech * 2, 1) = 0
    )
  ),
  CONSTRAINT cars_rating_driving_dynamics_check CHECK (
    rating_driving_dynamics IS NULL OR (
      rating_driving_dynamics >= 0 AND rating_driving_dynamics <= 5 AND mod(rating_driving_dynamics * 2, 1) = 0
    )
  ),
  CONSTRAINT cars_rating_city_adaptability_check CHECK (
    rating_city_adaptability IS NULL OR (
      rating_city_adaptability >= 0 AND rating_city_adaptability <= 5 AND mod(rating_city_adaptability * 2, 1) = 0
    )
  ),
  CONSTRAINT cars_rating_practicality_check CHECK (
    rating_practicality IS NULL OR (
      rating_practicality >= 0 AND rating_practicality <= 5 AND mod(rating_practicality * 2, 1) = 0
    )
  )
);

CREATE INDEX idx_cars_user_id ON cars(user_id);
CREATE INDEX idx_cars_brand_id ON cars(brand_id);
CREATE INDEX idx_cars_body_style ON cars(body_style);
CREATE INDEX idx_cars_size_class ON cars(size_class);
CREATE INDEX idx_cars_powertrain ON cars(powertrain);
CREATE INDEX idx_cars_drivetrain ON cars(drivetrain);
CREATE INDEX idx_cars_luxury_flag ON cars(luxury_flag);
CREATE INDEX idx_cars_premium_flag ON cars(premium_flag);
CREATE INDEX idx_cars_sporty_flag ON cars(sporty_flag);
CREATE INDEX idx_cars_model_year_start ON cars(model_year_start);

CREATE TRIGGER update_cars_updated_at
  BEFORE UPDATE ON cars
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE cars ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own cars"
  ON cars
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own cars"
  ON cars
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own cars"
  ON cars
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own cars"
  ON cars
  FOR DELETE
  USING (auth.uid() = user_id);

CREATE TABLE car_feature_tags (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, name)
);

CREATE INDEX idx_car_feature_tags_user_id ON car_feature_tags(user_id);
CREATE INDEX idx_car_feature_tags_name ON car_feature_tags(name);

CREATE TRIGGER update_car_feature_tags_updated_at
  BEFORE UPDATE ON car_feature_tags
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE car_feature_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own car feature tags"
  ON car_feature_tags
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own car feature tags"
  ON car_feature_tags
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own car feature tags"
  ON car_feature_tags
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own car feature tags"
  ON car_feature_tags
  FOR DELETE
  USING (auth.uid() = user_id);

CREATE TABLE car_diary_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  car_id UUID NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  vehicle_year INT NOT NULL,
  vehicle_name TEXT,
  owned_flag BOOLEAN NOT NULL DEFAULT false,
  primary_daily_driver BOOLEAN NOT NULL DEFAULT false,
  is_current BOOLEAN NOT NULL DEFAULT false,
  start_date DATE NOT NULL,
  start_precision TEXT NOT NULL,
  end_date DATE,
  end_precision TEXT,
  context_tags TEXT[] NOT NULL DEFAULT '{}',
  feature_tags TEXT[] NOT NULL DEFAULT '{}',
  owner_rating_comfort NUMERIC(2,1),
  owner_rating_long_drive_fatigue NUMERIC(2,1),
  owner_rating_usability NUMERIC(2,1),
  owner_rating_fun NUMERIC(2,1),
  owner_rating_preference NUMERIC(2,1),
  owner_notes TEXT,
  driving_feel_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT car_diary_dates_check CHECK (
    (is_current AND end_date IS NULL) OR (NOT is_current AND end_date IS NOT NULL)
  ),
  CONSTRAINT car_diary_date_order CHECK (
    end_date IS NULL OR start_date <= end_date
  ),
  CONSTRAINT car_diary_start_precision_check CHECK (
    start_precision IN ('day', 'month', 'year')
  ),
  CONSTRAINT car_diary_end_precision_check CHECK (
    end_precision IS NULL OR end_precision IN ('day', 'month', 'year')
  ),
  CONSTRAINT car_diary_context_tags_check CHECK (
    context_tags <@ ARRAY['daily_driver', 'family', 'friend', 'rental', 'current_fleet']
  ),
  CONSTRAINT car_diary_owner_rating_comfort_check CHECK (
    owner_rating_comfort IS NULL OR (
      owner_rating_comfort >= 0 AND owner_rating_comfort <= 5 AND mod(owner_rating_comfort * 2, 1) = 0
    )
  ),
  CONSTRAINT car_diary_owner_rating_long_drive_fatigue_check CHECK (
    owner_rating_long_drive_fatigue IS NULL OR (
      owner_rating_long_drive_fatigue >= 0 AND owner_rating_long_drive_fatigue <= 5 AND mod(owner_rating_long_drive_fatigue * 2, 1) = 0
    )
  ),
  CONSTRAINT car_diary_owner_rating_usability_check CHECK (
    owner_rating_usability IS NULL OR (
      owner_rating_usability >= 0 AND owner_rating_usability <= 5 AND mod(owner_rating_usability * 2, 1) = 0
    )
  ),
  CONSTRAINT car_diary_owner_rating_fun_check CHECK (
    owner_rating_fun IS NULL OR (
      owner_rating_fun >= 0 AND owner_rating_fun <= 5 AND mod(owner_rating_fun * 2, 1) = 0
    )
  ),
  CONSTRAINT car_diary_owner_rating_preference_check CHECK (
    owner_rating_preference IS NULL OR (
      owner_rating_preference >= 0 AND owner_rating_preference <= 5 AND mod(owner_rating_preference * 2, 1) = 0
    )
  )
);

CREATE INDEX idx_car_diary_entries_user_id ON car_diary_entries(user_id);
CREATE INDEX idx_car_diary_entries_car_id ON car_diary_entries(car_id);
CREATE INDEX idx_car_diary_entries_start_date ON car_diary_entries(start_date);
CREATE INDEX idx_car_diary_entries_is_current ON car_diary_entries(is_current);
CREATE INDEX idx_car_diary_entries_primary_driver ON car_diary_entries(primary_daily_driver);

CREATE TRIGGER update_car_diary_entries_updated_at
  BEFORE UPDATE ON car_diary_entries
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE car_diary_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own car diary entries"
  ON car_diary_entries
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own car diary entries"
  ON car_diary_entries
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own car diary entries"
  ON car_diary_entries
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own car diary entries"
  ON car_diary_entries
  FOR DELETE
  USING (auth.uid() = user_id);
```

## 3. Data Structure Notes

### Events JSONB Format
Events are stored as JSONB array. Each event has an `id` and optional `drilldown` object:
```json
[
  { "id": "weed", "drilldown": { "type": "usage", "value": "high" } },
  { "id": "upper_a", "drilldown": { "type": "workout_quality", "value": "good" } },
  { "id": "sex", "drilldown": { "type": "libido", "value": "medium" } },
  { "id": "therapy" }
]
```
- `id`: string (e.g., "weed", "workout", "sex", "alcohol")
- `drilldown`: optional object with:
  - `type`: "usage" | "libido" | "workout_quality"
  - `value`: 
    - For "usage" or "libido": "low" | "medium" | "high" | "wake_and_bake" (usage only)
    - For "workout_quality": "good" | "mid" | "bad"

### Arrays
- `supplements`: `{"Creatine":{"taken":true,"grams":5},"Zinc":{"taken":true}}`
- `mood_tags`: `["happy", "grateful", "anxious"]`
- `thoughts`: `["Finance", "Family", "Career"]`

### Cars Notes
- Personal score is computed from the eight rating fields (including fuel economy): `round((avg / 5) * 100)`.
- Ratings allow 0-5 in 0.5 steps; store null when unrated.
- `model_year_end` is required unless `is_current` is true.
- `premium_flag` and `luxury_flag` are mutually exclusive.
- `photo_url` accepts any external URL for MVP.
- `favorite_flag` powers the Car Encyclopedia top 10 (checkbox in the UI).
- Owner score uses Personal ratings plus ownership ratings (comfort, long-drive fatigue, usability, fun, preference).

## 3.1 Migration Notes (Existing Projects)

If you already created the `daily_entries` table:

```sql
-- Convert supplements from TEXT[] to JSONB (optional data migration)
ALTER TABLE daily_entries
  ALTER COLUMN supplements TYPE JSONB
  USING to_jsonb(supplements);

-- Optional: remove Oura columns if you no longer use them
ALTER TABLE daily_entries
  DROP COLUMN IF EXISTS oura_readiness,
  DROP COLUMN IF EXISTS oura_sleep_score;

-- Add social media usage slider (0–10)
ALTER TABLE daily_entries
  ADD COLUMN IF NOT EXISTS social_media_usage INTEGER;

-- Optional: consolidate recovery program days
-- If you previously used swim_sport/run_walk, migrate to active_recovery
UPDATE workout_entries
SET program_day = 'active_recovery'
WHERE program_day IN ('swim_sport', 'run_walk');
```

## 3.2 Cars Migration Notes (Existing Projects)

If you already have the core tables and want to add Cars:

```sql
-- Cars tables + policies (safe to run with IF NOT EXISTS)
CREATE TABLE IF NOT EXISTS car_brands (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  logo_url TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, name)
);

CREATE INDEX IF NOT EXISTS idx_car_brands_user_id ON car_brands(user_id);
CREATE INDEX IF NOT EXISTS idx_car_brands_name ON car_brands(name);

CREATE TRIGGER update_car_brands_updated_at
  BEFORE UPDATE ON car_brands
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE car_brands ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own car brands"
  ON car_brands
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own car brands"
  ON car_brands
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own car brands"
  ON car_brands
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own car brands"
  ON car_brands
  FOR DELETE
  USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS cars (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES car_brands(id) ON DELETE RESTRICT,
  model TEXT NOT NULL,
  trim TEXT NOT NULL,
  model_year_start INT NOT NULL,
  model_year_end INT,
  is_current BOOLEAN NOT NULL DEFAULT false,
  generation TEXT,
  body_style TEXT NOT NULL,
  size_class TEXT NOT NULL,
  luxury_flag BOOLEAN NOT NULL DEFAULT false,
  premium_flag BOOLEAN NOT NULL DEFAULT false,
  sporty_flag BOOLEAN NOT NULL DEFAULT false,
  refresh_flag BOOLEAN NOT NULL DEFAULT false,
  powertrain TEXT NOT NULL,
  drivetrain TEXT NOT NULL,
  engine_displacement NUMERIC(5,1),
  engine_cylinders INT,
  engine_horsepower INT,
  engine_torque INT,
  zero_to_sixty NUMERIC(4,1),
  mpg_city NUMERIC(4,1),
  mpg_highway NUMERIC(4,1),
  mpg_combined NUMERIC(4,1),
  value_under_40k_under_40k_miles BOOLEAN NOT NULL DEFAULT false,
  photo_url TEXT,
  notes TEXT,
  rating_reliability NUMERIC(2,1),
  rating_looks_presence NUMERIC(2,1),
  rating_performance NUMERIC(2,1),
  rating_fuel_economy NUMERIC(2,1),
  rating_interior_tech NUMERIC(2,1),
  rating_driving_dynamics NUMERIC(2,1),
  rating_city_adaptability NUMERIC(2,1),
  rating_practicality NUMERIC(2,1),
  livability_grade TEXT,
  favorite_flag BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT cars_model_year_valid CHECK (
    (is_current AND model_year_end IS NULL) OR (NOT is_current AND model_year_end IS NOT NULL)
  ),
  CONSTRAINT cars_model_year_order CHECK (
    model_year_end IS NULL OR model_year_start <= model_year_end
  ),
  CONSTRAINT cars_tier_exclusive CHECK (NOT (luxury_flag AND premium_flag)),
  CONSTRAINT cars_body_style_check CHECK (body_style IN (
    'suv', 'sedan', 'coupe', 'hatchback', 'wagon', 'truck', 'convertible'
  )),
  CONSTRAINT cars_size_class_check CHECK (size_class IN (
    'subcompact', 'compact', 'midsize', 'full_size'
  )),
  CONSTRAINT cars_powertrain_check CHECK (powertrain IN (
    'gas', 'hybrid', 'phev', 'ev'
  )),
  CONSTRAINT cars_drivetrain_check CHECK (drivetrain IN (
    'fwd', 'awd', 'rwd', '4wd'
  )),
  CONSTRAINT cars_livability_grade_check CHECK (livability_grade IS NULL OR livability_grade IN (
    'A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-', 'F'
  )),
  CONSTRAINT cars_rating_reliability_check CHECK (
    rating_reliability IS NULL OR (
      rating_reliability >= 0 AND rating_reliability <= 5 AND mod(rating_reliability * 2, 1) = 0
    )
  ),
  CONSTRAINT cars_rating_looks_presence_check CHECK (
    rating_looks_presence IS NULL OR (
      rating_looks_presence >= 0 AND rating_looks_presence <= 5 AND mod(rating_looks_presence * 2, 1) = 0
    )
  ),
  CONSTRAINT cars_rating_performance_check CHECK (
    rating_performance IS NULL OR (
      rating_performance >= 0 AND rating_performance <= 5 AND mod(rating_performance * 2, 1) = 0
    )
  ),
  CONSTRAINT cars_rating_fuel_economy_check CHECK (
    rating_fuel_economy IS NULL OR (
      rating_fuel_economy >= 0 AND rating_fuel_economy <= 5 AND mod(rating_fuel_economy * 2, 1) = 0
    )
  ),
  CONSTRAINT cars_rating_interior_tech_check CHECK (
    rating_interior_tech IS NULL OR (
      rating_interior_tech >= 0 AND rating_interior_tech <= 5 AND mod(rating_interior_tech * 2, 1) = 0
    )
  ),
  CONSTRAINT cars_rating_driving_dynamics_check CHECK (
    rating_driving_dynamics IS NULL OR (
      rating_driving_dynamics >= 0 AND rating_driving_dynamics <= 5 AND mod(rating_driving_dynamics * 2, 1) = 0
    )
  ),
  CONSTRAINT cars_rating_city_adaptability_check CHECK (
    rating_city_adaptability IS NULL OR (
      rating_city_adaptability >= 0 AND rating_city_adaptability <= 5 AND mod(rating_city_adaptability * 2, 1) = 0
    )
  ),
  CONSTRAINT cars_rating_practicality_check CHECK (
    rating_practicality IS NULL OR (
      rating_practicality >= 0 AND rating_practicality <= 5 AND mod(rating_practicality * 2, 1) = 0
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_cars_user_id ON cars(user_id);
CREATE INDEX IF NOT EXISTS idx_cars_brand_id ON cars(brand_id);
CREATE INDEX IF NOT EXISTS idx_cars_body_style ON cars(body_style);
CREATE INDEX IF NOT EXISTS idx_cars_size_class ON cars(size_class);
CREATE INDEX IF NOT EXISTS idx_cars_powertrain ON cars(powertrain);
CREATE INDEX IF NOT EXISTS idx_cars_drivetrain ON cars(drivetrain);
CREATE INDEX IF NOT EXISTS idx_cars_luxury_flag ON cars(luxury_flag);
CREATE INDEX IF NOT EXISTS idx_cars_premium_flag ON cars(premium_flag);
CREATE INDEX IF NOT EXISTS idx_cars_sporty_flag ON cars(sporty_flag);
CREATE INDEX IF NOT EXISTS idx_cars_model_year_start ON cars(model_year_start);

CREATE TRIGGER update_cars_updated_at
  BEFORE UPDATE ON cars
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE cars ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own cars"
  ON cars
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own cars"
  ON cars
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own cars"
  ON cars
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own cars"
  ON cars
  FOR DELETE
  USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS car_feature_tags (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, name)
);

CREATE INDEX IF NOT EXISTS idx_car_feature_tags_user_id ON car_feature_tags(user_id);
CREATE INDEX IF NOT EXISTS idx_car_feature_tags_name ON car_feature_tags(name);

CREATE TRIGGER update_car_feature_tags_updated_at
  BEFORE UPDATE ON car_feature_tags
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE car_feature_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own car feature tags"
  ON car_feature_tags
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own car feature tags"
  ON car_feature_tags
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own car feature tags"
  ON car_feature_tags
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own car feature tags"
  ON car_feature_tags
  FOR DELETE
  USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS car_diary_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  car_id UUID NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  vehicle_year INT NOT NULL,
  vehicle_name TEXT,
  owned_flag BOOLEAN NOT NULL DEFAULT false,
  primary_daily_driver BOOLEAN NOT NULL DEFAULT false,
  is_current BOOLEAN NOT NULL DEFAULT false,
  start_date DATE NOT NULL,
  start_precision TEXT NOT NULL,
  end_date DATE,
  end_precision TEXT,
  context_tags TEXT[] NOT NULL DEFAULT '{}',
  feature_tags TEXT[] NOT NULL DEFAULT '{}',
  owner_rating_comfort NUMERIC(2,1),
  owner_rating_long_drive_fatigue NUMERIC(2,1),
  owner_rating_usability NUMERIC(2,1),
  owner_rating_fun NUMERIC(2,1),
  owner_rating_preference NUMERIC(2,1),
  owner_notes TEXT,
  driving_feel_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT car_diary_dates_check CHECK (
    (is_current AND end_date IS NULL) OR (NOT is_current AND end_date IS NOT NULL)
  ),
  CONSTRAINT car_diary_date_order CHECK (
    end_date IS NULL OR start_date <= end_date
  ),
  CONSTRAINT car_diary_start_precision_check CHECK (
    start_precision IN ('day', 'month', 'year')
  ),
  CONSTRAINT car_diary_end_precision_check CHECK (
    end_precision IS NULL OR end_precision IN ('day', 'month', 'year')
  ),
  CONSTRAINT car_diary_context_tags_check CHECK (
    context_tags <@ ARRAY['daily_driver', 'family', 'friend', 'rental', 'current_fleet']
  ),
  CONSTRAINT car_diary_owner_rating_comfort_check CHECK (
    owner_rating_comfort IS NULL OR (
      owner_rating_comfort >= 0 AND owner_rating_comfort <= 5 AND mod(owner_rating_comfort * 2, 1) = 0
    )
  ),
  CONSTRAINT car_diary_owner_rating_long_drive_fatigue_check CHECK (
    owner_rating_long_drive_fatigue IS NULL OR (
      owner_rating_long_drive_fatigue >= 0 AND owner_rating_long_drive_fatigue <= 5 AND mod(owner_rating_long_drive_fatigue * 2, 1) = 0
    )
  ),
  CONSTRAINT car_diary_owner_rating_usability_check CHECK (
    owner_rating_usability IS NULL OR (
      owner_rating_usability >= 0 AND owner_rating_usability <= 5 AND mod(owner_rating_usability * 2, 1) = 0
    )
  ),
  CONSTRAINT car_diary_owner_rating_fun_check CHECK (
    owner_rating_fun IS NULL OR (
      owner_rating_fun >= 0 AND owner_rating_fun <= 5 AND mod(owner_rating_fun * 2, 1) = 0
    )
  ),
  CONSTRAINT car_diary_owner_rating_preference_check CHECK (
    owner_rating_preference IS NULL OR (
      owner_rating_preference >= 0 AND owner_rating_preference <= 5 AND mod(owner_rating_preference * 2, 1) = 0
    )
  )
);

ALTER TABLE car_diary_entries
  ADD COLUMN IF NOT EXISTS owner_rating_preference NUMERIC(2,1);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'car_diary_owner_rating_preference_check'
  ) THEN
    ALTER TABLE car_diary_entries
      ADD CONSTRAINT car_diary_owner_rating_preference_check CHECK (
        owner_rating_preference IS NULL OR (
          owner_rating_preference >= 0 AND owner_rating_preference <= 5 AND mod(owner_rating_preference * 2, 1) = 0
        )
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_car_diary_entries_user_id ON car_diary_entries(user_id);
CREATE INDEX IF NOT EXISTS idx_car_diary_entries_car_id ON car_diary_entries(car_id);
CREATE INDEX IF NOT EXISTS idx_car_diary_entries_start_date ON car_diary_entries(start_date);
CREATE INDEX IF NOT EXISTS idx_car_diary_entries_is_current ON car_diary_entries(is_current);
CREATE INDEX IF NOT EXISTS idx_car_diary_entries_primary_driver ON car_diary_entries(primary_daily_driver);

CREATE TRIGGER update_car_diary_entries_updated_at
  BEFORE UPDATE ON car_diary_entries
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE car_diary_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own car diary entries"
  ON car_diary_entries
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own car diary entries"
  ON car_diary_entries
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own car diary entries"
  ON car_diary_entries
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own car diary entries"
  ON car_diary_entries
  FOR DELETE
  USING (auth.uid() = user_id);
```

If you already ran the earlier Cars schema that used `favorite_rank`, run this patch:

```sql
ALTER TABLE cars
  ADD COLUMN IF NOT EXISTS favorite_flag BOOLEAN NOT NULL DEFAULT false;

UPDATE cars
SET favorite_flag = true
WHERE favorite_rank IS NOT NULL;

ALTER TABLE cars DROP CONSTRAINT IF EXISTS cars_favorite_rank_check;
ALTER TABLE cars DROP COLUMN IF EXISTS favorite_rank;
DROP INDEX IF EXISTS idx_cars_favorite_rank;
```

If you need to add the new Personal rating dimension for practicality:

```sql
ALTER TABLE cars
  ADD COLUMN IF NOT EXISTS engine_displacement NUMERIC(5,1),
  ADD COLUMN IF NOT EXISTS engine_cylinders INT,
  ADD COLUMN IF NOT EXISTS engine_horsepower INT,
  ADD COLUMN IF NOT EXISTS engine_torque INT,
  ADD COLUMN IF NOT EXISTS rating_fuel_economy NUMERIC(2,1);

ALTER TABLE cars
  ADD COLUMN IF NOT EXISTS rating_practicality NUMERIC(2,1);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'cars_rating_fuel_economy_check'
  ) THEN
    ALTER TABLE cars
      ADD CONSTRAINT cars_rating_fuel_economy_check CHECK (
        rating_fuel_economy IS NULL OR (
          rating_fuel_economy >= 0 AND rating_fuel_economy <= 5 AND mod(rating_fuel_economy * 2, 1) = 0
        )
      );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'cars_rating_practicality_check'
  ) THEN
    ALTER TABLE cars
      ADD CONSTRAINT cars_rating_practicality_check CHECK (
        rating_practicality IS NULL OR (
          rating_practicality >= 0 AND rating_practicality <= 5 AND mod(rating_practicality * 2, 1) = 0
        )
      );
  END IF;
END $$;
```

If you already have cars and want to add the driving diary tables:

```sql
CREATE TABLE IF NOT EXISTS car_feature_tags (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, name)
);

CREATE INDEX IF NOT EXISTS idx_car_feature_tags_user_id ON car_feature_tags(user_id);
CREATE INDEX IF NOT EXISTS idx_car_feature_tags_name ON car_feature_tags(name);

CREATE TRIGGER update_car_feature_tags_updated_at
  BEFORE UPDATE ON car_feature_tags
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE car_feature_tags ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own car feature tags"
  ON car_feature_tags
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own car feature tags"
  ON car_feature_tags
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own car feature tags"
  ON car_feature_tags
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own car feature tags"
  ON car_feature_tags
  FOR DELETE
  USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS car_diary_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  car_id UUID NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  vehicle_year INT NOT NULL,
  vehicle_name TEXT,
  owned_flag BOOLEAN NOT NULL DEFAULT false,
  primary_daily_driver BOOLEAN NOT NULL DEFAULT false,
  is_current BOOLEAN NOT NULL DEFAULT false,
  start_date DATE NOT NULL,
  start_precision TEXT NOT NULL,
  end_date DATE,
  end_precision TEXT,
  context_tags TEXT[] NOT NULL DEFAULT '{}',
  feature_tags TEXT[] NOT NULL DEFAULT '{}',
  owner_rating_comfort NUMERIC(2,1),
  owner_rating_long_drive_fatigue NUMERIC(2,1),
  owner_rating_usability NUMERIC(2,1),
  owner_rating_fun NUMERIC(2,1),
  owner_rating_preference NUMERIC(2,1),
  owner_notes TEXT,
  driving_feel_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT car_diary_dates_check CHECK (
    (is_current AND end_date IS NULL) OR (NOT is_current AND end_date IS NOT NULL)
  ),
  CONSTRAINT car_diary_date_order CHECK (
    end_date IS NULL OR start_date <= end_date
  ),
  CONSTRAINT car_diary_start_precision_check CHECK (
    start_precision IN ('day', 'month', 'year')
  ),
  CONSTRAINT car_diary_end_precision_check CHECK (
    end_precision IS NULL OR end_precision IN ('day', 'month', 'year')
  ),
  CONSTRAINT car_diary_context_tags_check CHECK (
    context_tags <@ ARRAY['daily_driver', 'family', 'friend', 'rental', 'current_fleet']
  ),
  CONSTRAINT car_diary_owner_rating_comfort_check CHECK (
    owner_rating_comfort IS NULL OR (
      owner_rating_comfort >= 0 AND owner_rating_comfort <= 5 AND mod(owner_rating_comfort * 2, 1) = 0
    )
  ),
  CONSTRAINT car_diary_owner_rating_long_drive_fatigue_check CHECK (
    owner_rating_long_drive_fatigue IS NULL OR (
      owner_rating_long_drive_fatigue >= 0 AND owner_rating_long_drive_fatigue <= 5 AND mod(owner_rating_long_drive_fatigue * 2, 1) = 0
    )
  ),
  CONSTRAINT car_diary_owner_rating_usability_check CHECK (
    owner_rating_usability IS NULL OR (
      owner_rating_usability >= 0 AND owner_rating_usability <= 5 AND mod(owner_rating_usability * 2, 1) = 0
    )
  ),
  CONSTRAINT car_diary_owner_rating_fun_check CHECK (
    owner_rating_fun IS NULL OR (
      owner_rating_fun >= 0 AND owner_rating_fun <= 5 AND mod(owner_rating_fun * 2, 1) = 0
    )
  ),
  CONSTRAINT car_diary_owner_rating_preference_check CHECK (
    owner_rating_preference IS NULL OR (
      owner_rating_preference >= 0 AND owner_rating_preference <= 5 AND mod(owner_rating_preference * 2, 1) = 0
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_car_diary_entries_user_id ON car_diary_entries(user_id);
CREATE INDEX IF NOT EXISTS idx_car_diary_entries_car_id ON car_diary_entries(car_id);
CREATE INDEX IF NOT EXISTS idx_car_diary_entries_start_date ON car_diary_entries(start_date);
CREATE INDEX IF NOT EXISTS idx_car_diary_entries_is_current ON car_diary_entries(is_current);
CREATE INDEX IF NOT EXISTS idx_car_diary_entries_primary_driver ON car_diary_entries(primary_daily_driver);

CREATE TRIGGER update_car_diary_entries_updated_at
  BEFORE UPDATE ON car_diary_entries
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE car_diary_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own car diary entries"
  ON car_diary_entries
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own car diary entries"
  ON car_diary_entries
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own car diary entries"
  ON car_diary_entries
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own car diary entries"
  ON car_diary_entries
  FOR DELETE
  USING (auth.uid() = user_id);
```

## 4. Install Supabase Client

```bash
npm install @supabase/supabase-js
```

## 5. Environment Variables

Create `.env.local` in your project root:

```env
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

Get these from: Supabase Dashboard → Settings → API

## 6. Supabase Client Setup

The Supabase clients are already set up in:
- `lib/supabase-client.ts` - For client components
- `lib/supabase-server.ts` - For server components/API routes
- `middleware.ts` - For route protection

These use `@supabase/ssr` for proper Next.js App Router integration.

## 7. Next Steps

## Notes

- **Locking**: Entry locking (preventing edits after midnight) is handled in the UI only, not in the database
- **Weight**: Stored in pounds (lbs), not kilograms

## Next Steps

After setup, you'll need to:
1. Set up authentication (email/password or magic link)
2. Create API functions to save/load daily entries
3. Add auto-save functionality
4. Implement the "locked after midnight" UI logic

Would you like me to create the API functions and integration code next?
