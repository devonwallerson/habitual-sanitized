export type MoodCategory = "happy" | "neutral" | "bad"
export type EventCategory =
  | "habit"
  | "vice"
  | "health"
  | "social"
  | "travel"
  | "physical_activity"
export type EventVisibility = "always" | "vice_only"
export type DrilldownType =
  | "usage"
  | "weed_usage"
  | "intensity"
  | "workout_type"
  | "libido"
  | "workout_quality"
  | "distance"
  | "duration"
  | "flight"
  | "road_trip"
  | "lodging"
  | "swim"
  | "sauna"
export type SymptomDrilldownType = "severity"

export interface EventConfigItem {
  id: string
  name: string
  category: EventCategory
  icon: string
  drilldownType?: DrilldownType
  visibility: EventVisibility
}

export interface MoodConfigItem {
  id: string
  name: string
  category: MoodCategory
}

export interface SymptomConfigItem {
  id: string
  name: string
  icon: string
  drilldownType?: SymptomDrilldownType
  severityOptions?: string[]
}

export interface HabitualConfig {
  events: EventConfigItem[]
  moods: MoodConfigItem[]
  symptoms: SymptomConfigItem[]
  thoughts: string[]
}
