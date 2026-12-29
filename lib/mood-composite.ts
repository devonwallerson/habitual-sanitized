export type MoodCategory = "happy" | "neutral" | "bad"

export type MoodCompositeComponents = {
  moodCore: number | null
  thoughtClarity: number | null
  energy: number | null
  stressInverse: number | null
  focus: number | null
  productivity: number | null
}

export type MoodCompositeConfidenceBand = "high" | "medium" | "low" | "none"

export type MoodCompositeInput = {
  mindToneScore?: number | null
  mindDescriptors?: string[] | null
  primaryMoodTag: string | null
  moodIntensity: number | null
  moodTags: string[] | null
  thoughtPriorities: string[] | null
  energyRating: number | null
  stressRating: number | null
  focusRating: number | null
  productivityRating: number | null
  resolveMoodCategory: (tagId: string) => MoodCategory | undefined
}

export type MoodCompositeResult = {
  score: number | null
  band: "good" | "neutral" | "poor" | null
  confidence: number
  confidenceBand: MoodCompositeConfidenceBand
  components: MoodCompositeComponents
}

type WeightedComponent = {
  key: keyof MoodCompositeComponents
  value: number | null
  weight: number
}

export const MOOD_COMPOSITE_BAND_THRESHOLDS = {
  goodMin: 7.2,
  neutralMin: 5.2,
} as const

export const MOOD_COMPOSITE_THOUGHT_CLARITY_DEFAULT = 5

export const MOOD_COMPOSITE_COMPONENT_CONFIG: Array<{
  key: keyof MoodCompositeComponents
  label: string
  weight: number
  fallback: string
}> = [
  {
    key: "moodCore",
    label: "Primary mood core",
    weight: 0.34,
    fallback: "Falls back to average mood-tag category anchor when primary mood is missing.",
  },
  {
    key: "energy",
    label: "Energy rating",
    weight: 0.14,
    fallback: "Excluded from score when missing.",
  },
  {
    key: "stressInverse",
    label: "Stress (inverse)",
    weight: 0.14,
    fallback: "Excluded from score when missing.",
  },
  {
    key: "focus",
    label: "Focus rating",
    weight: 0.14,
    fallback: "Excluded from score when missing.",
  },
  {
    key: "productivity",
    label: "Productivity rating",
    weight: 0.14,
    fallback: "Excluded from score when missing.",
  },
  {
    key: "thoughtClarity",
    label: "Thought priority clarity",
    weight: 0.1,
    fallback: "Defaults to 5.0 when no thought priorities are logged.",
  },
]

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

const round1 = (value: number) => Math.round(value * 10) / 10

const moodAnchor = (category: MoodCategory) => {
  if (category === "happy") return 8
  if (category === "bad") return 2
  return 5
}

const normalizeStar = (value: number | null) => {
  if (typeof value !== "number") return null
  if (!Number.isFinite(value)) return null
  if (value < 1 || value > 5) return null
  return ((value - 1) / 4) * 10
}

const normalizeToneScore = (value: number | null | undefined) => {
  if (typeof value !== "number") return null
  if (!Number.isFinite(value)) return null
  if (value < 1 || value > 5) return null
  return ((value - 1) / 4) * 10
}

const resolvePrimaryMoodCore = (input: MoodCompositeInput): number | null => {
  const toneScore = normalizeToneScore(input.mindToneScore)
  if (toneScore !== null) return toneScore
  const primaryCategory = input.primaryMoodTag ? input.resolveMoodCategory(input.primaryMoodTag) : undefined
  if (primaryCategory) {
    const anchor = moodAnchor(primaryCategory)
    if (typeof input.moodIntensity !== "number" || !Number.isFinite(input.moodIntensity)) {
      return anchor
    }
    const boundedIntensity = clamp(input.moodIntensity, 1, 5)
    const direction = anchor === 5 ? 0 : anchor > 5 ? 1 : -1
    const intensityDelta = (boundedIntensity - 3) * 0.9 * direction
    return clamp(anchor + intensityDelta, 0, 10)
  }

  const tags = input.moodTags ?? []
  if (tags.length === 0) return null
  const scored = tags
    .map((tag) => {
      const category = input.resolveMoodCategory(tag)
      if (!category) return null
      return moodAnchor(category)
    })
    .filter((value) => value !== null) as number[]
  if (scored.length === 0) return null
  return scored.reduce((sum, value) => sum + value, 0) / scored.length
}

const resolveThoughtClarity = (thoughtPriorities: string[] | null, mindDescriptors?: string[] | null) => {
  const priorities = Array.isArray(thoughtPriorities)
    ? thoughtPriorities.filter((item) => item.trim().length > 0)
    : []
  const descriptors = Array.isArray(mindDescriptors)
    ? mindDescriptors.filter((item) => item.trim().length > 0)
    : []
  const count = priorities.length > 0 ? priorities.length : descriptors.length
  if (count <= 0) return MOOD_COMPOSITE_THOUGHT_CLARITY_DEFAULT
  if (count === 1) return 6.5
  if (count === 2) return 5.5
  return 4.5
}

const toBand = (score: number | null): MoodCompositeResult["band"] => {
  if (score === null) return null
  if (score >= MOOD_COMPOSITE_BAND_THRESHOLDS.goodMin) return "good"
  if (score >= MOOD_COMPOSITE_BAND_THRESHOLDS.neutralMin) return "neutral"
  return "poor"
}

const confidenceToBand = (confidence: number): MoodCompositeConfidenceBand => {
  if (confidence >= 0.85) return "high"
  if (confidence >= 0.6) return "medium"
  if (confidence > 0) return "low"
  return "none"
}

export const computeMoodComposite = (input: MoodCompositeInput): MoodCompositeResult => {
  const components = {
    moodCore: resolvePrimaryMoodCore(input),
    thoughtClarity: resolveThoughtClarity(input.thoughtPriorities, input.mindDescriptors),
    energy: normalizeStar(input.energyRating),
    stressInverse: (() => {
      const stress = normalizeStar(input.stressRating)
      return stress === null ? null : 10 - stress
    })(),
    focus: normalizeStar(input.focusRating),
    productivity: normalizeStar(input.productivityRating),
  }

  const weighted: WeightedComponent[] = MOOD_COMPOSITE_COMPONENT_CONFIG.map((item) => ({
    key: item.key,
    value: components[item.key],
    weight: item.weight,
  }))

  const available = weighted.filter((item) => typeof item.value === "number")
  const availableWeight = available.reduce((sum, item) => sum + item.weight, 0)
  if (availableWeight <= 0) {
    return {
      score: null,
      band: null,
      confidence: 0,
      confidenceBand: "none",
      components,
    }
  }

  const weightedSum = available.reduce((sum, item) => sum + ((item.value as number) * item.weight), 0)
  const score = round1(weightedSum / availableWeight)

  return {
    score,
    band: toBand(score),
    confidence: round1(availableWeight),
    confidenceBand: confidenceToBand(availableWeight),
    components,
  }
}
