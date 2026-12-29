-- Adds forced-induction flags used by Cars AI and the car editor.
-- Run manually in the Supabase SQL Editor.

ALTER TABLE cars
ADD COLUMN IF NOT EXISTS turbocharged_flag boolean NOT NULL DEFAULT false;

ALTER TABLE cars
ADD COLUMN IF NOT EXISTS supercharged_flag boolean NOT NULL DEFAULT false;
