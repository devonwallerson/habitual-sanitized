export const DAILY_SUPPLEMENT_TRACKING_MODES = ["toggle", "scheduled", "dose"] as const
export const DAILY_SUPPLEMENT_SLOTS = ["am", "pm", "as_needed"] as const
export const DAILY_SYMPTOM_CATEGORIES = [
  "general",
  "gi",
  "neuro",
  "respiratory",
  "musculoskeletal",
  "travel_environment",
] as const

export type DailySupplementTrackingMode = (typeof DAILY_SUPPLEMENT_TRACKING_MODES)[number]
export type DailySupplementSlot = (typeof DAILY_SUPPLEMENT_SLOTS)[number]
export type DailySymptomCategory = (typeof DAILY_SYMPTOM_CATEGORIES)[number]

export interface DailySupplementDefinition {
  id: string
  name: string
  trackingMode: DailySupplementTrackingMode
  defaultSlots: DailySupplementSlot[]
  unit: string | null
  active: boolean
  required: boolean
  sortOrder: number
  aliases: string[]
}

export interface DailyMindDescriptor {
  id: string
  label: string
  active: boolean
  sortOrder: number
}

export interface DailySymptomDefinition {
  id: string
  label: string
  category: DailySymptomCategory
  active: boolean
  sortOrder: number
}

export interface DailyContextTagDefinition {
  id: string
  label: string
  active: boolean
  sortOrder: number
}

export interface SupplementData {
  taken: boolean
  amount?: number | null
  unit?: string | null
  label?: string
  slots?: Partial<Record<DailySupplementSlot, boolean>>
  grams?: number
  minoxidilMorningTaken?: boolean
  minoxidilNightTaken?: boolean
  minoxidilMorningMg?: number
  minoxidilNightMg?: number
}

const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/['"]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")

const createDefinition = (
  name: string,
  trackingMode: DailySupplementTrackingMode,
  defaultSlots: DailySupplementSlot[],
  sortOrder: number,
  options?: Partial<Pick<DailySupplementDefinition, "unit" | "required" | "aliases" | "id">>
): DailySupplementDefinition => ({
  id: options?.id ?? slugify(name),
  name,
  trackingMode,
  defaultSlots,
  unit: options?.unit ?? null,
  active: true,
  required: options?.required ?? false,
  sortOrder,
  aliases: options?.aliases ?? [],
})

export const DEFAULT_DAILY_SUPPLEMENT_DEFINITIONS: DailySupplementDefinition[] = [
  createDefinition("Creatine", "dose", ["am"], 0, { unit: "g", required: true, aliases: ["creatine"] }),
  createDefinition("Minoxidil", "scheduled", ["am", "pm"], 1, {
    required: true,
    aliases: ["minoxidil"],
  }),
  createDefinition("Zinc", "toggle", ["pm"], 2),
  createDefinition("Ashwagandha", "toggle", ["pm"], 3),
  createDefinition("Vitamin D", "toggle", ["am"], 4),
  createDefinition("Vitamin C", "toggle", ["am"], 5),
  createDefinition("Maca Root", "toggle", ["am"], 6),
  createDefinition("Digestive Enzymes", "toggle", ["as_needed"], 7),
  createDefinition("CBD Oil", "toggle", ["pm"], 8),
  createDefinition("Fish Oil", "toggle", ["am"], 9),
  createDefinition("L Carnitine", "toggle", ["am"], 10),
  createDefinition("Magnesium", "toggle", ["pm"], 11),
  createDefinition("L Theanine", "toggle", ["pm"], 12),
  createDefinition("Retinol", "toggle", ["pm"], 13),
]

export const DEFAULT_DAILY_MIND_DESCRIPTORS: DailyMindDescriptor[] = [
  { id: "clear", label: "Clear", active: true, sortOrder: 0 },
  { id: "restless", label: "Restless", active: true, sortOrder: 1 },
  { id: "grounded", label: "Grounded", active: true, sortOrder: 2 },
  { id: "driven", label: "Driven", active: true, sortOrder: 3 },
  { id: "flat", label: "Flat", active: true, sortOrder: 4 },
  { id: "hopeful", label: "Hopeful", active: true, sortOrder: 5 },
]

export const DEFAULT_DAILY_SYMPTOM_DEFINITIONS: DailySymptomDefinition[] = [
  { id: "fatigue", label: "Fatigue", category: "general", active: true, sortOrder: 0 },
  { id: "nausea", label: "Nausea", category: "general", active: true, sortOrder: 1 },
  { id: "vomiting", label: "Vomiting", category: "general", active: true, sortOrder: 2 },
  { id: "low_appetite", label: "Low appetite", category: "general", active: true, sortOrder: 3 },
  { id: "bloating", label: "Bloating", category: "gi", active: true, sortOrder: 10 },
  { id: "heartburn", label: "Heartburn", category: "gi", active: true, sortOrder: 11 },
  { id: "stomach_pain", label: "Stomach pain", category: "gi", active: true, sortOrder: 12 },
  { id: "constipation", label: "Constipation", category: "gi", active: true, sortOrder: 13 },
  { id: "diarrhea", label: "Diarrhea", category: "gi", active: true, sortOrder: 14 },
  { id: "gas", label: "Gas", category: "gi", active: true, sortOrder: 15 },
  { id: "cramping", label: "Cramping", category: "gi", active: true, sortOrder: 16 },
  { id: "brain_fog", label: "Brain fog", category: "neuro", active: true, sortOrder: 20 },
  { id: "headache", label: "Headache", category: "neuro", active: true, sortOrder: 21 },
  { id: "migraine", label: "Migraine", category: "neuro", active: true, sortOrder: 22 },
  { id: "dizziness", label: "Dizziness", category: "neuro", active: true, sortOrder: 23 },
  { id: "light_sensitivity", label: "Light sensitivity", category: "neuro", active: true, sortOrder: 24 },
  { id: "sinus_pressure", label: "Sinus pressure", category: "respiratory", active: true, sortOrder: 30 },
  { id: "congestion", label: "Congestion", category: "respiratory", active: true, sortOrder: 31 },
  { id: "sneezing", label: "Sneezing", category: "respiratory", active: true, sortOrder: 32 },
  { id: "sore_throat", label: "Sore throat", category: "respiratory", active: true, sortOrder: 33 },
  { id: "cough", label: "Cough", category: "respiratory", active: true, sortOrder: 34 },
  { id: "allergy_flare", label: "Allergy flare", category: "respiratory", active: true, sortOrder: 35 },
  { id: "shortness_of_breath", label: "Shortness of breath", category: "respiratory", active: true, sortOrder: 36 },
  { id: "joint_pain", label: "Joint pain", category: "musculoskeletal", active: true, sortOrder: 40 },
  { id: "muscle_soreness", label: "Muscle soreness", category: "musculoskeletal", active: true, sortOrder: 41 },
  { id: "stiffness", label: "Stiffness", category: "musculoskeletal", active: true, sortOrder: 42 },
  { id: "cramps", label: "Cramps", category: "musculoskeletal", active: true, sortOrder: 43 },
  { id: "lower_back_pain", label: "Lower back pain", category: "musculoskeletal", active: true, sortOrder: 44 },
  { id: "jet_lag", label: "Jet lag", category: "travel_environment", active: true, sortOrder: 50 },
  { id: "dehydration", label: "Dehydration", category: "travel_environment", active: true, sortOrder: 51 },
  { id: "motion_sickness", label: "Motion sickness", category: "travel_environment", active: true, sortOrder: 52 },
  { id: "sunburn", label: "Sunburn", category: "travel_environment", active: true, sortOrder: 53 },
]

export const DEFAULT_DAILY_CONTEXT_TAGS: DailyContextTagDefinition[] = [
  { id: "restaurant", label: "Restaurant", active: true, sortOrder: 0 },
  { id: "late_night", label: "Late night", active: true, sortOrder: 1 },
  { id: "social_day", label: "Social day", active: true, sortOrder: 2 },
  { id: "work_push", label: "Work push", active: true, sortOrder: 3 },
  { id: "weather_shift", label: "Weather shift", active: true, sortOrder: 4 },
  { id: "travel_day", label: "Travel day", active: true, sortOrder: 5 },
]

const sortByOrderAndLabel = <T extends { sortOrder: number; label?: string; name?: string }>(items: T[]) =>
  items
    .slice()
    .sort((left, right) =>
      left.sortOrder === right.sortOrder
        ? String(left.label ?? left.name ?? "").localeCompare(String(right.label ?? right.name ?? ""))
        : left.sortOrder - right.sortOrder
    )

export const normalizeSupplementDefinitionId = (value: string) => slugify(value)

export const normalizeSupplementDefinitions = (value: unknown): DailySupplementDefinition[] => {
  const source = Array.isArray(value) ? value : DEFAULT_DAILY_SUPPLEMENT_DEFINITIONS
  const seen = new Set<string>()
  const normalized = source
    .map((entry, index) => {
      if (!entry || typeof entry !== "object") return null
      const raw = entry as Partial<DailySupplementDefinition>
      const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : null
      if (!name) return null
      const id = normalizeSupplementDefinitionId(typeof raw.id === "string" && raw.id.trim() ? raw.id : name)
      if (!id || seen.has(id)) return null
      seen.add(id)
      const trackingMode: DailySupplementTrackingMode = DAILY_SUPPLEMENT_TRACKING_MODES.includes(
        raw.trackingMode as DailySupplementTrackingMode
      )
        ? (raw.trackingMode as DailySupplementTrackingMode)
        : "toggle"
      const defaultSlots = Array.isArray(raw.defaultSlots)
        ? raw.defaultSlots.filter((slot): slot is DailySupplementSlot =>
            DAILY_SUPPLEMENT_SLOTS.includes(slot as DailySupplementSlot)
          )
        : []
      return {
        id,
        name,
        trackingMode,
        defaultSlots: defaultSlots.length > 0 ? defaultSlots : trackingMode === "scheduled" ? ["am", "pm"] : ["am"],
        unit: typeof raw.unit === "string" && raw.unit.trim() ? raw.unit.trim() : null,
        active: raw.active !== false,
        required: raw.required === true,
        sortOrder: typeof raw.sortOrder === "number" ? raw.sortOrder : index,
        aliases: Array.isArray(raw.aliases)
          ? raw.aliases.filter((alias): alias is string => typeof alias === "string" && alias.trim().length > 0)
          : [],
      } satisfies DailySupplementDefinition
    })
    .filter((entry): entry is DailySupplementDefinition => Boolean(entry))

  return normalized.length > 0 ? sortByOrderAndLabel(normalized) : [...DEFAULT_DAILY_SUPPLEMENT_DEFINITIONS]
}

const normalizeDescriptorList = <T extends { id: string; label: string; active: boolean; sortOrder: number }>(
  value: unknown,
  fallback: T[]
): T[] => {
  const source = Array.isArray(value) ? value : fallback
  const seen = new Set<string>()
  const normalized = source
    .map((entry, index) => {
      if (!entry || typeof entry !== "object") return null
      const raw = entry as Partial<T>
      const label = typeof raw.label === "string" && raw.label.trim() ? raw.label.trim() : null
      if (!label) return null
      const id = normalizeSupplementDefinitionId(typeof raw.id === "string" && raw.id.trim() ? raw.id : label)
      if (!id || seen.has(id)) return null
      seen.add(id)
      return {
        ...(raw as T),
        id,
        label,
        active: raw.active !== false,
        sortOrder: typeof raw.sortOrder === "number" ? raw.sortOrder : index,
      }
    })
    .filter((entry): entry is T => Boolean(entry))

  return normalized.length > 0 ? sortByOrderAndLabel(normalized) : fallback
}

export const normalizeMindDescriptors = (value: unknown): DailyMindDescriptor[] =>
  normalizeDescriptorList(value, DEFAULT_DAILY_MIND_DESCRIPTORS)

export const normalizeSymptomDefinitions = (value: unknown): DailySymptomDefinition[] => {
  const items = normalizeDescriptorList(value, DEFAULT_DAILY_SYMPTOM_DEFINITIONS)
  const existingIds = new Set(items.map((item) => item.id))
  const merged = [
    ...items,
    ...DEFAULT_DAILY_SYMPTOM_DEFINITIONS.filter((item) => !existingIds.has(item.id)),
  ]

  return sortByOrderAndLabel(
    merged.map((item) => ({
      ...item,
      category: DAILY_SYMPTOM_CATEGORIES.includes((item as DailySymptomDefinition).category)
        ? (item as DailySymptomDefinition).category
        : "general",
    }))
  )
}

export const normalizeContextTags = (value: unknown): DailyContextTagDefinition[] =>
  normalizeDescriptorList(value, DEFAULT_DAILY_CONTEXT_TAGS)

export const normalizeDailySettingsValue = (value: Record<string, unknown> | null | undefined) => ({
  supplementDefinitions: normalizeSupplementDefinitions(value?.supplement_definitions),
  mindDescriptors: normalizeMindDescriptors(value?.mind_descriptors),
  symptomDefinitions: normalizeSymptomDefinitions(value?.symptom_definitions),
  contextTags: normalizeContextTags(value?.context_tags),
  showTravelSummary: value?.show_travel_summary !== false,
})

const normalizeNumber = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null)

export const isSupplementTaken = (data: SupplementData | null | undefined) => {
  if (!data) return false
  if (data.taken) return true
  if (typeof data.amount === "number" && data.amount > 0) return true
  if (typeof data.grams === "number" && data.grams > 0) return true
  if (data.minoxidilMorningTaken || data.minoxidilNightTaken) return true
  return Object.values(data.slots ?? {}).some(Boolean)
}

export const getSupplementAmount = (data: SupplementData | null | undefined) => {
  if (!data) return null
  if (typeof data.amount === "number" && Number.isFinite(data.amount)) return data.amount
  if (typeof data.grams === "number" && Number.isFinite(data.grams)) return data.grams
  return null
}

export const getSupplementSlotTaken = (
  data: SupplementData | null | undefined,
  slot: DailySupplementSlot
) => {
  if (!data) return false
  if (data.slots && typeof data.slots[slot] === "boolean") return data.slots[slot] === true
  if (slot === "am" && data.minoxidilMorningTaken) return true
  if (slot === "pm" && data.minoxidilNightTaken) return true
  return slot === "as_needed" ? isSupplementTaken(data) : false
}

export const resolveSupplementDefinition = (
  definitions: DailySupplementDefinition[],
  key: string
) => {
  const normalizedKey = normalizeSupplementDefinitionId(key)
  return (
    definitions.find((definition) => definition.id === normalizedKey) ??
    definitions.find((definition) =>
      [definition.name, ...(definition.aliases ?? [])]
        .map((value) => normalizeSupplementDefinitionId(value))
        .includes(normalizedKey)
    ) ??
    null
  )
}

export const normalizeSupplementLogs = (
  value: unknown,
  definitions: DailySupplementDefinition[] = DEFAULT_DAILY_SUPPLEMENT_DEFINITIONS
): Record<string, SupplementData> => {
  if (!value) return {}
  if (Array.isArray(value)) {
    return value.reduce<Record<string, SupplementData>>((acc, name) => {
      if (typeof name !== "string" || !name.trim()) return acc
      const definition = resolveSupplementDefinition(definitions, name)
      const key = definition?.id ?? normalizeSupplementDefinitionId(name)
      acc[key] = {
        taken: true,
        label: definition?.name ?? name.trim(),
      }
      return acc
    }, {})
  }
  if (typeof value !== "object") return {}

  return Object.entries(value as Record<string, unknown>).reduce<Record<string, SupplementData>>((acc, [key, rawData]) => {
    if (!key.trim()) return acc
    const definition = resolveSupplementDefinition(definitions, key)
    const nextKey = definition?.id ?? normalizeSupplementDefinitionId(key)
    if (!nextKey) return acc

    if (typeof rawData === "boolean") {
      acc[nextKey] = {
        taken: rawData,
        label: definition?.name ?? key,
      }
      return acc
    }

    if (!rawData || typeof rawData !== "object" || Array.isArray(rawData)) return acc
    const raw = rawData as Record<string, unknown>
    const amount = normalizeNumber(raw.amount) ?? normalizeNumber(raw.grams)
    const slots = raw.slots && typeof raw.slots === "object" && !Array.isArray(raw.slots)
      ? Object.fromEntries(
          Object.entries(raw.slots as Record<string, unknown>)
            .filter(([slot]) => DAILY_SUPPLEMENT_SLOTS.includes(slot as DailySupplementSlot))
            .map(([slot, slotValue]) => [slot, slotValue === true])
        )
      : undefined

    acc[nextKey] = {
      taken:
        raw.taken === true ||
        (typeof amount === "number" && amount > 0) ||
        raw.minoxidilMorningTaken === true ||
        raw.minoxidilNightTaken === true ||
        Object.values(slots ?? {}).some(Boolean),
      amount,
      unit: typeof raw.unit === "string" && raw.unit.trim() ? raw.unit.trim() : definition?.unit ?? null,
      label:
        typeof raw.label === "string" && raw.label.trim()
          ? raw.label.trim()
          : definition?.name ?? key,
      slots,
      grams: normalizeNumber(raw.grams) ?? undefined,
      minoxidilMorningTaken: raw.minoxidilMorningTaken === true,
      minoxidilNightTaken: raw.minoxidilNightTaken === true,
      minoxidilMorningMg: normalizeNumber(raw.minoxidilMorningMg) ?? undefined,
      minoxidilNightMg: normalizeNumber(raw.minoxidilNightMg) ?? undefined,
    }
    return acc
  }, {})
}

export const buildSupplementSavePayload = (
  logs: Record<string, SupplementData>,
  definitions: DailySupplementDefinition[]
): Record<string, SupplementData> => {
  const cleaned = Object.entries(logs).reduce<Record<string, SupplementData>>((acc, [key, rawData]) => {
    const definition = resolveSupplementDefinition(definitions, key)
    const nextKey = definition?.id ?? normalizeSupplementDefinitionId(key)
    if (!nextKey) return acc
    const amount = getSupplementAmount(rawData)
    const slots = rawData.slots
      ? Object.fromEntries(
          Object.entries(rawData.slots).filter(
            ([slot, taken]) => DAILY_SUPPLEMENT_SLOTS.includes(slot as DailySupplementSlot) && taken === true
          )
        )
      : undefined
    const taken = isSupplementTaken(rawData)
    if (!taken && !amount && (!slots || Object.keys(slots).length === 0)) return acc

    acc[nextKey] = {
      taken,
      amount,
      unit: rawData.unit ?? definition?.unit ?? null,
      label: rawData.label ?? definition?.name ?? nextKey,
      slots: slots && Object.keys(slots).length > 0 ? slots : undefined,
    }
    return acc
  }, {})

  return cleaned
}

export const findSupplementEntryByToken = (
  logs: Record<string, SupplementData>,
  token: string
) => {
  const normalizedToken = normalizeSupplementDefinitionId(token)
  return (
    Object.entries(logs).find(([key, data]) => {
      const label = data.label ?? key
      return (
        normalizeSupplementDefinitionId(key).includes(normalizedToken) ||
        normalizeSupplementDefinitionId(label).includes(normalizedToken)
      )
    }) ?? null
  )
}

export const getSupplementDisplayName = (
  supplementId: string,
  data: SupplementData | undefined,
  definitions: DailySupplementDefinition[] = DEFAULT_DAILY_SUPPLEMENT_DEFINITIONS
) => {
  const definition = resolveSupplementDefinition(definitions, supplementId)
  return definition?.name ?? data?.label ?? supplementId
}

export interface SupplementAnalyticsPoint {
  date: string
  taken: boolean
  amount: number | null
  takenSlots: Record<DailySupplementSlot, boolean>
  doseCount: number
  expectedDoseCount: number
}

export interface SupplementSeriesStats {
  totalDays: number
  daysTaken: number
  fullDoseDays: number
  partialDoseDays: number
  consistencyPercent: number | null
  currentStreak: number
  longestStreak: number
  lastTakenDate: string | null
  takenToday: boolean
  avgAmount: number | null
}

const EMPTY_TAKEN_SLOTS: Record<DailySupplementSlot, boolean> = {
  am: false,
  pm: false,
  as_needed: false,
}

const resolveAnalyticsSupplement = (
  supplements: unknown,
  supplementToken: string,
  definitions: DailySupplementDefinition[]
) => {
  const normalized = normalizeSupplementLogs(supplements, definitions)
  const definition = resolveSupplementDefinition(definitions, supplementToken)
  if (definition) {
    const exact = normalized[definition.id]
    if (exact) {
      return { definition, data: exact }
    }
  }
  const fallback = findSupplementEntryByToken(normalized, supplementToken)
  return {
    definition: definition ?? (fallback ? resolveSupplementDefinition(definitions, fallback[0]) : null),
    data: fallback?.[1] ?? null,
  }
}

const getExpectedDoseCount = (
  definition: DailySupplementDefinition | null,
  data: SupplementData | null
) => {
  if (definition?.trackingMode === "scheduled") {
    return Math.max(1, definition.defaultSlots.length)
  }
  if (definition?.trackingMode === "dose" || definition?.trackingMode === "toggle") {
    return 1
  }
  const slotCount = Object.values(data?.slots ?? {}).filter(Boolean).length
  return Math.max(1, slotCount)
}

export const collectSupplementAnalyticsDates = (
  entries: Array<{ date: string; supplements: unknown }>,
  supplementToken: string,
  definitions: DailySupplementDefinition[] = DEFAULT_DAILY_SUPPLEMENT_DEFINITIONS
) =>
  entries
    .filter((entry) => {
      const supplement = resolveAnalyticsSupplement(entry.supplements, supplementToken, definitions)
      return supplement.data ? isSupplementTaken(supplement.data) : false
    })
    .map((entry) => entry.date)
    .sort()

export const buildSupplementAnalyticsSeries = (
  entries: Array<{ date: string; supplements: unknown }>,
  supplementToken: string,
  dateKeys: string[],
  definitions: DailySupplementDefinition[] = DEFAULT_DAILY_SUPPLEMENT_DEFINITIONS
): SupplementAnalyticsPoint[] => {
  const entriesByDate = new Map(entries.map((entry) => [entry.date, entry]))
  const definition = resolveSupplementDefinition(definitions, supplementToken)

  return dateKeys.map((date) => {
    const entry = entriesByDate.get(date)
    const supplement = resolveAnalyticsSupplement(entry?.supplements ?? null, supplementToken, definitions)
    const data = supplement.data
    const expectedDoseCount = getExpectedDoseCount(supplement.definition ?? definition, data)
    const takenSlots: Record<DailySupplementSlot, boolean> = {
      am: getSupplementSlotTaken(data, "am"),
      pm: getSupplementSlotTaken(data, "pm"),
      as_needed: getSupplementSlotTaken(data, "as_needed"),
    }
    const trackedSlots =
      supplement.definition?.trackingMode === "scheduled" && supplement.definition.defaultSlots.length > 0
        ? supplement.definition.defaultSlots
        : (["am", "pm", "as_needed"] as DailySupplementSlot[])
    const doseCount = trackedSlots.reduce(
      (count, slot) => (takenSlots[slot] ? count + 1 : count),
      0
    )

    return {
      date,
      taken: data ? isSupplementTaken(data) : false,
      amount: getSupplementAmount(data),
      takenSlots: data ? takenSlots : { ...EMPTY_TAKEN_SLOTS },
      doseCount: data && doseCount > 0 ? doseCount : data && isSupplementTaken(data) ? 1 : 0,
      expectedDoseCount,
    }
  })
}

export const computeSupplementSeriesStats = (
  series: SupplementAnalyticsPoint[],
  todayKey: string
): SupplementSeriesStats => {
  if (series.length === 0) {
    return {
      totalDays: 0,
      daysTaken: 0,
      fullDoseDays: 0,
      partialDoseDays: 0,
      consistencyPercent: null,
      currentStreak: 0,
      longestStreak: 0,
      lastTakenDate: null,
      takenToday: false,
      avgAmount: null,
    }
  }

  const totalDays = series.length
  const daysTaken = series.filter((point) => point.taken).length
  const streakSeries = series.filter((point) => point.date < todayKey)
  let currentStreak = 0
  for (let index = streakSeries.length - 1; index >= 0; index -= 1) {
    if (!streakSeries[index].taken) break
    currentStreak += 1
  }

  let longestStreak = 0
  let streak = 0
  streakSeries.forEach((point) => {
    if (point.taken) {
      streak += 1
      longestStreak = Math.max(longestStreak, streak)
    } else {
      streak = 0
    }
  })

  let fullDoseDays = 0
  let partialDoseDays = 0
  let totalScore = 0
  series.forEach((point) => {
    const expected = Math.max(1, point.expectedDoseCount)
    const score = point.taken ? Math.min(point.doseCount / expected || 1, 1) : 0
    if (score >= 1) {
      fullDoseDays += 1
    } else if (score > 0) {
      partialDoseDays += 1
    }
    totalScore += score
  })

  const consistencyPercent = totalDays > 0 ? Math.round((totalScore / totalDays) * 100) : null
  const lastTakenDate = [...series].reverse().find((point) => point.taken)?.date ?? null
  const takenToday = series.find((point) => point.date === todayKey)?.taken ?? false
  const amounts = series
    .map((point) => point.amount)
    .filter((value): value is number => typeof value === "number")
  const avgAmount = amounts.length > 0 ? amounts.reduce((sum, value) => sum + value, 0) / amounts.length : null

  return {
    totalDays,
    daysTaken,
    fullDoseDays,
    partialDoseDays,
    consistencyPercent,
    currentStreak,
    longestStreak,
    lastTakenDate,
    takenToday,
    avgAmount,
  }
}
