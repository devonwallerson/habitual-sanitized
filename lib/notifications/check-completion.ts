import type { DailyEntry } from '@/lib/daily-entries'

export interface MissingFields {
  weight: boolean
  sleep: boolean
  mind: boolean
  events: boolean
  supplements: boolean
  locations: boolean
}

export interface CompletionCheckResult {
  isComplete: boolean
  missingFields: MissingFields
  missingFieldsList: string[]
  isWeightMissing: boolean
}

export interface CompletionCheckOptions {
  locationCount?: number | null
}

/**
 * Check if entry is complete and what fields are missing
 */
export function checkEntryCompletion(
  entry: DailyEntry | null,
  options: CompletionCheckOptions = {}
): CompletionCheckResult {
  const hasLocations = typeof options.locationCount === "number" ? options.locationCount > 0 : false

  if (!entry) {
    return {
      isComplete: false,
      missingFields: {
        weight: true,
        sleep: true,
        mind: true,
        events: true,
        supplements: true,
        locations: !hasLocations,
      },
      missingFieldsList: [
        'Weight',
        'Sleep',
        'Mind Reflection',
        'Events',
        'Supplements',
        'Locations',
      ],
      isWeightMissing: true,
    }
  }

  const hasSupplements = (() => {
    const supplements = entry.supplements
    if (!supplements) return false
    if (Array.isArray(supplements)) return supplements.length > 0
    if (typeof supplements === "object") {
      return Object.values(supplements).some((supp) => Boolean(supp?.taken))
    }
    return false
  })()

  const missingFields: MissingFields = {
    weight: !entry.morning_weight_lbs,
    sleep: !entry.sleep_duration_minutes,
    mind:
      !entry.mind_headline_word &&
      (entry.mind_descriptors?.length ?? 0) === 0 &&
      typeof entry.mind_tone_score !== "number" &&
      (!entry.mood_tags || entry.mood_tags.length === 0),
    events: !entry.events || entry.events.length === 0,
    supplements: !hasSupplements,
    locations: !hasLocations,
  }

  const missingFieldsList: string[] = []
  if (missingFields.weight) missingFieldsList.push('Weight')
  if (missingFields.sleep) missingFieldsList.push('Sleep')
  if (missingFields.mind) missingFieldsList.push('Mind Reflection')
  if (missingFields.events) missingFieldsList.push('Events')
  if (missingFields.supplements) missingFieldsList.push('Supplements')
  if (missingFields.locations) missingFieldsList.push('Locations')

  return {
    isComplete: missingFieldsList.length === 0,
    missingFields,
    missingFieldsList,
    isWeightMissing: missingFields.weight,
  }
}
