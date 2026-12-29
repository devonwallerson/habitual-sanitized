import type { DailyEntry } from "@/lib/daily-entries"
import { loadServerConfig } from "@/lib/config/server"
import {
  DEFAULT_DAILY_SUPPLEMENT_DEFINITIONS,
  isSupplementTaken,
  normalizeSupplementLogs,
  type DailySupplementDefinition,
  type SupplementData,
} from "@/lib/daily-settings"

export type DailyAssessment = {
  missingItems: string[]
  isComplete: boolean
  locationCount: number
}

export type DailyAssessmentOptions = {
  locationCount?: number | null
  appetiteTrackingEnabled?: boolean
  socialMediaTrackingEnabled?: boolean
  supplementDefinitions?: DailySupplementDefinition[] | null
  supplementLogs?: Record<string, SupplementData> | null
}

const serverConfig = loadServerConfig()
const eventCategoryById = new Map(
  (serverConfig.events ?? []).map((event) => [event.id, event.category])
)
const HEALTH_CONTEXT_CATEGORIES = new Set(["physical_activity", "health"])

export function buildDailyAssessment(
  entry: DailyEntry | null,
  options: DailyAssessmentOptions = {}
): DailyAssessment {
  const missingItems: string[] = []
  const locationCount =
    typeof options.locationCount === "number" ? options.locationCount : 0
  const appetiteEnabled = options.appetiteTrackingEnabled ?? true
  const socialEnabled = options.socialMediaTrackingEnabled ?? true
  const supplementDefinitions = options.supplementDefinitions ?? DEFAULT_DAILY_SUPPLEMENT_DEFINITIONS

  const hasWeight =
    typeof entry?.morning_weight_lbs === "number" &&
    Number.isFinite(entry.morning_weight_lbs) &&
    entry.morning_weight_lbs > 0
  if (!hasWeight) missingItems.push("Daily weight")

  if (appetiteEnabled) {
    const hasAppetite =
      typeof entry?.appetite_level === "number" &&
      Number.isFinite(entry.appetite_level)
    if (!hasAppetite) missingItems.push("Appetite")
  }

  if (socialEnabled) {
    const hasSocialMedia =
      typeof entry?.social_media_usage === "number" &&
      Number.isFinite(entry.social_media_usage)
    if (!hasSocialMedia) missingItems.push("Social media")
  }

  const supplementLogs = options.supplementLogs ?? normalizeSupplementLogs(entry?.supplements ?? null, supplementDefinitions)
  supplementDefinitions
    .filter((definition) => definition.required && definition.active)
    .forEach((definition) => {
      if (!isSupplementTaken(supplementLogs[definition.id])) {
        missingItems.push(definition.name)
      }
    })

  const hasMind =
    Boolean(entry?.mind_headline_word) ||
    (Array.isArray(entry?.mind_descriptors) && entry.mind_descriptors.length > 0) ||
    typeof entry?.mind_tone_score === "number" ||
    (Array.isArray(entry?.mood_tags) && entry.mood_tags.length > 0) ||
    (Array.isArray(entry?.thoughts) && entry.thoughts.length > 0)
  if (!hasMind) missingItems.push("Mind reflection")

  const hasEvents = Array.isArray(entry?.events) && entry?.events.length > 0
  if (!hasEvents) missingItems.push("Events")

  const hasHealthContext = Array.isArray(entry?.events)
    ? entry.events.some((event) =>
        HEALTH_CONTEXT_CATEGORIES.has(eventCategoryById.get(event.id) ?? "")
      )
    : false
  if (!hasHealthContext) missingItems.push("Fitness/health context")

  if (locationCount < 2) {
    missingItems.push(`Locations (need 2+, currently ${locationCount})`)
  }

  return {
    missingItems,
    isComplete: missingItems.length === 0,
    locationCount,
  }
}
