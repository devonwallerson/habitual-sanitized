import type { DailySymptomDefinition } from "@/lib/daily-settings"

export const DAILY_MIND_TONE_OPTIONS = [
  { value: 1, label: "Rough", tone: "border-rose-500/40 bg-rose-500/10 text-rose-200" },
  { value: 2, label: "Low", tone: "border-orange-500/40 bg-orange-500/10 text-orange-200" },
  { value: 3, label: "Mixed", tone: "border-amber-500/40 bg-amber-500/10 text-amber-200" },
  { value: 4, label: "Good", tone: "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" },
  { value: 5, label: "Strong", tone: "border-sky-500/40 bg-sky-500/10 text-sky-200" },
] as const

export const DAILY_BODY_STATE_TRIGGER_OPTIONS = [
  { id: "travel_day", label: "Travel day" },
  { id: "restaurant", label: "Restaurant" },
  { id: "poor_sleep", label: "Poor sleep" },
  { id: "workout", label: "Workout" },
  { id: "weather_allergy", label: "Weather / allergy" },
  { id: "stress", label: "Stress" },
  { id: "dehydration", label: "Dehydration" },
  { id: "late_meal", label: "Late meal" },
] as const

export const DAILY_BODY_STATE_TIMING_OPTIONS = [
  { id: "morning", label: "Morning" },
  { id: "afternoon", label: "Afternoon" },
  { id: "evening", label: "Evening" },
  { id: "night", label: "Night" },
  { id: "all_day", label: "All day" },
] as const

export const DAILY_BODY_STATE_SEVERITY_OPTIONS = [
  { id: "low", label: "Low", tone: "bg-yellow-400" },
  { id: "medium", label: "Medium", tone: "bg-orange-500" },
  { id: "high", label: "High", tone: "bg-red-500" },
] as const

export type DailyMindState = {
  headlineWord: string
  descriptors: string[]
  toneScore: number | null
  note: string
}

export type DailyBodyStateSeverity =
  | "low"
  | "medium"
  | "high"
  | "light"
  | "moderate"
  | "extreme"
  | "throw_up"

export type DailyBodyStateEntry = {
  id: string
  severity?: DailyBodyStateSeverity
  trigger?: string | null
  timing?: string | null
  note?: string | null
}

type MoodLookupItem = {
  id: string
  name: string
}

const BODY_STATE_SEVERITIES = new Set<DailyBodyStateSeverity>([
  "low",
  "medium",
  "high",
  "light",
  "moderate",
  "extreme",
  "throw_up",
])

const normalizeToken = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/['"]/g, "")
    .replace(/\s+/g, " ")

const normalizeText = (value: unknown) => (typeof value === "string" ? value.trim() : "")

const normalizeWords = (value: unknown) => {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  return value.reduce<string[]>((acc, item) => {
    const next = normalizeText(item)
    if (!next) return acc
    const key = normalizeToken(next)
    if (!key || seen.has(key)) return acc
    seen.add(key)
    acc.push(next)
    return acc
  }, [])
}

const normalizeToneScore = (value: unknown) => {
  if (typeof value !== "number" || !Number.isFinite(value)) return null
  const rounded = Math.round(value)
  return rounded >= 1 && rounded <= 5 ? rounded : null
}

const resolveMoodIdByToken = (token: string, moods: MoodLookupItem[]) => {
  const normalized = normalizeToken(token)
  if (!normalized) return null
  return (
    moods.find((mood) => normalizeToken(mood.id) === normalized)?.id ??
    moods.find((mood) => normalizeToken(mood.name) === normalized)?.id ??
    null
  )
}

export function deriveMindStateFromEntry(
  entry: {
    mind_headline_word?: unknown
    mind_descriptors?: unknown
    mind_tone_score?: unknown
    mind_note?: unknown
    primary_mood_tag?: unknown
    mood_modifiers?: unknown
    mood_intensity?: unknown
    thoughts?: unknown
    thought_priorities?: unknown
  },
  resolveMoodLabel: (value: string) => string | null
): DailyMindState {
  const explicitHeadline = normalizeText(entry.mind_headline_word)
  const explicitDescriptors = normalizeWords(entry.mind_descriptors)
  const explicitTone = normalizeToneScore(entry.mind_tone_score)
  const explicitNote = normalizeText(entry.mind_note)
  if (explicitHeadline || explicitDescriptors.length > 0 || explicitTone !== null || explicitNote) {
    return {
      headlineWord: explicitHeadline,
      descriptors: explicitDescriptors,
      toneScore: explicitTone,
      note: explicitNote,
    }
  }

  const legacyHeadline =
    normalizeText(entry.primary_mood_tag) && typeof entry.primary_mood_tag === "string"
      ? resolveMoodLabel(entry.primary_mood_tag) ?? normalizeText(entry.primary_mood_tag)
      : ""
  const legacyThoughts = normalizeWords(entry.thoughts)
  const legacyPriorities = normalizeWords(entry.thought_priorities)
  const legacyModifiers = Array.isArray(entry.mood_modifiers)
    ? entry.mood_modifiers.reduce<string[]>((acc, item) => {
        if (typeof item !== "string" || !item.trim()) return acc
        acc.push(resolveMoodLabel(item) ?? item.trim())
        return acc
      }, [])
    : []

  const headlineWord = explicitHeadline || legacyHeadline || legacyPriorities[0] || legacyThoughts[0] || ""
  const descriptors = normalizeWords([
    ...legacyModifiers,
    ...legacyPriorities,
    ...legacyThoughts.filter((item) => normalizeToken(item) !== normalizeToken(headlineWord)),
  ])

  return {
    headlineWord,
    descriptors,
    toneScore: normalizeToneScore(entry.mood_intensity),
    note: explicitNote,
  }
}

export function buildMindCompatibilityPayload(
  value: DailyMindState,
  moods: MoodLookupItem[]
) {
  const headlineWord = normalizeText(value.headlineWord)
  const descriptors = normalizeWords(value.descriptors)
  const toneScore = normalizeToneScore(value.toneScore)
  const note = normalizeText(value.note)
  const thoughtTokens = normalizeWords([headlineWord, ...descriptors])
  const primaryMoodTag = headlineWord ? resolveMoodIdByToken(headlineWord, moods) : null
  const moodModifiers = descriptors
    .map((item) => resolveMoodIdByToken(item, moods))
    .filter((item): item is string => Boolean(item))
  const moodTags = Array.from(new Set([primaryMoodTag, ...moodModifiers].filter(Boolean))) as string[]

  return {
    mindHeadlineWord: headlineWord || null,
    mindDescriptors: descriptors,
    mindToneScore: toneScore,
    mindNote: note || null,
    primaryMoodTag,
    moodModifiers,
    moodIntensity: toneScore,
    moodTags,
    thoughts: thoughtTokens,
    thoughtPriorities: thoughtTokens.slice(0, 3),
  }
}

export function normalizeBodyStateEntries(value: unknown): DailyBodyStateEntry[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  return value.reduce<DailyBodyStateEntry[]>((acc, item) => {
    if (!item || typeof item !== "object") return acc
    const raw = item as Record<string, unknown>
    const id = normalizeText(raw.id)
    if (!id) return acc
    const dedupeKey = `${normalizeToken(id)}:${normalizeText(raw.timing)}:${normalizeText(raw.trigger)}:${normalizeText(raw.note)}`
    if (seen.has(dedupeKey)) return acc
    seen.add(dedupeKey)
    const severity =
      typeof raw.severity === "string" && BODY_STATE_SEVERITIES.has(raw.severity as DailyBodyStateSeverity)
        ? (raw.severity as DailyBodyStateSeverity)
        : undefined
    acc.push({
      id,
      severity,
      trigger: normalizeText(raw.trigger) || null,
      timing: normalizeText(raw.timing) || null,
      note: normalizeText(raw.note) || null,
    })
    return acc
  }, [])
}

export const getToneLabel = (value: number | null) =>
  DAILY_MIND_TONE_OPTIONS.find((option) => option.value === value)?.label ?? "Set tone"

export const getBodyTriggerLabel = (value: string | null | undefined) =>
  DAILY_BODY_STATE_TRIGGER_OPTIONS.find((option) => option.id === value)?.label ?? value ?? null

export const getBodyTimingLabel = (value: string | null | undefined) =>
  DAILY_BODY_STATE_TIMING_OPTIONS.find((option) => option.id === value)?.label ?? value ?? null

export const getBodySeverityLabel = (value: DailyBodyStateSeverity | null | undefined) => {
  if (!value) return null
  if (value === "throw_up") return "Throw up"
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export const getSymptomLabel = (
  symptomId: string,
  definitions: DailySymptomDefinition[]
) => definitions.find((definition) => definition.id === symptomId)?.label ?? symptomId
