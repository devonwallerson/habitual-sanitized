import type { SupplementData } from "@/lib/daily-settings"
import type { DailyBodyStateEntry } from "@/lib/daily-reflection"

export interface DailyEntry {
  id: string
  user_id: string
  date: string
  morning_weight_lbs: number | null
  oura_readiness: number | null
  oura_sleep_score: number | null
  oura_sleep_minutes: number | null
  oura_activity_score: number | null
  oura_steps: number | null
  oura_sleep_start_at: string | null
  oura_sleep_end_at: string | null
  oura_updated_at: string | null
  protein_grams: number | null
  calories_in: number | null
  calories_out: number | null
  social_media_usage: number | null
  appetite_level: number | null
  energy_rating: number | null
  stress_rating: number | null
  focus_rating: number | null
  productivity_rating: number | null
  sleep_duration_minutes: number | null
  sleep_duration_source: "manual" | "oura" | null
  oura_nap_minutes: number | null
  sleep_total_minutes: number | null
  supplements: string[] | { [key: string]: SupplementData } | null // Support both old (string[]) and new (object) formats
  mind_headline_word?: string | null
  mind_descriptors?: string[] | null
  mind_tone_score?: number | null
  mind_note?: string | null
  primary_mood_tag: string | null
  mood_modifiers: string[] | null
  mood_intensity: number | null
  mood_tags: string[] | null
  body_state?: DailyBodyStateEntry[] | null
  symptoms: Array<{ id: string; severity?: string; trigger?: string | null; timing?: string | null; note?: string | null }> | null
  events: Array<{
    id: string
    gymId?: string | null
    drilldown?: {
      type: string
      value:
        | string
        | { legs?: Array<{ from: string | null; to: string | null }> }
        | { start?: string | null; end?: string | null; stops?: Array<string | null>; durationHours?: number | null }
        | { minutes?: number | null }
        | { intensity?: "low" | "medium" | "high" | null; durationMinutes?: number | null }
        | {
            usageLevel?: "low" | "medium" | "high" | "wake_and_bake" | null
            entries?: Array<{ strainId: string | null; methods: string[] }>
          }
    }
  }> | null
  thoughts: string[] | null
  thought_priorities: string[] | null
  created_at: string
  updated_at: string
  last_edited_at?: string | null
}
