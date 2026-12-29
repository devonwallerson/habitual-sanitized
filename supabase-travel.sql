-- Travel trips schema (run manually in Supabase SQL editor)

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Trips
CREATE TABLE IF NOT EXISTS travel_trips (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  trip_type TEXT,
  rating NUMERIC,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT travel_trip_date_check CHECK (end_date >= start_date),
  CONSTRAINT travel_trip_type_check CHECK (trip_type IN ('road_trip','flight','mixed','staycation','local','other'))
);

CREATE INDEX IF NOT EXISTS idx_travel_trips_user_id ON travel_trips(user_id);
CREATE INDEX IF NOT EXISTS idx_travel_trips_start_date ON travel_trips(start_date);

CREATE TRIGGER update_travel_trips_updated_at
  BEFORE UPDATE ON travel_trips
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE travel_trips ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own travel trips"
  ON travel_trips FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own travel trips"
  ON travel_trips FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own travel trips"
  ON travel_trips FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own travel trips"
  ON travel_trips FOR DELETE USING (auth.uid() = user_id);

-- Trip locations
CREATE TABLE IF NOT EXISTS travel_trip_locations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  trip_id UUID NOT NULL REFERENCES travel_trips(id) ON DELETE CASCADE,
  place_id UUID REFERENCES places(id) ON DELETE SET NULL,
  role TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_travel_trip_locations_user_id ON travel_trip_locations(user_id);
CREATE INDEX IF NOT EXISTS idx_travel_trip_locations_trip_id ON travel_trip_locations(trip_id);

ALTER TABLE travel_trip_locations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own travel trip locations"
  ON travel_trip_locations FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own travel trip locations"
  ON travel_trip_locations FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own travel trip locations"
  ON travel_trip_locations FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own travel trip locations"
  ON travel_trip_locations FOR DELETE USING (auth.uid() = user_id);

-- Trip events
CREATE TABLE IF NOT EXISTS travel_trip_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  trip_id UUID NOT NULL REFERENCES travel_trips(id) ON DELETE CASCADE,
  event_id TEXT NOT NULL,
  event_date DATE,
  drilldown JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_travel_trip_events_user_id ON travel_trip_events(user_id);
CREATE INDEX IF NOT EXISTS idx_travel_trip_events_trip_id ON travel_trip_events(trip_id);

ALTER TABLE travel_trip_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own travel trip events"
  ON travel_trip_events FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own travel trip events"
  ON travel_trip_events FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own travel trip events"
  ON travel_trip_events FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own travel trip events"
  ON travel_trip_events FOR DELETE USING (auth.uid() = user_id);

-- Trip car links
CREATE TABLE IF NOT EXISTS travel_trip_car_links (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  trip_id UUID NOT NULL REFERENCES travel_trips(id) ON DELETE CASCADE,
  car_id UUID NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (trip_id, car_id)
);

CREATE INDEX IF NOT EXISTS idx_travel_trip_car_links_user_id ON travel_trip_car_links(user_id);
CREATE INDEX IF NOT EXISTS idx_travel_trip_car_links_trip_id ON travel_trip_car_links(trip_id);

ALTER TABLE travel_trip_car_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own travel trip car links"
  ON travel_trip_car_links FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own travel trip car links"
  ON travel_trip_car_links FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own travel trip car links"
  ON travel_trip_car_links FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own travel trip car links"
  ON travel_trip_car_links FOR DELETE USING (auth.uid() = user_id);
