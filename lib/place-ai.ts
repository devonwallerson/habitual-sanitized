import type { CityType, PlaceType, PoiSubtype } from "@/lib/places"

export type PlaceAiConfidence = "high" | "medium" | "low"

export const PLACE_AI_SCORE_FIELDS = [
  { key: "ratingAesthetics", label: "Aesthetics", outputKey: "aesthetics", atlasKey: "rating_aesthetics" },
  { key: "ratingWalkability", label: "Walkability", outputKey: "walkability", atlasKey: "rating_walkability" },
  { key: "ratingCarFeasibility", label: "Car feasibility", outputKey: "carFeasibility", atlasKey: "rating_car_feasibility" },
  { key: "ratingSafety", label: "Safety", outputKey: "safety", atlasKey: "rating_safety" },
  { key: "ratingTransit", label: "Transit", outputKey: "transit", atlasKey: "rating_transit" },
  { key: "ratingVibes", label: "Vibes", outputKey: "vibes", atlasKey: "rating_vibes" },
  { key: "ratingLikeability", label: "Likeability", outputKey: "likeability", atlasKey: "rating_likeability" },
  { key: "ratingAffordability", label: "Affordability", outputKey: "affordability", atlasKey: "rating_affordability" },
  { key: "ratingWeather", label: "Weather", outputKey: "weather", atlasKey: "rating_weather" },
] as const

export type PlaceAiScoreKey = (typeof PLACE_AI_SCORE_FIELDS)[number]["key"]

export type PlaceAiScoreValues = Record<PlaceAiScoreKey, number | null>

export type PlaceAiCurrentValues = PlaceAiScoreValues & {
  livabilityGrade: string | null
}

export type PlaceAiDraftInput = {
  name: string
  placeType: PlaceType
  parentId: string | null
  cityType?: CityType | null
  poiSubtype?: PoiSubtype | null
  summary?: string | null
  notes?: string | null
}

export type PlaceAiSuggestionResult = {
  model: string
  confidence: PlaceAiConfidence
  blurb: string | null
  livabilityGrade: string | null
  scores: PlaceAiScoreValues
}

export const EMPTY_PLACE_AI_VALUES: PlaceAiCurrentValues = {
  livabilityGrade: null,
  ratingAesthetics: null,
  ratingWalkability: null,
  ratingCarFeasibility: null,
  ratingSafety: null,
  ratingTransit: null,
  ratingVibes: null,
  ratingLikeability: null,
  ratingAffordability: null,
  ratingWeather: null,
}

export const normalizePlaceAiScore = (value: unknown) => {
  if (typeof value !== "number" || !Number.isFinite(value)) return null
  const clamped = Math.min(5, Math.max(0, value))
  return Math.round(clamped * 2) / 2
}

export const normalizeLivabilityGrade = (value: unknown) => {
  if (typeof value !== "string") return null
  const cleaned = value.trim().toUpperCase()
  return cleaned || null
}

export const normalizePlaceAiBlurb = (value: unknown) => {
  if (typeof value !== "string") return null
  const cleaned = value.trim().replace(/\s+/g, " ")
  if (!cleaned) return null
  return cleaned.slice(0, 360)
}
