export type ExportDatasetKey =
  | "daily_entries"
  | "daily_entry_locations"
  | "workout_entries"
  | "weed_items"
  | "weed_strains"
  | "weed_brands"
  | "places"
  | "gyms"

export type ExportField = {
  key: string
  label: string
}

export type ExportDataset = {
  key: ExportDatasetKey
  label: string
  description: string
  group: "core" | "reference"
  fields: ExportField[]
  friendlyFields?: ExportField[]
}

export const EXPORT_DATASETS: ExportDataset[] = [
  {
    key: "daily_entries",
    label: "Daily entries",
    description: "Daily tracker form data.",
    group: "core",
    fields: [
      { key: "id", label: "Entry ID" },
      { key: "date", label: "Date" },
      { key: "morning_weight_lbs", label: "Morning weight (lbs)" },
      { key: "oura_readiness", label: "Oura readiness score" },
      { key: "oura_sleep_score", label: "Oura sleep score" },
      { key: "oura_sleep_minutes", label: "Oura total sleep (minutes)" },
      { key: "oura_activity_score", label: "Oura activity score" },
      { key: "oura_steps", label: "Oura steps" },
      { key: "oura_sleep_start_at", label: "Oura sleep start" },
      { key: "oura_sleep_end_at", label: "Oura sleep end" },
      { key: "oura_updated_at", label: "Oura updated at" },
      { key: "protein_grams", label: "Protein (g)" },
      { key: "calories_in", label: "Calories in" },
      { key: "calories_out", label: "Calories out" },
      { key: "social_media_usage", label: "Social media usage" },
      { key: "appetite_level", label: "Appetite level" },
      { key: "energy_rating", label: "Energy rating" },
      { key: "stress_rating", label: "Stress rating" },
      { key: "focus_rating", label: "Focus rating" },
      { key: "productivity_rating", label: "Productivity rating" },
      { key: "sleep_duration_minutes", label: "Sleep duration (minutes)" },
      { key: "sleep_duration_source", label: "Sleep duration source" },
      { key: "supplements", label: "Supplements (json)" },
      { key: "mood_tags", label: "Mood tags" },
      { key: "symptoms", label: "Symptoms (json)" },
      { key: "events", label: "Events (json)" },
      { key: "thoughts", label: "Thoughts" },
      { key: "created_at", label: "Created at" },
      { key: "updated_at", label: "Updated at" },
    ],
  },
  {
    key: "daily_entry_locations",
    label: "Daily entry locations",
    description: "Places tagged on each daily entry.",
    group: "core",
    fields: [
      { key: "entry_id", label: "Entry ID" },
      { key: "place_id", label: "Place ID" },
    ],
    friendlyFields: [
      { key: "entry_date", label: "Entry date" },
      { key: "place_name", label: "Place name" },
    ],
  },
  {
    key: "workout_entries",
    label: "Workout entries",
    description: "Lift logs by program day.",
    group: "core",
    fields: [
      { key: "id", label: "Entry ID" },
      { key: "date", label: "Date" },
      { key: "program_day", label: "Program day" },
      { key: "lifts", label: "Lifts (json)" },
      { key: "gym_id", label: "Gym ID" },
      { key: "created_at", label: "Created at" },
      { key: "updated_at", label: "Updated at" },
    ],
    friendlyFields: [{ key: "gym_name", label: "Gym name" }],
  },
  {
    key: "weed_items",
    label: "Weed items",
    description: "Product + stash entries.",
    group: "core",
    fields: [
      { key: "id", label: "Item ID" },
      { key: "strain_id", label: "Strain ID" },
      { key: "brand_id", label: "Brand ID" },
      { key: "product_name", label: "Product name" },
      { key: "product_type", label: "Product type" },
      { key: "extraction_type", label: "Extraction type" },
      { key: "dispensary_place_id", label: "Dispensary place ID" },
      { key: "amount_grams", label: "Amount (grams)" },
      { key: "edible_mg_each", label: "Edible mg each" },
      { key: "edible_count", label: "Edible count" },
      { key: "thc_percent", label: "THC percent" },
      { key: "hardware_quality", label: "Hardware quality" },
      { key: "clogging_rate", label: "Clogging rate" },
      { key: "burn_quality", label: "Burn quality" },
      { key: "edible_duration", label: "Edible duration" },
      { key: "enjoyment_grade", label: "Enjoyment grade" },
      { key: "track_stash", label: "Track stash" },
      { key: "price", label: "Price" },
      { key: "purchase_date", label: "Purchase date" },
      { key: "end_date", label: "End date" },
      { key: "notes", label: "Notes" },
      { key: "photo_url", label: "Photo URL" },
      { key: "rating_effects", label: "Rating: effects" },
      { key: "rating_flavor", label: "Rating: flavor" },
      { key: "rating_comfort_side_effects", label: "Rating: comfort + side effects" },
      { key: "rating_potency_control", label: "Rating: potency + control" },
      { key: "rating_value", label: "Rating: value" },
      { key: "method_ratings", label: "Method ratings (json)" },
    ],
    friendlyFields: [
      { key: "strain_name", label: "Strain name" },
      { key: "brand_name", label: "Brand name" },
      { key: "dispensary_name", label: "Dispensary name" },
    ],
  },
  {
    key: "weed_strains",
    label: "Weed strains",
    description: "Strain library entries.",
    group: "reference",
    fields: [
      { key: "id", label: "Strain ID" },
      { key: "brand_id", label: "Brand ID" },
      { key: "name", label: "Name" },
      { key: "strain_type", label: "Strain type" },
      { key: "notes", label: "Notes" },
    ],
    friendlyFields: [{ key: "brand_name", label: "Brand name" }],
  },
  {
    key: "weed_brands",
    label: "Weed brands",
    description: "Brand library entries.",
    group: "reference",
    fields: [
      { key: "id", label: "Brand ID" },
      { key: "name", label: "Name" },
      { key: "notes", label: "Notes" },
      { key: "photo_url", label: "Photo URL" },
    ],
  },
  {
    key: "places",
    label: "Places",
    description: "Location tree nodes.",
    group: "reference",
    fields: [
      { key: "id", label: "Place ID" },
      { key: "name", label: "Name" },
      { key: "place_type", label: "Place type" },
      { key: "parent_id", label: "Parent ID" },
      { key: "poi_subtype", label: "POI subtype" },
      { key: "airport_code", label: "Airport code" },
      { key: "residency_status", label: "Residency status" },
      { key: "is_overnight", label: "Overnight stay" },
      { key: "is_frequent", label: "Frequent visit" },
      { key: "is_destination", label: "Destination" },
      { key: "notes", label: "Notes" },
      { key: "livability_grade", label: "Livability grade" },
      { key: "rating_aesthetics", label: "Rating: aesthetics" },
      { key: "rating_walkability", label: "Rating: walkability" },
      { key: "rating_car_feasibility", label: "Rating: car feasibility" },
      { key: "rating_safety", label: "Rating: safety" },
      { key: "rating_transit", label: "Rating: transit" },
      { key: "rating_vibes", label: "Rating: vibes" },
      { key: "rating_likeability", label: "Rating: likeability" },
      { key: "rating_affordability", label: "Rating: affordability" },
      { key: "rating_weather", label: "Rating: weather" },
      { key: "is_vacation", label: "Vacation flag" },
      { key: "vacation_score", label: "Vacation score" },
      { key: "city_type", label: "City type" },
    ],
    friendlyFields: [{ key: "parent_name", label: "Parent name" }],
  },
  {
    key: "gyms",
    label: "Gyms",
    description: "Gym profiles.",
    group: "reference",
    fields: [
      { key: "id", label: "Gym ID" },
      { key: "name", label: "Name" },
      { key: "brand", label: "Brand" },
      { key: "place_id", label: "Place ID" },
      { key: "amenities", label: "Amenities (json)" },
    ],
    friendlyFields: [{ key: "place_name", label: "Place name" }],
  },
]

export const EXPORT_DATASET_BY_KEY = Object.fromEntries(
  EXPORT_DATASETS.map((dataset) => [dataset.key, dataset])
) as Record<ExportDatasetKey, ExportDataset>
