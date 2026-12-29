"use server"

import { getAppSettings } from "@/app/actions/app-settings"
import { getPlacesAtlasBootstrap, type PlaceAtlasItem } from "@/app/actions/places"
import { normalizePlacesAiSettings } from "@/lib/ai-settings"
import {
  PLACE_AI_SCORE_FIELDS,
  normalizePlaceAiBlurb,
  normalizeLivabilityGrade,
  normalizePlaceAiScore,
  type PlaceAiDraftInput,
  type PlaceAiScoreValues,
  type PlaceAiSuggestionResult,
} from "@/lib/place-ai"
import { formatCityTypeLabel, formatPlaceTypeLabel, formatPoiSubtypeLabel } from "@/lib/place-atlas"
import { PLACE_PARENT_RULES } from "@/lib/places"

type GeneratePlaceAiSuggestionsInput = {
  draft: PlaceAiDraftInput
  runNote?: string | null
}

type RawPlaceAiPayload = {
  confidence?: unknown
  blurb?: unknown
  livabilityGrade?: unknown
  scores?: Record<string, unknown>
}

type PlacesAiRequestMode = "structured" | "plain_json"
type PlacesAiContextMode = "full" | "slim"

const MAX_REFERENCE_PLACES = 4
const SUMMARY_LIMIT = 240
const NOTES_LIMIT = 380
const BRIEF_LIMIT = 1400
const TASTE_DIGEST_LIMIT = 700
const SLIM_BRIEF_LIMIT = 700
const SLIM_SUMMARY_LIMIT = 140

const hasSignal = (place: PlaceAtlasItem) =>
  place.personal_score !== null ||
  Boolean(place.livability_grade) ||
  PLACE_AI_SCORE_FIELDS.some((field) => typeof place[field.atlasKey] === "number")

const getReferenceWeight = (place: PlaceAtlasItem, draft: PlaceAiDraftInput, lineageIds: Set<string>) => {
  let score = 0
  if (place.place_type === draft.placeType) score += 40
  if (draft.parentId && place.parent_id === draft.parentId) score += 55
  if (place.lineage.some((node) => lineageIds.has(node.id))) score += place.lineage.filter((node) => lineageIds.has(node.id)).length * 8
  if (hasSignal(place)) score += 20
  if (place.personal_score !== null) score += Math.min(12, place.personal_score / 10)
  score += Math.min(12, place.usage.total_tag_count)
  return score
}

const buildReferencePlaces = (places: PlaceAtlasItem[], draft: PlaceAiDraftInput, lineageIds: Set<string>) =>
  [...places]
    .filter((place) => hasSignal(place))
    .filter((place) => place.name.trim().toLowerCase() !== draft.name.trim().toLowerCase())
    .sort((left, right) => getReferenceWeight(right, draft, lineageIds) - getReferenceWeight(left, draft, lineageIds))
    .slice(0, MAX_REFERENCE_PLACES)

const summarizePlaces = (places: PlaceAtlasItem[]) =>
  places
    .map((place) => {
      const score = place.personal_score ?? "NA"
      const livability = place.livability_grade ?? "NA"
      return `- ${place.name} (${formatPlaceTypeLabel(place.place_type)}${place.lineage_label ? ` · ${place.lineage_label}` : ""}) D ${score}, L ${livability}`
    })
    .join("\n")

const buildTasteDigest = (places: PlaceAtlasItem[]) => {
  const signaled = places.filter((place) => hasSignal(place))
  if (signaled.length === 0) return null

  const favorites = [...signaled]
    .filter((place) => place.personal_score !== null || place.livability_grade)
    .sort((left, right) => {
      const livabilityDelta = (right.livability_grade ?? "").localeCompare(left.livability_grade ?? "")
      if (livabilityDelta !== 0) return livabilityDelta
      return (right.personal_score ?? -1) - (left.personal_score ?? -1)
    })
    .slice(0, 4)

  const warnings = [...signaled]
    .filter((place) => place.personal_score !== null || place.livability_grade)
    .sort((left, right) => {
      const livabilityDelta = (left.livability_grade ?? "Z").localeCompare(right.livability_grade ?? "Z")
      if (livabilityDelta !== 0) return livabilityDelta
      return (left.personal_score ?? 999) - (right.personal_score ?? 999)
    })
    .slice(0, 3)

  const averages = PLACE_AI_SCORE_FIELDS.map((field) => {
    const values = signaled.map((place) => place[field.atlasKey]).filter((value): value is number => typeof value === "number")
    if (values.length === 0) return null
    const average = values.reduce((sum, value) => sum + value, 0) / values.length
    return `${field.label}: ${average.toFixed(1)}/5`
  }).filter((entry): entry is string => Boolean(entry))

  return [
    favorites.length > 0 ? `Best-scoring reference places:\n${summarizePlaces(favorites)}` : null,
    warnings.length > 0 ? `Lower-scoring reference places:\n${summarizePlaces(warnings)}` : null,
    averages.length > 0 ? `Average existing ratings:\n- ${averages.join("\n- ")}` : null,
  ]
    .filter(Boolean)
    .join("\n\n")
}

const truncateForPrompt = (value: string, limit: number) =>
  value.length > limit ? `${value.slice(0, limit).trimEnd()}...` : value

const normalizePromptBlock = (value: string | null | undefined, limit: number) => {
  const trimmed = value?.trim()
  if (!trimmed) return null
  return truncateForPrompt(trimmed, limit)
}

const extractRawOutputText = (payload: Record<string, unknown>) => {
  if (typeof payload.output_text === "string" && payload.output_text.trim()) {
    return payload.output_text.trim()
  }

  const output = Array.isArray(payload.output) ? payload.output : []
  for (const item of output) {
    const content = item && typeof item === "object" && Array.isArray((item as { content?: unknown[] }).content)
      ? ((item as { content: unknown[] }).content ?? [])
      : []
    for (const chunk of content) {
      if (
        chunk &&
        typeof chunk === "object" &&
        (chunk as { type?: unknown }).type === "output_text" &&
        typeof (chunk as { text?: unknown }).text === "string" &&
        (chunk as { text: string }).text.trim()
      ) {
        return (chunk as { text: string }).text.trim()
      }
    }
  }

  return null
}

const extractStructuredPayload = (payload: Record<string, unknown>) => {
  const topLevelParsed = payload.output_parsed
  if (topLevelParsed && typeof topLevelParsed === "object" && !Array.isArray(topLevelParsed)) {
    return topLevelParsed as RawPlaceAiPayload
  }

  const output = Array.isArray(payload.output) ? payload.output : []
  for (const item of output) {
    const content = item && typeof item === "object" && Array.isArray((item as { content?: unknown[] }).content)
      ? ((item as { content: unknown[] }).content ?? [])
      : []
    for (const chunk of content) {
      if (chunk && typeof chunk === "object") {
        const parsed = (chunk as { parsed?: unknown }).parsed
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed as RawPlaceAiPayload
        }
      }
    }
  }

  const rawText = extractRawOutputText(payload)
  if (!rawText) {
    throw new Error("Places AI did not return structured output.")
  }

  const fenced = rawText.match(/```(?:json)?\s*([\s\S]+?)\s*```/i)
  const candidate = fenced?.[1] ?? rawText

  try {
    return JSON.parse(candidate) as RawPlaceAiPayload
  } catch (error) {
    const status = typeof payload.status === "string" ? payload.status : null
    const incompleteReason =
      payload.incomplete_details && typeof payload.incomplete_details === "object"
        ? (payload.incomplete_details as { reason?: unknown }).reason
        : null
    const suffix =
      status === "incomplete" || incompleteReason === "max_output_tokens"
        ? " The response looks truncated; the prompt was likely too large for the token budget."
        : ""
    throw new Error(`Places AI returned malformed JSON.${suffix}`)
  }
}

const extractJsonPayloadFromText = (payload: Record<string, unknown>) => {
  const rawText = extractRawOutputText(payload)
  if (!rawText) {
    const status = typeof payload.status === "string" ? payload.status : "unknown"
    throw new Error(`Places AI fallback returned no text output. Status: ${status}.`)
  }

  const fenced = rawText.match(/```(?:json)?\s*([\s\S]+?)\s*```/i)
  const candidate = fenced?.[1] ?? rawText
  try {
    return JSON.parse(candidate) as RawPlaceAiPayload
  } catch {
    throw new Error("Places AI fallback returned invalid JSON.")
  }
}

const buildPlacesScoreSchema = () => ({
  type: "object",
  additionalProperties: false,
  properties: {
    confidence: {
      type: "string",
      enum: ["high", "medium", "low"],
    },
    blurb: {
      type: ["string", "null"],
    },
    livabilityGrade: {
      type: ["string", "null"],
    },
    scores: {
      type: "object",
      additionalProperties: false,
      properties: Object.fromEntries(
        PLACE_AI_SCORE_FIELDS.map((field) => [field.outputKey, { type: ["number", "null"] }])
      ),
      required: PLACE_AI_SCORE_FIELDS.map((field) => field.outputKey),
    },
  },
  required: ["confidence", "blurb", "livabilityGrade", "scores"],
})

const getReasoningEffort = (model: string) => {
  const normalized = model.trim().toLowerCase()
  if (normalized.startsWith("gpt-5.2") || normalized.startsWith("gpt-5.1")) {
    return "none"
  }
  if (normalized.startsWith("gpt-5")) {
    return "minimal"
  }
  return "low"
}

const requestPlacesAiResponse = async ({
  apiKey,
  model,
  systemPrompt,
  userPrompt,
  mode,
}: {
  apiKey: string
  model: string
  systemPrompt: string
  userPrompt: string
  mode: PlacesAiRequestMode
}) => {
  const plainJsonInstruction =
    mode === "plain_json"
      ? "\n\nReturn a minified JSON object only. No markdown fences. No commentary."
      : ""

  const body: Record<string, unknown> = {
    model,
    store: false,
    reasoning: { effort: getReasoningEffort(model) },
    max_output_tokens: mode === "structured" ? 1200 : 900,
    input: [
      {
        role: "system",
        content: [{ type: "input_text", text: `${systemPrompt}${plainJsonInstruction}` }],
      },
      {
        role: "user",
        content: [{ type: "input_text", text: userPrompt }],
      },
    ],
  }

  if (mode === "structured") {
    body.text = {
      verbosity: "low",
      format: {
        type: "json_schema",
        name: "place_score_suggestion",
        strict: true,
        schema: buildPlacesScoreSchema(),
      },
    }
  } else {
    body.text = {
      verbosity: "low",
    }
  }

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(`OpenAI request failed: ${response.status} ${errorText}`)
  }

  return (await response.json()) as Record<string, unknown>
}

const buildPlacesUserPrompt = ({
  draft,
  lineageLabel,
  preferenceBrief,
  tasteDigest,
  referencePlaces,
  runNote,
  contextMode,
}: {
  draft: PlaceAiDraftInput
  lineageLabel: string
  preferenceBrief: string | null
  tasteDigest: string | null
  referencePlaces: PlaceAtlasItem[]
  runNote?: string | null
  contextMode: PlacesAiContextMode
}) => {
  const summaryLimit = contextMode === "slim" ? SLIM_SUMMARY_LIMIT : SUMMARY_LIMIT
  const briefLimit = contextMode === "slim" ? SLIM_BRIEF_LIMIT : BRIEF_LIMIT

  return [
    `Place name: ${draft.name.trim()}`,
    `Place type: ${formatPlaceTypeLabel(draft.placeType)}`,
    lineageLabel ? `Lineage above the place: ${lineageLabel}` : "Lineage above the place: none",
    draft.cityType ? `City type: ${formatCityTypeLabel(draft.cityType)}` : null,
    draft.poiSubtype ? `POI subtype: ${formatPoiSubtypeLabel(draft.poiSubtype)}` : null,
    normalizePromptBlock(draft.summary, summaryLimit) ? `Current summary:\n${normalizePromptBlock(draft.summary, summaryLimit)}` : null,
    contextMode === "full" && normalizePromptBlock(draft.notes, NOTES_LIMIT)
      ? `Current notes:\n${normalizePromptBlock(draft.notes, NOTES_LIMIT)}`
      : null,
    normalizePromptBlock(preferenceBrief, briefLimit)
      ? `Preference brief:\n${normalizePromptBlock(preferenceBrief, briefLimit)}`
      : null,
    contextMode === "full" && normalizePromptBlock(tasteDigest, TASTE_DIGEST_LIMIT)
      ? `Taste profile digest:\n${normalizePromptBlock(tasteDigest, TASTE_DIGEST_LIMIT)}`
      : null,
    contextMode === "full" && referencePlaces.length > 0
      ? `Reference places:\n${summarizePlaces(referencePlaces)}`
      : null,
    contextMode === "full" && runNote?.trim() ? `Run-specific note:\n${runNote.trim()}` : null,
    "Blurb should be one short paragraph in the AI's own voice explaining its take on the place. Do not give instructions to the user.",
    "Return only confidence, blurb, livabilityGrade, and the 9 numeric scores.",
  ]
    .filter(Boolean)
    .join("\n\n")
}

export async function generatePlaceAiSuggestions(
  input: GeneratePlaceAiSuggestionsInput
): Promise<PlaceAiSuggestionResult> {
  const name = input.draft.name.trim()
  if (!name) {
    throw new Error("Enter a place name before running AI.")
  }
  if (PLACE_PARENT_RULES[input.draft.placeType].length > 0 && !input.draft.parentId) {
    throw new Error("Set the parent place before running AI so lineage context is clear.")
  }

  const aiSettings = normalizePlacesAiSettings(await getAppSettings("places"))
  if (!aiSettings.ai_enabled) {
    throw new Error("Places AI is disabled. Enable it in Settings > Apps > AI.")
  }

  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    throw new Error("Missing OPENAI_API_KEY on the server.")
  }

  const bootstrap = await getPlacesAtlasBootstrap()
  const parent = input.draft.parentId ? bootstrap.places.find((place) => place.id === input.draft.parentId) ?? null : null
  const lineage = parent?.lineage ?? []
  const lineageLabel = lineage.map((node) => node.name).join(" / ")
  const lineageIds = new Set(lineage.map((node) => node.id))
  const referencePlaces = aiSettings.ai_reference_mode === "manual_brief_only" ? [] : buildReferencePlaces(bootstrap.places, input.draft, lineageIds)
  const tasteDigest =
    aiSettings.ai_reference_mode === "brief_plus_taste_profile_plus_reference_examples" ? buildTasteDigest(bootstrap.places) : null

  const fullPrompt = buildPlacesUserPrompt({
    draft: input.draft,
    lineageLabel,
    preferenceBrief: aiSettings.ai_preference_brief,
    tasteDigest,
    referencePlaces,
    runNote: input.runNote,
    contextMode: "full",
  })

  const slimPrompt = buildPlacesUserPrompt({
    draft: input.draft,
    lineageLabel,
    preferenceBrief: aiSettings.ai_preference_brief,
    tasteDigest: null,
    referencePlaces: [],
    contextMode: "slim",
  })

  let raw: RawPlaceAiPayload
  try {
    const payload = await requestPlacesAiResponse({
      apiKey,
      model: aiSettings.ai_model,
      systemPrompt: aiSettings.ai_base_prompt,
      userPrompt: fullPrompt,
      mode: "structured",
    })
    raw = extractStructuredPayload(payload)
  } catch (primaryError) {
    const primaryMessage = primaryError instanceof Error ? primaryError.message : "Places AI primary request failed."
    try {
      const fallbackPayload = await requestPlacesAiResponse({
        apiKey,
        model: aiSettings.ai_model,
        systemPrompt: aiSettings.ai_base_prompt,
        userPrompt: fullPrompt,
        mode: "plain_json",
      })
      raw = extractJsonPayloadFromText(fallbackPayload)
    } catch (fallbackError) {
      const fallbackMessage = fallbackError instanceof Error ? fallbackError.message : "Places AI fallback request failed."
      try {
        const slimFallbackPayload = await requestPlacesAiResponse({
          apiKey,
          model: aiSettings.ai_model,
          systemPrompt: aiSettings.ai_base_prompt,
          userPrompt: slimPrompt,
          mode: "plain_json",
        })
        raw = extractJsonPayloadFromText(slimFallbackPayload)
      } catch (slimFallbackError) {
        const slimFallbackMessage =
          slimFallbackError instanceof Error ? slimFallbackError.message : "Places AI slim fallback request failed."
        throw new Error(`${primaryMessage} Fallback also failed: ${fallbackMessage} Slim fallback also failed: ${slimFallbackMessage}`)
      }
    }
  }

  const scores = PLACE_AI_SCORE_FIELDS.reduce<PlaceAiScoreValues>(
    (acc, field) => {
      acc[field.key] = normalizePlaceAiScore(raw.scores?.[field.outputKey])
      return acc
    },
    {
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
  )

  return {
    model: aiSettings.ai_model,
    confidence: raw.confidence === "high" || raw.confidence === "medium" || raw.confidence === "low" ? raw.confidence : "low",
    blurb: normalizePlaceAiBlurb(raw.blurb),
    livabilityGrade: normalizeLivabilityGrade(raw.livabilityGrade),
    scores,
  }
}
