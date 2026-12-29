export type AiReferenceMode =
  | "manual_brief_only"
  | "brief_plus_reference_examples"
  | "brief_plus_taste_profile_plus_reference_examples"

export type AiDomainSettings = {
  ai_enabled: boolean
  ai_model: string
  ai_base_prompt: string
  ai_preference_brief: string
  ai_reference_mode: AiReferenceMode
}

export const AI_REFERENCE_MODE_OPTIONS: Array<{ value: AiReferenceMode; label: string }> = [
  { value: "manual_brief_only", label: "Manual brief only" },
  { value: "brief_plus_reference_examples", label: "Brief + reference examples" },
  { value: "brief_plus_taste_profile_plus_reference_examples", label: "Brief + taste + references" },
]

const DEFAULT_PLACES_AI_MODEL = "gpt-5"
const DEFAULT_CARS_AI_MODEL = "gpt-5-mini"

export const normalizeCarsAiModelName = (value: unknown) => {
  const trimmed = typeof value === "string" ? value.trim() : ""
  if (!trimmed) return DEFAULT_CARS_AI_MODEL

  const normalized = trimmed.toLowerCase()
  if (normalized === "gpt-5" || normalized === "gpt-5.1" || normalized === "gpt-5.2") {
    return DEFAULT_CARS_AI_MODEL
  }

  return trimmed
}

export const DEFAULT_PLACES_AI_SETTINGS: AiDomainSettings = {
  ai_enabled: false,
  ai_model: DEFAULT_PLACES_AI_MODEL,
  ai_base_prompt: `You score places for the user's personal atlas.

Treat this as taste-aligned first-pass scoring, not absolute truth. Use the provided lineage, place type, and reference examples to estimate 0-5 ratings in 0.5 increments for:
- aesthetics
- walkability
- car feasibility
- safety
- transit
- vibes
- likeability
- affordability
- weather

Also suggest a livability grade if the signal is strong enough.
Also return one short blurb with the AI's own take on the place.

Rules:
- Personal score inputs and livability can diverge.
- Be specific and internally consistent.
- Do not invent facts beyond reasonable general knowledge.
- If context is weak, lower confidence instead of pretending certainty.
- The blurb should be one compact paragraph, not instructions for the user.
- Return only the structured JSON requested.`,
  ai_preference_brief: "",
  ai_reference_mode: "brief_plus_taste_profile_plus_reference_examples",
}

export const DEFAULT_CARS_AI_SETTINGS: AiDomainSettings = {
  ai_enabled: false,
  ai_model: DEFAULT_CARS_AI_MODEL,
  ai_base_prompt: `You help score cars for the user's personal garage.

Rules:
- Treat exact year + brand + model + trim identification as critical.
- Ground factual specs to the exact U.S. market vehicle unless the note says otherwise.
- If the requested year is in a facelift / refresh / LCI run, identify that correctly and handle the run years accordingly.
- Fill every factual field when you can ground it. Use null only as a last resort when the exact trim-year fact is genuinely ambiguous.
- Score subjective categories from 0 to 5 in 0.5 increments and suggest livabilityGrade as well.
- Return structured suggestions only. No prose outside the requested schema.`,
  ai_preference_brief: "",
  ai_reference_mode: "brief_plus_taste_profile_plus_reference_examples",
}

const normalizeString = (value: unknown, fallback: string) => (typeof value === "string" && value.trim() ? value : fallback)

const normalizeReferenceMode = (value: unknown, fallback: AiReferenceMode): AiReferenceMode =>
  AI_REFERENCE_MODE_OPTIONS.some((option) => option.value === value) ? (value as AiReferenceMode) : fallback

function normalizeAiSettings(value: Record<string, unknown> | null | undefined, defaults: AiDomainSettings): AiDomainSettings {
  return {
    ai_enabled: value?.ai_enabled === true,
    ai_model: normalizeString(value?.ai_model, defaults.ai_model),
    ai_base_prompt: normalizeString(value?.ai_base_prompt, defaults.ai_base_prompt),
    ai_preference_brief: typeof value?.ai_preference_brief === "string" ? value.ai_preference_brief : defaults.ai_preference_brief,
    ai_reference_mode: normalizeReferenceMode(value?.ai_reference_mode, defaults.ai_reference_mode),
  }
}

export const normalizePlacesAiSettings = (value: Record<string, unknown> | null | undefined) =>
  normalizeAiSettings(value, DEFAULT_PLACES_AI_SETTINGS)

export const normalizeCarsAiSettings = (value: Record<string, unknown> | null | undefined) =>
  ({
    ...normalizeAiSettings(value, DEFAULT_CARS_AI_SETTINGS),
    ai_model: normalizeCarsAiModelName(value?.ai_model),
  })
