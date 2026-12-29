"use server"

import { getAppSettings } from "@/app/actions/app-settings"
import { getCarBrands, getCars } from "@/app/actions/cars"
import { normalizeCarsAiModelName, normalizeCarsAiSettings } from "@/lib/ai-settings"
import {
  CAR_AI_FACT_FIELDS,
  CAR_AI_SCORE_FIELDS,
  normalizeCarAiConfidence,
  normalizeCarAiFacts,
  normalizeCarAiFieldConfidences,
  normalizeCarAiScores,
  type CarAiDraftInput,
  type CarAiFactValues,
  type CarAiCurrentValues,
  type CarAiSuggestionResult,
} from "@/lib/car-ai"
import {
  formatBodyStyle,
  formatDrivetrain,
  formatEngineCylinders,
  formatEngineDisplacement,
  formatHorsepower,
  formatMpg,
  formatPowertrain,
  formatSizeClass,
  formatTorque,
  getPersonalScore,
  getYearRangeLabel,
  type Car,
  type CarBrand,
} from "@/lib/cars-mock"

type GenerateCarAiSuggestionsInput = {
  draft: CarAiDraftInput
  runNote?: string | null
}

type RawCarAiPayload = {
  confidence?: unknown
  blurb?: unknown
  livabilityGrade?: unknown
  facts?: Record<string, unknown>
  scores?: Record<string, unknown>
  fieldConfidences?: Record<string, unknown>
}

type CarsAiRequestMode = "structured" | "plain_json"
type CarsAiRequestOptions = {
  apiKey: string
  model: string
  systemPrompt: string
  userPrompt: string
  mode: CarsAiRequestMode
  withWebSearch: boolean
  schema?: Record<string, unknown>
  schemaName?: string
  maxOutputTokens: number
}

type CarsAiPreferredMode = "structured" | "plain_json"

const MAX_REFERENCE_CARS = 2
const NOTES_LIMIT = 120
const BRIEF_LIMIT = 900
const TASTE_DIGEST_LIMIT = 260
const RUN_NOTE_LIMIT = 140
const SCORE_FACT_SUMMARY_LIMIT = 500
const OPENAI_REQUEST_TIMEOUT_MS = 45_000
const FACT_VALUES_EMPTY = "No saved spec fields yet."
const SPEC_FACT_FIELDS = CAR_AI_FACT_FIELDS.filter((field) => field.key !== "livabilityGrade")
const SCORE_CONFIDENCE_FIELDS = [...CAR_AI_SCORE_FIELDS, { key: "livabilityGrade", label: "Livability", outputKey: "livabilityGrade" }] as const
const SPEC_FACT_OUTPUT_KEYS = new Set(SPEC_FACT_FIELDS.map((field) => field.outputKey))
const SCORE_OUTPUT_KEYS = new Set(CAR_AI_SCORE_FIELDS.map((field) => field.outputKey))
const RERUN_FACT_FALLBACK_MIN_COUNT = 7
const RERUN_FACT_FALLBACK_CORE_KEYS = ["bodyStyle", "powertrain", "drivetrain"] as const
const RERUN_FACT_FALLBACK_SIGNAL_KEYS = ["horsepower", "torque", "zeroToSixty", "mpgCombined", "mpgCity", "mpgHighway"] as const

const hasSignal = (car: Car) =>
  car.favoriteFlag ||
  Boolean(car.livabilityGrade) ||
  getPersonalScore(car.ratings) !== null ||
  CAR_AI_SCORE_FIELDS.some((field) => typeof car.ratings[field.key] === "number")

const normalizePromptBlock = (value: string | null | undefined, limit: number) => {
  const trimmed = value?.trim()
  if (!trimmed) return null
  return trimmed.length > limit ? `${trimmed.slice(0, limit).trimEnd()}...` : trimmed
}

const formatFactValue = (key: string, value: unknown) => {
  if (value == null) return null
  if (typeof value === "boolean") return value ? "Yes" : "No"

  switch (key) {
    case "bodyStyle":
      return formatBodyStyle(value as Car["bodyStyle"])
    case "sizeClass":
      return formatSizeClass(value as Car["sizeClass"])
    case "powertrain":
      return formatPowertrain(value as Car["powertrain"])
    case "drivetrain":
      return formatDrivetrain(value as Car["drivetrain"])
    case "engineDisplacement":
      return formatEngineDisplacement(value as number)
    case "engineCylinders":
      return formatEngineCylinders(value as number)
    case "horsepower":
      return formatHorsepower(value as number)
    case "torque":
      return formatTorque(value as number)
    case "zeroToSixty":
      return `${value as number}s`
    case "mpgCity":
    case "mpgHighway":
    case "mpgCombined":
      return formatMpg(value as number)
    default:
      return String(value)
  }
}

const buildFieldSummary = (
  fields: ReadonlyArray<{ key: string; label: string }>,
  values: Record<string, unknown>,
  formatter: (key: string, value: unknown) => string | null,
  emptyLabel: string
) => {
  const entries = fields
    .map((field) => {
      const formatted = formatter(field.key, values[field.key])
      return formatted ? `- ${field.label}: ${formatted}` : null
    })
    .filter((entry): entry is string => Boolean(entry))

  return entries.length > 0 ? entries.join("\n") : emptyLabel
}

const summarizeCurrentFacts = (current: CarAiCurrentValues) =>
  buildFieldSummary(SPEC_FACT_FIELDS, current as Record<string, unknown>, formatFactValue, FACT_VALUES_EMPTY)

const summarizeResolvedFacts = (facts: Record<string, unknown>) =>
  buildFieldSummary(SPEC_FACT_FIELDS, facts, formatFactValue, FACT_VALUES_EMPTY)

const getBrandName = (brandId: string, brandMap: Map<string, string>) => brandMap.get(brandId) ?? "Unknown brand"

const summarizeCars = (cars: Car[], brandMap: Map<string, string>) =>
  cars
    .map((car) => {
      const details = [
        getYearRangeLabel(car),
        formatSizeClass(car.sizeClass),
        formatBodyStyle(car.bodyStyle),
        formatPowertrain(car.powertrain),
      ]
        .filter(Boolean)
        .join(" · ")
      const personal = getPersonalScore(car.ratings)
      const scorePart = personal === null ? "D NA" : `D ${personal}`
      const livabilityPart = car.livabilityGrade ? `L ${car.livabilityGrade}` : "L NA"
      return `- ${getBrandName(car.brandId, brandMap)} ${car.model}${car.trim ? ` ${car.trim}` : ""} (${details}) ${scorePart}, ${livabilityPart}`
    })
    .join("\n")

const buildTasteDigest = (cars: Car[], brandMap: Map<string, string>) => {
  const scoredCars = cars.filter(hasSignal)
  if (scoredCars.length === 0) return null

  const favorites = [...scoredCars]
    .sort((left, right) => {
      if (left.favoriteFlag !== right.favoriteFlag) return left.favoriteFlag ? -1 : 1
      return (getPersonalScore(right.ratings) ?? -1) - (getPersonalScore(left.ratings) ?? -1)
    })
    .slice(0, 3)

  const warnings = [...scoredCars]
    .sort((left, right) => (getPersonalScore(left.ratings) ?? 999) - (getPersonalScore(right.ratings) ?? 999))
    .slice(0, 2)

  const averages = CAR_AI_SCORE_FIELDS.map((field) => {
    const values = scoredCars.map((car) => car.ratings[field.key]).filter((value): value is number => typeof value === "number")
    if (values.length === 0) return null
    const average = values.reduce((sum, value) => sum + value, 0) / values.length
    return `${field.label}: ${average.toFixed(1)}/5`
  }).filter((entry): entry is string => Boolean(entry))

  return [
    favorites.length > 0 ? `Strong saved references:\n${summarizeCars(favorites, brandMap)}` : null,
    warnings.length > 0 ? `Lower-scoring references:\n${summarizeCars(warnings, brandMap)}` : null,
    averages.length > 0 ? `Average saved ratings:\n- ${averages.join("\n- ")}` : null,
  ]
    .filter(Boolean)
    .join("\n\n")
}

const getReferenceWeight = (car: Car, draft: CarAiDraftInput, brandName: string) => {
  let score = 0
  const draftBrand = draft.brandName.trim().toLowerCase()
  if (brandName.toLowerCase() === draftBrand) score += 40
  if (draft.current.bodyStyle && car.bodyStyle === draft.current.bodyStyle) score += 18
  if (draft.current.sizeClass && car.sizeClass === draft.current.sizeClass) score += 18
  if (draft.current.powertrain && car.powertrain === draft.current.powertrain) score += 16
  if (draft.current.drivetrain && car.drivetrain === draft.current.drivetrain) score += 10
  if (draft.current.livabilityGrade && car.livabilityGrade === draft.current.livabilityGrade) score += 8
  if (car.favoriteFlag) score += 16
  if (hasSignal(car)) score += 20
  score += Math.min(15, (getPersonalScore(car.ratings) ?? 0) / 8)
  return score
}

const buildReferenceCars = (cars: Car[], draft: CarAiDraftInput, brandMap: Map<string, string>) =>
  [...cars]
    .filter((car) => hasSignal(car))
    .filter((car) => car.id !== draft.carId)
    .sort(
      (left, right) =>
        getReferenceWeight(right, draft, getBrandName(right.brandId, brandMap)) -
        getReferenceWeight(left, draft, getBrandName(left.brandId, brandMap))
    )
    .slice(0, MAX_REFERENCE_CARS)

const countResolvedFactValues = (facts: Record<string, unknown>) =>
  SPEC_FACT_FIELDS.reduce((count, field) => {
    const value = facts[field.key]
    return value == null ? count : count + 1
  }, 0)

const canReuseCurrentFactsForRerun = (facts: CarAiFactValues) => {
  const resolvedCount = countResolvedFactValues(facts)
  const hasCoreShape = RERUN_FACT_FALLBACK_CORE_KEYS.every((key) => facts[key] != null)
  const hasSignalMetric = RERUN_FACT_FALLBACK_SIGNAL_KEYS.some((key) => facts[key] != null)
  return resolvedCount >= RERUN_FACT_FALLBACK_MIN_COUNT && hasCoreShape && hasSignalMetric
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

const getIncompleteResponseSuffix = (payload: Record<string, unknown>) => {
  const status = typeof payload.status === "string" ? payload.status : null
  const incompleteReason =
    payload.incomplete_details && typeof payload.incomplete_details === "object"
      ? (payload.incomplete_details as { reason?: unknown }).reason
      : null

  return status === "incomplete" || incompleteReason === "max_output_tokens"
    ? " The response looks truncated; the prompt was likely too large for the token budget."
    : ""
}

const parseJsonPayloadFromText = ({
  rawText,
  payload,
  errorMessage,
}: {
  rawText: string
  payload: Record<string, unknown>
  errorMessage: string
}) => {
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]+?)\s*```/i)
  const baseCandidates = [fenced?.[1], rawText]
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter(Boolean)

  const candidates = new Set<string>()
  for (const candidate of baseCandidates) {
    candidates.add(candidate)

    const firstBrace = candidate.indexOf("{")
    const lastBrace = candidate.lastIndexOf("}")
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      candidates.add(candidate.slice(firstBrace, lastBrace + 1).trim())
    }
  }

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate) as RawCarAiPayload
    } catch {
      continue
    }
  }

  throw new Error(`${errorMessage}${getIncompleteResponseSuffix(payload)}`)
}

const extractStructuredPayload = (payload: Record<string, unknown>) => {
  const topLevelParsed = payload.output_parsed
  if (topLevelParsed && typeof topLevelParsed === "object" && !Array.isArray(topLevelParsed)) {
    return topLevelParsed as RawCarAiPayload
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
          return parsed as RawCarAiPayload
        }
      }
    }
  }

  const rawText = extractRawOutputText(payload)
  if (!rawText) {
    throw new Error("Cars AI did not return structured output.")
  }

  return parseJsonPayloadFromText({
    rawText,
    payload,
    errorMessage: "Cars AI returned malformed JSON.",
  })
}

const extractJsonPayloadFromText = (payload: Record<string, unknown>) => {
  const rawText = extractRawOutputText(payload)
  if (!rawText) {
    const status = typeof payload.status === "string" ? payload.status : "unknown"
    throw new Error(`Cars AI fallback returned no text output. Status: ${status}.`)
  }

  return parseJsonPayloadFromText({
    rawText,
    payload,
    errorMessage: "Cars AI fallback returned invalid JSON.",
  })
}

const coerceRawSpecPayload = (payload: RawCarAiPayload) => {
  if (payload.facts && typeof payload.facts === "object" && !Array.isArray(payload.facts)) {
    return payload
  }

  const topLevelFactEntries = Object.entries(payload).filter(([key]) =>
    SPEC_FACT_OUTPUT_KEYS.has(key as (typeof SPEC_FACT_FIELDS)[number]["outputKey"])
  )
  if (topLevelFactEntries.length === 0) return payload

  return {
    ...payload,
    facts: Object.fromEntries(topLevelFactEntries),
  } satisfies RawCarAiPayload
}

const coerceRawScorePayload = (payload: RawCarAiPayload) => {
  if (payload.scores && typeof payload.scores === "object" && !Array.isArray(payload.scores)) {
    return payload
  }

  const topLevelScoreEntries = Object.entries(payload).filter(([key]) =>
    SCORE_OUTPUT_KEYS.has(key as (typeof CAR_AI_SCORE_FIELDS)[number]["outputKey"])
  )
  if (topLevelScoreEntries.length === 0) return payload

  return {
    ...payload,
    scores: Object.fromEntries(topLevelScoreEntries),
  } satisfies RawCarAiPayload
}

const buildConfidenceProperty = () => ({ type: ["string", "null"], enum: ["high", "medium", "low", null] })

const getFactValueSchema = (key: string) => {
  switch (key) {
    case "generation":
      return { type: ["string", "null"] }
    case "modelYearStart":
    case "modelYearEnd":
    case "engineDisplacement":
    case "engineCylinders":
    case "horsepower":
    case "torque":
    case "zeroToSixty":
    case "mpgCity":
    case "mpgHighway":
    case "mpgCombined":
      return { type: ["number", "null"] }
    case "isCurrent":
    case "refreshFlag":
    case "turbocharged":
    case "supercharged":
      return { type: ["boolean", "null"] }
    default:
      return { type: ["string", "null"] }
  }
}

const buildFieldConfidenceSchema = (fields: ReadonlyArray<{ outputKey: string }>) => ({
  type: "object",
  additionalProperties: false,
  properties: Object.fromEntries(fields.map((field) => [field.outputKey, buildConfidenceProperty()])),
  required: fields.map((field) => field.outputKey),
})

const buildCarsFactsSchema = () => ({
  type: "object",
  additionalProperties: false,
  properties: {
    facts: {
      type: "object",
      additionalProperties: false,
      properties: Object.fromEntries(SPEC_FACT_FIELDS.map((field) => [field.outputKey, getFactValueSchema(field.key)])),
      required: SPEC_FACT_FIELDS.map((field) => field.outputKey),
    },
  },
  required: ["facts"],
})

const buildCarsScoresSchema = () => ({
  type: "object",
  additionalProperties: false,
  properties: {
    confidence: { type: "string", enum: ["high", "medium", "low"] },
    livabilityGrade: { type: ["string", "null"] },
    scores: {
      type: "object",
      additionalProperties: false,
      properties: Object.fromEntries(CAR_AI_SCORE_FIELDS.map((field) => [field.outputKey, { type: ["number", "null"] }])),
      required: CAR_AI_SCORE_FIELDS.map((field) => field.outputKey),
    },
    fieldConfidences: buildFieldConfidenceSchema(SCORE_CONFIDENCE_FIELDS),
  },
  required: ["confidence", "livabilityGrade", "scores", "fieldConfidences"],
})

const getReasoningEffort = (model: string, withWebSearch: boolean) => {
  const normalized = model.trim().toLowerCase()
  if (withWebSearch) return "low"
  if (normalized.startsWith("gpt-5.1")) return "none"
  if (normalized.startsWith("gpt-5")) return "minimal"
  return "low"
}

const requestCarsAiResponse = async ({
  apiKey,
  model,
  systemPrompt,
  userPrompt,
  mode,
  withWebSearch,
  schema,
  schemaName,
  maxOutputTokens,
}: CarsAiRequestOptions) => {
  const plainJsonInstruction =
    mode === "plain_json"
      ? "\n\nReturn one minified JSON object only. No markdown fences. No commentary."
      : ""

  const body: Record<string, unknown> = {
    model,
    store: false,
    reasoning: { effort: getReasoningEffort(model, withWebSearch) },
    max_output_tokens: maxOutputTokens,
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

  if (withWebSearch) {
    body.tools = [{ type: "web_search", search_context_size: "low" }]
    body.tool_choice = "auto"
  }

  if (mode === "structured" && schema && schemaName) {
    body.text = {
      verbosity: "low",
      format: {
        type: "json_schema",
        name: schemaName,
        strict: true,
        schema,
      },
    }
  } else {
    body.text = { verbosity: "low" }
  }

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), OPENAI_REQUEST_TIMEOUT_MS)

  let response: Response
  try {
    response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
  } catch (error) {
    clearTimeout(timeoutId)
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(`OpenAI request timed out after ${Math.round(OPENAI_REQUEST_TIMEOUT_MS / 1000)}s.`)
    }
    throw error
  }
  clearTimeout(timeoutId)

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(`OpenAI request failed: ${response.status} ${errorText}`)
  }

  return (await response.json()) as Record<string, unknown>
}

const runCarsAiPayload = async ({
  apiKey,
  model,
  systemPrompt,
  userPrompt,
  slimUserPrompt,
  withWebSearch,
  schema,
  schemaName,
  structuredMaxOutputTokens,
  plainJsonMaxOutputTokens,
  preferredMode,
}: {
  apiKey: string
  model: string
  systemPrompt: string
  userPrompt: string
  slimUserPrompt?: string
  withWebSearch: boolean
  schema: Record<string, unknown>
  schemaName: string
  structuredMaxOutputTokens: number
  plainJsonMaxOutputTokens: number
  preferredMode?: CarsAiPreferredMode
}) => {
  const primaryMode = preferredMode ?? "structured"
  const primaryMaxTokens = primaryMode === "structured" ? structuredMaxOutputTokens : plainJsonMaxOutputTokens
  const primaryParser = primaryMode === "structured" ? extractStructuredPayload : extractJsonPayloadFromText
  const fallbackMode = primaryMode === "structured" ? "plain_json" : null

  try {
    const payload = await requestCarsAiResponse({
      apiKey,
      model,
      systemPrompt,
      userPrompt,
      mode: primaryMode,
      withWebSearch,
      schema: primaryMode === "structured" ? schema : undefined,
      schemaName: primaryMode === "structured" ? schemaName : undefined,
      maxOutputTokens: primaryMaxTokens,
    })
    return primaryParser(payload)
  } catch (primaryError) {
    const primaryMessage = primaryError instanceof Error ? primaryError.message : "Cars AI primary request failed."
    if (fallbackMode) {
      try {
        const fallbackPayload = await requestCarsAiResponse({
          apiKey,
          model,
          systemPrompt,
          userPrompt,
          mode: fallbackMode,
          withWebSearch,
          maxOutputTokens: plainJsonMaxOutputTokens,
        })
        return extractJsonPayloadFromText(fallbackPayload)
      } catch (fallbackError) {
        const fallbackMessage = fallbackError instanceof Error ? fallbackError.message : "Cars AI fallback request failed."
        if (slimUserPrompt && slimUserPrompt !== userPrompt) {
          try {
            const slimFallbackPayload = await requestCarsAiResponse({
              apiKey,
              model,
              systemPrompt,
              userPrompt: slimUserPrompt,
              mode: "plain_json",
              withWebSearch,
              maxOutputTokens: plainJsonMaxOutputTokens,
            })
            return extractJsonPayloadFromText(slimFallbackPayload)
          } catch (slimFallbackError) {
            const slimFallbackMessage =
              slimFallbackError instanceof Error ? slimFallbackError.message : "Cars AI slim fallback request failed."
            throw new Error(`${primaryMessage} Fallback also failed: ${fallbackMessage} Slim fallback also failed: ${slimFallbackMessage}`)
          }
        }

        throw new Error(`${primaryMessage} Fallback also failed: ${fallbackMessage}`)
      }
    }

    if (slimUserPrompt && slimUserPrompt !== userPrompt) {
      try {
        const slimFallbackPayload = await requestCarsAiResponse({
          apiKey,
          model,
          systemPrompt,
          userPrompt: slimUserPrompt,
          mode: "plain_json",
          withWebSearch,
          maxOutputTokens: plainJsonMaxOutputTokens,
        })
        return extractJsonPayloadFromText(slimFallbackPayload)
      } catch (slimFallbackError) {
        const slimFallbackMessage =
          slimFallbackError instanceof Error ? slimFallbackError.message : "Cars AI slim fallback request failed."
        throw new Error(`${primaryMessage} Slim fallback also failed: ${slimFallbackMessage}`)
      }
    }

    throw new Error(primaryMessage)
  }
}

const buildCarsSystemPrompt = (basePrompt: string, mode: "specs" | "scores") => {
  if (mode === "specs") {
    return `${basePrompt}

You are currently in exact spec enrichment mode.
- Assume U.S. market unless the user note clearly says otherwise.
- Facts must be grounded to the exact model year and trim whenever possible.
- Null is a last resort. Search until the exact year/trim answer is genuinely unavailable.`
  }

  return `${basePrompt}

You are currently in taste scoring mode.
- Use the grounded spec summary provided by the app as the factual baseline.
- Do not spend tokens re-researching facts unless the prompt explicitly says to.`
}

const resolveCarsAiModel = (model: string) => {
  return normalizeCarsAiModelName(model)
}

const buildCarsSpecsPrompt = ({
  draft,
  runNote,
  mode,
}: {
  draft: CarAiDraftInput
  runNote?: string | null
  mode: "full" | "slim"
}) => {
  const noteBlock = mode === "full" ? normalizePromptBlock(draft.notes, NOTES_LIMIT) : null
  const runNoteBlock = normalizePromptBlock(runNote, RUN_NOTE_LIMIT)
  const currentFacts = mode === "full" ? summarizeCurrentFacts(draft.current) : FACT_VALUES_EMPTY

  return [
    "Exact target vehicle:",
    `- Market: United States`,
    `- Model year: ${draft.modelYearStart ?? "unknown"}`,
    `- Brand: ${draft.brandName.trim() || "unknown"}`,
    `- Model: ${draft.model.trim() || "unknown"}`,
    `- Trim: ${draft.trim.trim() || "unknown / optional"}`,
    noteBlock ? `\nCurrent notes:\n${noteBlock}` : null,
    currentFacts !== FACT_VALUES_EMPTY ? `\nCurrent saved fact fields:\n${currentFacts}` : null,
    runNoteBlock ? `\nRun-specific note:\n${runNoteBlock}` : null,
    "\nInstructions:",
    "- Use web search, but keep it minimal and targeted.",
    "- Prefer the fewest searches needed to identify the exact U.S. year/trim.",
    "- Identify the exact generation or facelift slice that matches this year and trim.",
    "- If this year falls after a mid-cycle refresh / facelift / LCI, set refreshFlag to true and set modelYearStart/modelYearEnd to that refreshed run, not the original pre-refresh run.",
    "- generation should reflect the most specific commonly used designation you can support for this exact year/trim. If the facelift has its own widely used code or suffix, use it.",
    "- Fill every factual field when the exact U.S. year/trim can be grounded.",
    "- Return null only when the exact trim-year field is genuinely ambiguous or not credibly available after search.",
    "- turbocharged and supercharged must both be explicit booleans when you can tell. If neither applies, return false for both.",
    "- 0-60 should target the requested year/trim specifically and can use a widely cited tested estimate when needed.",
    "- bodyStyle must be exactly one of: suv, sedan, coupe, hatchback, wagon, truck, convertible.",
    "- sizeClass must be exactly one of: subcompact, compact, midsize, full_size.",
    "- powertrain must be exactly one of: gas, hybrid, phev, ev.",
    "- drivetrain must be exactly one of: fwd, awd, rwd, 4wd.",
    "- modelYearStart, modelYearEnd, engineCylinders, horsepower, torque, mpgCity, mpgHighway, and mpgCombined must be bare numbers, not strings.",
    "- engineDisplacement and zeroToSixty must be bare numbers and may use one decimal place, not strings with units.",
    "- Do not return values like '2.0L', '258 hp', 'FWD', or 'Compact sedan'. Return canonical values like 2.0, 258, fwd, sedan, compact.",
    "- facts must include: generation, modelYearStart, modelYearEnd, isCurrent, refreshFlag, bodyStyle, sizeClass, powertrain, drivetrain, turbocharged, supercharged, engineDisplacement, engineCylinders, horsepower, torque, zeroToSixty, mpgCity, mpgHighway, mpgCombined.",
    '- Return exactly one JSON object with this shape: {"facts":{"generation":...,"modelYearStart":...,"modelYearEnd":...,"isCurrent":...,"refreshFlag":...,"bodyStyle":...,"sizeClass":...,"powertrain":...,"drivetrain":...,"turbocharged":...,"supercharged":...,"engineDisplacement":...,"engineCylinders":...,"horsepower":...,"torque":...,"zeroToSixty":...,"mpgCity":...,"mpgHighway":...,"mpgCombined":...}}',
    "- No markdown. No commentary. No extra top-level keys.",
  ]
    .filter(Boolean)
    .join("\n")
}

const buildCarsScoresPrompt = ({
  draft,
  resolvedFacts,
  preferenceBrief,
  tasteDigest,
  referenceCars,
  brandMap,
  runNote,
  mode,
}: {
  draft: CarAiDraftInput
  resolvedFacts: Record<string, unknown>
  preferenceBrief: string | null
  tasteDigest: string | null
  referenceCars: Car[]
  brandMap: Map<string, string>
  runNote?: string | null
  mode: "full" | "slim"
}) => {
  const noteBlock = mode === "full" ? normalizePromptBlock(draft.notes, NOTES_LIMIT) : null
  const preferenceBlock = normalizePromptBlock(preferenceBrief, BRIEF_LIMIT)
  const tasteBlock = mode === "full" ? normalizePromptBlock(tasteDigest, TASTE_DIGEST_LIMIT) : null
  const runNoteBlock = normalizePromptBlock(runNote, RUN_NOTE_LIMIT)
  const factSummary = normalizePromptBlock(summarizeResolvedFacts(resolvedFacts), SCORE_FACT_SUMMARY_LIMIT)

  return [
    "Target vehicle to score:",
    `- Model year: ${draft.modelYearStart ?? "unknown"}`,
    `- Brand: ${draft.brandName.trim() || "unknown"}`,
    `- Model: ${draft.model.trim() || "unknown"}`,
    `- Trim: ${draft.trim.trim() || "unknown / optional"}`,
    factSummary ? `\nGrounded spec summary:\n${factSummary}` : null,
    noteBlock ? `\nNotes:\n${noteBlock}` : null,
    preferenceBlock ? `\nCars preference brief:\n${preferenceBlock}` : null,
    tasteBlock ? `\nCars taste profile digest:\n${tasteBlock}` : null,
    mode === "full" && referenceCars.length > 0 ? `\nReference cars from the saved garage:\n${summarizeCars(referenceCars, brandMap)}` : null,
    runNoteBlock ? `\nRun-specific note:\n${runNoteBlock}` : null,
    "\nInstructions:",
    "- Use the grounded spec summary as your factual baseline.",
    "- Do not anchor to any existing draft scores. Score this car independently from the taste brief, saved reference cars, and grounded facts.",
    "- Estimate how Personal would rate this exact car on a 0 to 5 scale in 0.5 increments.",
    "- Suggest livabilityGrade as well.",
    "- scores must include: reliability, looksPresence, performance, fuelEconomy, interiorTech, drivingDynamics, cityAdaptability, practicality.",
    "- fieldConfidences must cover every score field plus livabilityGrade.",
    '- Return exactly one JSON object with this shape: {"confidence":"high|medium|low","livabilityGrade":"A-|A|B+ etc or null","scores":{"reliability":...,"looksPresence":...,"performance":...,"fuelEconomy":...,"interiorTech":...,"drivingDynamics":...,"cityAdaptability":...,"practicality":...},"fieldConfidences":{"reliability":"high|medium|low|null","looksPresence":"high|medium|low|null","performance":"high|medium|low|null","fuelEconomy":"high|medium|low|null","interiorTech":"high|medium|low|null","drivingDynamics":"high|medium|low|null","cityAdaptability":"high|medium|low|null","practicality":"high|medium|low|null","livabilityGrade":"high|medium|low|null"}}',
    "- No markdown. No commentary. No extra top-level keys.",
  ]
    .filter(Boolean)
    .join("\n")
}

export async function generateCarAiSuggestions(
  input: GenerateCarAiSuggestionsInput
): Promise<CarAiSuggestionResult> {
  if (!input.draft.brandName.trim()) {
    throw new Error("Select or enter a brand before running AI.")
  }
  if (!input.draft.model.trim()) {
    throw new Error("Enter a model before running AI.")
  }
  if (!input.draft.modelYearStart) {
    throw new Error("Set the model year before running AI.")
  }

  const aiSettings = normalizeCarsAiSettings(await getAppSettings("cars"))
  if (!aiSettings.ai_enabled) {
    throw new Error("Cars AI is disabled. Enable it in Settings > Apps > AI.")
  }
  const aiModel = resolveCarsAiModel(aiSettings.ai_model)

  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    throw new Error("Missing OPENAI_API_KEY on the server.")
  }

  const [cars, brands] = await Promise.all([getCars(), getCarBrands()])
  const brandMap = new Map<string, string>(brands.map((brand: CarBrand) => [brand.id, brand.name]))
  const referenceCars = aiSettings.ai_reference_mode === "manual_brief_only" ? [] : buildReferenceCars(cars, input.draft, brandMap).slice(0, 2)
  const tasteDigest =
    aiSettings.ai_reference_mode === "brief_plus_taste_profile_plus_reference_examples"
      ? buildTasteDigest(cars, brandMap)
      : null
  const seededFacts = normalizeCarAiFacts(input.draft.current as Record<string, unknown>)

  let rawFacts: Record<string, unknown> = {}
  let specPassUsedSeededFacts = false

  try {
    const rawSpecs = await runCarsAiPayload({
      apiKey,
      model: aiModel,
      systemPrompt: buildCarsSystemPrompt(aiSettings.ai_base_prompt, "specs"),
      userPrompt: buildCarsSpecsPrompt({
        draft: input.draft,
        runNote: input.runNote,
        mode: "full",
      }),
      slimUserPrompt: buildCarsSpecsPrompt({
        draft: input.draft,
        runNote: input.runNote,
        mode: "slim",
      }),
      withWebSearch: true,
      schema: buildCarsFactsSchema(),
      schemaName: "car_exact_specs",
      structuredMaxOutputTokens: 1500,
      plainJsonMaxOutputTokens: 1400,
      preferredMode: "plain_json",
    })

    const normalizedRawSpecs = coerceRawSpecPayload(rawSpecs)
    rawFacts = {
      ...(normalizedRawSpecs.facts ?? {}),
    }
  } catch (specError) {
    if (!canReuseCurrentFactsForRerun(seededFacts)) {
      throw specError
    }

    specPassUsedSeededFacts = true
    rawFacts = {
      ...seededFacts,
    }
    console.error("Cars AI spec pass failed; reusing saved facts for rerun.", specError)
  }

  let rawScores: RawCarAiPayload = {
    confidence: specPassUsedSeededFacts ? "medium" : null,
    livabilityGrade: null,
    scores: {},
    fieldConfidences: {},
  }

  try {
    rawScores = coerceRawScorePayload(
      await runCarsAiPayload({
      apiKey,
      model: aiModel,
      systemPrompt: buildCarsSystemPrompt(aiSettings.ai_base_prompt, "scores"),
      userPrompt: buildCarsScoresPrompt({
        draft: input.draft,
        resolvedFacts: rawFacts,
        preferenceBrief: aiSettings.ai_preference_brief,
        tasteDigest,
        referenceCars,
        brandMap,
        runNote: input.runNote,
        mode: "full",
      }),
      slimUserPrompt: buildCarsScoresPrompt({
        draft: input.draft,
        resolvedFacts: rawFacts,
        preferenceBrief: aiSettings.ai_preference_brief,
        tasteDigest: null,
        referenceCars: [],
        brandMap,
        runNote: input.runNote,
        mode: "slim",
      }),
      withWebSearch: false,
      schema: buildCarsScoresSchema(),
      schemaName: "car_taste_scores",
      structuredMaxOutputTokens: 700,
      plainJsonMaxOutputTokens: 550,
      preferredMode: "plain_json",
    })
    )
  } catch (scoreError) {
    console.error("Cars AI score pass failed; returning spec-only result.", scoreError)
  }

  const facts = normalizeCarAiFacts({
    ...rawFacts,
    livabilityGrade: rawScores.livabilityGrade,
  })
  const scores = normalizeCarAiScores(rawScores.scores)
  const fieldConfidences = normalizeCarAiFieldConfidences({
    ...(rawScores.fieldConfidences ?? {}),
  })

  return {
    model: aiModel,
    confidence: rawScores.confidence == null ? "medium" : normalizeCarAiConfidence(rawScores.confidence),
    blurb: null,
    facts,
    scores,
    fieldConfidences,
  }
}
