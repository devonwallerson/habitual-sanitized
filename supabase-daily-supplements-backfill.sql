-- Daily supplements backfill pack
-- Run manually in Supabase SQL Editor after `supabase-daily-supplements.sql`.
-- This migrates legacy JSON-backed supplement definitions/logs into the DB tables.

-- Backfill user-defined supplement definitions from legacy daily app settings.
WITH definition_source AS (
  SELECT
    user_id,
    jsonb_array_elements(settings->'supplement_definitions') AS definition
  FROM user_app_settings
  WHERE app_key = 'daily'
    AND jsonb_typeof(settings->'supplement_definitions') = 'array'
),
normalized AS (
  SELECT DISTINCT ON (
    user_id,
    COALESCE(
      NULLIF(definition->>'id', ''),
      trim(both '_' FROM regexp_replace(lower(coalesce(definition->>'name', '')), '[^a-z0-9]+', '_', 'g'))
    )
  )
    user_id,
    COALESCE(
      NULLIF(definition->>'id', ''),
      trim(both '_' FROM regexp_replace(lower(coalesce(definition->>'name', '')), '[^a-z0-9]+', '_', 'g'))
    ) AS supplement_key,
    trim(definition->>'name') AS name,
    CASE
      WHEN definition->>'trackingMode' IN ('toggle', 'scheduled', 'dose') THEN definition->>'trackingMode'
      ELSE 'toggle'
    END AS tracking_mode,
    ARRAY(
      SELECT slot
      FROM jsonb_array_elements_text(COALESCE(definition->'defaultSlots', '[]'::jsonb)) AS slot
      WHERE slot IN ('am', 'pm', 'as_needed')
    ) AS default_slots,
    NULLIF(trim(definition->>'unit'), '') AS unit,
    COALESCE((definition->>'active')::boolean, true) AS active,
    COALESCE((definition->>'required')::boolean, false) AS required,
    COALESCE((definition->>'sortOrder')::integer, 0) AS sort_order
  FROM definition_source
  WHERE trim(coalesce(definition->>'name', '')) <> ''
  ORDER BY
    user_id,
    COALESCE(
      NULLIF(definition->>'id', ''),
      trim(both '_' FROM regexp_replace(lower(coalesce(definition->>'name', '')), '[^a-z0-9]+', '_', 'g'))
    ),
    COALESCE((definition->>'sortOrder')::integer, 0)
)
INSERT INTO daily_supplement_definitions (
  user_id,
  supplement_key,
  name,
  tracking_mode,
  default_slots,
  unit,
  active,
  required,
  sort_order
)
SELECT
  user_id,
  supplement_key,
  name,
  tracking_mode,
  CASE
    WHEN COALESCE(array_length(default_slots, 1), 0) > 0 THEN default_slots
    WHEN tracking_mode = 'scheduled' THEN ARRAY['am', 'pm']::text[]
    ELSE ARRAY['am']::text[]
  END AS default_slots,
  unit,
  active,
  required,
  sort_order
FROM normalized
ON CONFLICT (user_id, supplement_key) DO UPDATE
SET
  name = EXCLUDED.name,
  tracking_mode = EXCLUDED.tracking_mode,
  default_slots = EXCLUDED.default_slots,
  unit = EXCLUDED.unit,
  active = EXCLUDED.active,
  required = EXCLUDED.required,
  sort_order = EXCLUDED.sort_order,
  updated_at = NOW();

-- Backfill legacy object-based supplement logs from `daily_entries.supplements`.
INSERT INTO daily_entry_supplements (
  entry_id,
  supplement_key,
  taken,
  amount,
  unit,
  slots,
  raw_data
)
SELECT
  de.id AS entry_id,
  legacy.supplement_key,
  COALESCE((legacy.payload->>'taken')::boolean, true) AS taken,
  CASE
    WHEN jsonb_typeof(legacy.payload->'amount') = 'number' THEN (legacy.payload->>'amount')::numeric
    WHEN jsonb_typeof(legacy.payload->'grams') = 'number' THEN (legacy.payload->>'grams')::numeric
    ELSE NULL
  END AS amount,
  NULLIF(legacy.payload->>'unit', '') AS unit,
  CASE
    WHEN jsonb_typeof(legacy.payload->'slots') = 'object' THEN legacy.payload->'slots'
    ELSE NULL
  END AS slots,
  legacy.payload AS raw_data
FROM daily_entries de
CROSS JOIN LATERAL (
  SELECT
    key AS supplement_key,
    CASE
      WHEN jsonb_typeof(value) = 'object' THEN value
      ELSE jsonb_build_object('taken', true)
    END AS payload
  FROM jsonb_each(de.supplements)
) AS legacy
WHERE jsonb_typeof(de.supplements) = 'object'
ON CONFLICT (entry_id, supplement_key) DO UPDATE
SET
  taken = EXCLUDED.taken,
  amount = EXCLUDED.amount,
  unit = EXCLUDED.unit,
  slots = EXCLUDED.slots,
  raw_data = EXCLUDED.raw_data,
  updated_at = NOW();

-- Backfill legacy array-based supplement logs from `daily_entries.supplements`.
INSERT INTO daily_entry_supplements (
  entry_id,
  supplement_key,
  taken,
  amount,
  unit,
  slots,
  raw_data
)
SELECT
  de.id AS entry_id,
  legacy.supplement_key,
  true AS taken,
  NULL AS amount,
  NULL AS unit,
  NULL AS slots,
  jsonb_build_object('taken', true) AS raw_data
FROM daily_entries de
CROSS JOIN LATERAL jsonb_array_elements_text(de.supplements) AS legacy(supplement_key)
WHERE jsonb_typeof(de.supplements) = 'array'
ON CONFLICT (entry_id, supplement_key) DO UPDATE
SET
  taken = EXCLUDED.taken,
  amount = EXCLUDED.amount,
  unit = EXCLUDED.unit,
  slots = EXCLUDED.slots,
  raw_data = EXCLUDED.raw_data,
  updated_at = NOW();
