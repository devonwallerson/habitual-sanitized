import { DailyEntry } from '@/lib/daily-entries'

export type CompletionStatus = 'complete' | 'partial-high' | 'partial-low' | 'incomplete'
export type CompletionColor = 'green' | 'orange-light' | 'orange-dark' | 'red'

export interface CompletionResult {
  percentage: number
  status: CompletionStatus
  color: CompletionColor
}

export interface CompletionOptions {
  locationCount?: number | null
}

/**
 * Calculate completion percentage and status for a daily entry
 */
export function calculateCompletion(entry: DailyEntry | null, options: CompletionOptions = {}): CompletionResult {
  if (!entry) {
    return { percentage: 0, status: 'incomplete', color: 'red' }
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

  const hasLocations = typeof options.locationCount === "number" ? options.locationCount > 0 : false
  const hasMindReflection =
    Boolean(entry.mind_headline_word) ||
    (entry.mind_descriptors?.length ?? 0) > 0 ||
    typeof entry.mind_tone_score === "number" ||
    (entry.mood_tags?.length ?? 0) > 0

  const fields = [
    entry.morning_weight_lbs,
    entry.sleep_duration_minutes,
    hasMindReflection,
    (entry.events?.length ?? 0) > 0,
    hasSupplements,
    hasLocations,
  ]
  
  const filledCount = fields.filter(f => f !== null && f !== undefined && f !== false).length
  const percentage = (filledCount / fields.length) * 100
  
  if (percentage >= 70) {
    return { percentage, status: 'complete', color: 'green' }
  } else if (percentage >= 60) {
    return { percentage, status: 'partial-high', color: 'orange-light' }
  } else if (percentage >= 30) {
    return { percentage, status: 'partial-low', color: 'orange-dark' }
  } else {
    return { percentage, status: 'incomplete', color: 'red' }
  }
}

/**
 * Check if entry was edited after the day ended
 */
export function wasEditedAfterDayEnd(entry: DailyEntry | null): boolean {
  if (!entry || !entry.last_edited_at || !entry.date) return false
  
  const dayEnd = new Date(entry.date)
  dayEnd.setHours(23, 59, 59, 999)
  
  return new Date(entry.last_edited_at) > dayEnd
}
