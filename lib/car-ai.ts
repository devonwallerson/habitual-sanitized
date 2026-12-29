import type {
  Car,
  CarBodyStyle,
  CarBrand,
  CarDrivetrain,
  CarPowertrain,
  CarRatings,
  CarSizeClass,
  LivabilityGrade,
} from "@/lib/cars-mock"

export type CarAiConfidence = "high" | "medium" | "low"

export const CAR_AI_BODY_STYLE_OPTIONS = ["suv", "sedan", "coupe", "hatchback", "wagon", "truck", "convertible"] as const
export const CAR_AI_SIZE_CLASS_OPTIONS = ["subcompact", "compact", "midsize", "full_size"] as const
export const CAR_AI_POWERTRAIN_OPTIONS = ["gas", "hybrid", "phev", "ev"] as const
export const CAR_AI_DRIVETRAIN_OPTIONS = ["fwd", "awd", "rwd", "4wd"] as const
export const CAR_AI_LIVABILITY_OPTIONS = [
  "A+",
  "A",
  "A-",
  "B+",
  "B",
  "B-",
  "C+",
  "C",
  "C-",
  "D+",
  "D",
  "D-",
  "F",
] as const

export const CAR_AI_SCORE_FIELDS = [
  { key: "reliability", label: "Reliability", outputKey: "reliability" },
  { key: "looksPresence", label: "Looks + Presence", outputKey: "looksPresence" },
  { key: "performance", label: "Performance", outputKey: "performance" },
  { key: "fuelEconomy", label: "Fuel Economy", outputKey: "fuelEconomy" },
  { key: "interiorTech", label: "Interior + Tech", outputKey: "interiorTech" },
  { key: "drivingDynamics", label: "Driving Dynamics", outputKey: "drivingDynamics" },
  { key: "cityAdaptability", label: "City Adaptability", outputKey: "cityAdaptability" },
  { key: "practicality", label: "Practicality", outputKey: "practicality" },
] as const

export const CAR_AI_FACT_FIELDS = [
  { key: "generation", label: "Generation", outputKey: "generation" },
  { key: "modelYearStart", label: "Year Start", outputKey: "modelYearStart" },
  { key: "modelYearEnd", label: "Year End", outputKey: "modelYearEnd" },
  { key: "isCurrent", label: "Current", outputKey: "isCurrent" },
  { key: "refreshFlag", label: "Refresh", outputKey: "refreshFlag" },
  { key: "bodyStyle", label: "Body Style", outputKey: "bodyStyle" },
  { key: "sizeClass", label: "Size Class", outputKey: "sizeClass" },
  { key: "powertrain", label: "Powertrain", outputKey: "powertrain" },
  { key: "drivetrain", label: "Drivetrain", outputKey: "drivetrain" },
  { key: "turbocharged", label: "Turbocharged", outputKey: "turbocharged" },
  { key: "supercharged", label: "Supercharged", outputKey: "supercharged" },
  { key: "engineDisplacement", label: "Displacement", outputKey: "engineDisplacement" },
  { key: "engineCylinders", label: "Cylinders", outputKey: "engineCylinders" },
  { key: "horsepower", label: "Horsepower", outputKey: "horsepower" },
  { key: "torque", label: "Torque", outputKey: "torque" },
  { key: "zeroToSixty", label: "0-60", outputKey: "zeroToSixty" },
  { key: "mpgCity", label: "MPG City", outputKey: "mpgCity" },
  { key: "mpgHighway", label: "MPG Highway", outputKey: "mpgHighway" },
  { key: "mpgCombined", label: "MPG Combined", outputKey: "mpgCombined" },
  { key: "livabilityGrade", label: "Livability", outputKey: "livabilityGrade" },
] as const

export type CarAiScoreKey = (typeof CAR_AI_SCORE_FIELDS)[number]["key"]
export type CarAiFactKey = (typeof CAR_AI_FACT_FIELDS)[number]["key"]
export type CarAiFieldKey = CarAiScoreKey | CarAiFactKey

export type CarAiScoreValues = Record<CarAiScoreKey, number | null>

export type CarAiFactValues = {
  generation: string | null
  modelYearStart: number | null
  modelYearEnd: number | null
  isCurrent: boolean | null
  refreshFlag: boolean | null
  bodyStyle: CarBodyStyle | null
  sizeClass: CarSizeClass | null
  powertrain: CarPowertrain | null
  drivetrain: CarDrivetrain | null
  turbocharged: boolean | null
  supercharged: boolean | null
  engineDisplacement: number | null
  engineCylinders: number | null
  horsepower: number | null
  torque: number | null
  zeroToSixty: number | null
  mpgCity: number | null
  mpgHighway: number | null
  mpgCombined: number | null
  livabilityGrade: LivabilityGrade | null
}

export type CarAiCurrentValues = CarAiFactValues & CarAiScoreValues

export type CarAiDraftInput = {
  carId?: string | null
  brandName: string
  model: string
  trim: string
  modelYearStart: number | null
  notes?: string | null
  current: CarAiCurrentValues
}

export type CarAiSuggestionResult = {
  model: string
  confidence: CarAiConfidence
  blurb: string | null
  facts: CarAiFactValues
  scores: CarAiScoreValues
  fieldConfidences: Record<CarAiFieldKey, CarAiConfidence | null>
}

export const EMPTY_CAR_AI_VALUES: CarAiCurrentValues = {
  generation: null,
  modelYearStart: null,
  modelYearEnd: null,
  isCurrent: null,
  refreshFlag: null,
  bodyStyle: null,
  sizeClass: null,
  powertrain: null,
  drivetrain: null,
  turbocharged: null,
  supercharged: null,
  engineDisplacement: null,
  engineCylinders: null,
  horsepower: null,
  torque: null,
  zeroToSixty: null,
  mpgCity: null,
  mpgHighway: null,
  mpgCombined: null,
  livabilityGrade: null,
  reliability: null,
  looksPresence: null,
  performance: null,
  fuelEconomy: null,
  interiorTech: null,
  drivingDynamics: null,
  cityAdaptability: null,
  practicality: null,
}

const CAR_AI_BODY_STYLE_SET = new Set<string>(CAR_AI_BODY_STYLE_OPTIONS)
const CAR_AI_SIZE_CLASS_SET = new Set<string>(CAR_AI_SIZE_CLASS_OPTIONS)
const CAR_AI_POWERTRAIN_SET = new Set<string>(CAR_AI_POWERTRAIN_OPTIONS)
const CAR_AI_DRIVETRAIN_SET = new Set<string>(CAR_AI_DRIVETRAIN_OPTIONS)
const CAR_AI_LIVABILITY_SET = new Set<string>(CAR_AI_LIVABILITY_OPTIONS)

const normalizeBoolean = (value: unknown) => {
  if (value === true) return true
  if (value === false) return false
  if (typeof value !== "string") return null

  const cleaned = value.trim().toLowerCase()
  if (["true", "yes", "y", "1"].includes(cleaned)) return true
  if (["false", "no", "n", "0"].includes(cleaned)) return false
  return null
}

export const normalizeCarAiConfidence = (value: unknown): CarAiConfidence => {
  if (value === "high" || value === "medium" || value === "low") return value
  return "medium"
}

export const normalizeCarAiScore = (value: unknown) => {
  if (typeof value !== "number" || !Number.isFinite(value)) return null
  const clamped = Math.min(5, Math.max(0, value))
  return Math.round(clamped * 2) / 2
}

const roundNumber = (value: number, digits = 0) => {
  if (!Number.isFinite(value)) return null
  if (digits <= 0) return Math.round(value)
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

const extractFirstNumber = (value: string) => {
  const match = value.replaceAll(",", "").match(/-?\d+(?:\.\d+)?/)
  if (!match) return null

  const parsed = Number(match[0])
  return Number.isFinite(parsed) ? parsed : null
}

const normalizeNumber = (value: unknown, digits = 0) => {
  if (typeof value === "number") return roundNumber(value, digits)
  if (typeof value !== "string") return null

  const parsed = extractFirstNumber(value.trim())
  return parsed === null ? null : roundNumber(parsed, digits)
}

export const normalizeModelYear = (value: unknown) => {
  const year = normalizeNumber(value)
  if (year === null) return null
  return year >= 1950 && year <= 2100 ? year : null
}

export const normalizeCarAiString = (value: unknown, maxLength = 80) => {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed) return null
  return trimmed.slice(0, maxLength)
}

const normalizeLookupToken = (value: unknown) => {
  if (typeof value !== "string") return null
  return value
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
}

export const normalizeCarBodyStyle = (value: unknown): CarBodyStyle | null => {
  const cleaned = normalizeLookupToken(value)
  if (!cleaned) return null
  if (CAR_AI_BODY_STYLE_SET.has(cleaned)) return cleaned as CarBodyStyle
  if (cleaned.includes("sport utility") || cleaned.includes("crossover") || cleaned.includes("cuv") || cleaned.includes("suv")) return "suv"
  if (cleaned.includes("convertible") || cleaned.includes("cabriolet") || cleaned.includes("roadster") || cleaned.includes("spyder")) return "convertible"
  if (cleaned.includes("hatchback") || cleaned.includes("liftback")) return "hatchback"
  if (cleaned.includes("wagon") || cleaned.includes("estate")) return "wagon"
  if (cleaned.includes("pickup") || cleaned.includes("truck")) return "truck"
  if (cleaned.includes("coupe")) return "coupe"
  if (cleaned.includes("sedan") || cleaned.includes("saloon")) return "sedan"
  return null
}

export const normalizeCarSizeClass = (value: unknown): CarSizeClass | null => {
  const cleaned = normalizeLookupToken(value)
  if (!cleaned) return null
  if (cleaned === "full size") return "full_size"
  if (cleaned === "mid size") return "midsize"
  if (cleaned === "sub compact") return "subcompact"
  if (CAR_AI_SIZE_CLASS_SET.has(cleaned.replaceAll(" ", "_"))) return cleaned.replaceAll(" ", "_") as CarSizeClass
  if (cleaned.includes("subcompact") || cleaned.includes("sub compact")) return "subcompact"
  if (cleaned.includes("midsize") || cleaned.includes("mid size")) return "midsize"
  if (cleaned.includes("full size") || cleaned.includes("large")) return "full_size"
  if (cleaned.includes("compact")) return "compact"
  return null
}

export const normalizeCarPowertrain = (value: unknown): CarPowertrain | null => {
  const cleaned = normalizeLookupToken(value)
  if (!cleaned) return null
  if (CAR_AI_POWERTRAIN_SET.has(cleaned)) return cleaned as CarPowertrain
  if (cleaned.includes("plug in") || cleaned.includes("plug-in") || cleaned.includes("phev")) return "phev"
  if (cleaned.includes("hybrid")) return "hybrid"
  if (cleaned.includes("electric") || cleaned === "ev" || cleaned.includes("battery ev")) return "ev"
  if (cleaned.includes("gasoline") || cleaned.includes("petrol") || cleaned === "gas" || cleaned.includes("internal combustion") || cleaned === "ice") return "gas"
  return null
}

export const normalizeCarDrivetrain = (value: unknown): CarDrivetrain | null => {
  const cleaned = normalizeLookupToken(value)
  if (!cleaned) return null
  if (CAR_AI_DRIVETRAIN_SET.has(cleaned)) return cleaned as CarDrivetrain
  if (cleaned.includes("four wheel") || cleaned.includes("4 wheel") || cleaned.includes("4wd") || cleaned.includes("4x4")) return "4wd"
  if (cleaned.includes("all wheel") || cleaned.includes("awd")) return "awd"
  if (cleaned.includes("rear wheel") || cleaned.includes("rwd")) return "rwd"
  if (cleaned.includes("front wheel") || cleaned.includes("fwd")) return "fwd"
  return null
}

export const normalizeCarLivabilityGrade = (value: unknown): LivabilityGrade | null => {
  if (typeof value !== "string") return null
  const cleaned = value.trim().toUpperCase()
  return CAR_AI_LIVABILITY_SET.has(cleaned) ? (cleaned as LivabilityGrade) : null
}

export const normalizeCarAiFacts = (value: Record<string, unknown> | null | undefined): CarAiFactValues => ({
  generation: normalizeCarAiString(value?.generation, 48),
  modelYearStart: normalizeModelYear(value?.modelYearStart),
  modelYearEnd: normalizeModelYear(value?.modelYearEnd),
  isCurrent: normalizeBoolean(value?.isCurrent),
  refreshFlag: normalizeBoolean(value?.refreshFlag),
  bodyStyle: normalizeCarBodyStyle(value?.bodyStyle),
  sizeClass: normalizeCarSizeClass(value?.sizeClass),
  powertrain: normalizeCarPowertrain(value?.powertrain),
  drivetrain: normalizeCarDrivetrain(value?.drivetrain),
  turbocharged: normalizeBoolean(value?.turbocharged),
  supercharged: normalizeBoolean(value?.supercharged),
  engineDisplacement: normalizeNumber(value?.engineDisplacement, 1),
  engineCylinders: normalizeNumber(value?.engineCylinders),
  horsepower: normalizeNumber(value?.horsepower),
  torque: normalizeNumber(value?.torque),
  zeroToSixty: normalizeNumber(value?.zeroToSixty, 1),
  mpgCity: normalizeNumber(value?.mpgCity),
  mpgHighway: normalizeNumber(value?.mpgHighway),
  mpgCombined: normalizeNumber(value?.mpgCombined),
  livabilityGrade: normalizeCarLivabilityGrade(value?.livabilityGrade),
})

export const normalizeCarAiScores = (value: Record<string, unknown> | null | undefined): CarAiScoreValues => ({
  reliability: normalizeCarAiScore(value?.reliability),
  looksPresence: normalizeCarAiScore(value?.looksPresence),
  performance: normalizeCarAiScore(value?.performance),
  fuelEconomy: normalizeCarAiScore(value?.fuelEconomy),
  interiorTech: normalizeCarAiScore(value?.interiorTech),
  drivingDynamics: normalizeCarAiScore(value?.drivingDynamics),
  cityAdaptability: normalizeCarAiScore(value?.cityAdaptability),
  practicality: normalizeCarAiScore(value?.practicality),
})

export const normalizeCarAiFieldConfidences = (
  value: Record<string, unknown> | null | undefined
): Record<CarAiFieldKey, CarAiConfidence | null> =>
  Object.fromEntries(
    [...CAR_AI_FACT_FIELDS, ...CAR_AI_SCORE_FIELDS].map((field) => [
      field.key,
      value?.[field.outputKey] == null ? null : normalizeCarAiConfidence(value[field.outputKey]),
    ])
  ) as Record<CarAiFieldKey, CarAiConfidence | null>

export const normalizeCarAiBlurb = (value: unknown) => {
  if (typeof value !== "string") return null
  const cleaned = value.trim().replace(/\s+/g, " ")
  if (!cleaned) return null
  return cleaned.slice(0, 360)
}

export const buildCarAiCurrentValues = (car: Car): CarAiCurrentValues => ({
  generation: car.generation ?? null,
  modelYearStart: car.modelYearStart ?? null,
  modelYearEnd: car.modelYearEnd ?? null,
  isCurrent: car.isCurrent,
  refreshFlag: car.refreshFlag,
  bodyStyle: car.bodyStyle ?? null,
  sizeClass: car.sizeClass ?? null,
  powertrain: car.powertrain ?? null,
  drivetrain: car.drivetrain ?? null,
  turbocharged: car.turbocharged ?? false,
  supercharged: car.supercharged ?? false,
  engineDisplacement: car.engineDisplacement ?? null,
  engineCylinders: car.engineCylinders ?? null,
  horsepower: car.horsepower ?? null,
  torque: car.torque ?? null,
  zeroToSixty: car.zeroToSixty ?? null,
  mpgCity: car.mpgCity ?? null,
  mpgHighway: car.mpgHighway ?? null,
  mpgCombined: car.mpgCombined ?? null,
  livabilityGrade: car.livabilityGrade ?? null,
  reliability: car.ratings.reliability ?? null,
  looksPresence: car.ratings.looksPresence ?? null,
  performance: car.ratings.performance ?? null,
  fuelEconomy: car.ratings.fuelEconomy ?? null,
  interiorTech: car.ratings.interiorTech ?? null,
  drivingDynamics: car.ratings.drivingDynamics ?? null,
  cityAdaptability: car.ratings.cityAdaptability ?? null,
  practicality: car.ratings.practicality ?? null,
})

export const buildCarAiDraftInput = (car: Car, brands: CarBrand[]): CarAiDraftInput => ({
  carId: car.id,
  brandName: brands.find((brand) => brand.id === car.brandId)?.name ?? "",
  model: car.model,
  trim: car.trim,
  modelYearStart: car.modelYearStart ?? null,
  notes: car.notes ?? null,
  current: buildCarAiCurrentValues(car),
})

export const mergeCarAiValuesIntoCar = (car: Car, values: Partial<CarAiCurrentValues>): Car => {
  const nextRatings: CarRatings = {
    ...car.ratings,
    reliability: values.reliability ?? car.ratings.reliability,
    looksPresence: values.looksPresence ?? car.ratings.looksPresence,
    performance: values.performance ?? car.ratings.performance,
    fuelEconomy: values.fuelEconomy ?? car.ratings.fuelEconomy,
    interiorTech: values.interiorTech ?? car.ratings.interiorTech,
    drivingDynamics: values.drivingDynamics ?? car.ratings.drivingDynamics,
    cityAdaptability: values.cityAdaptability ?? car.ratings.cityAdaptability,
    practicality: values.practicality ?? car.ratings.practicality,
  }

  return {
    ...car,
    generation: values.generation ?? car.generation,
    modelYearStart: values.modelYearStart ?? car.modelYearStart,
    modelYearEnd: values.modelYearEnd ?? car.modelYearEnd,
    isCurrent: values.isCurrent ?? car.isCurrent,
    refreshFlag: values.refreshFlag ?? car.refreshFlag,
    bodyStyle: values.bodyStyle ?? car.bodyStyle,
    sizeClass: values.sizeClass ?? car.sizeClass,
    powertrain: values.powertrain ?? car.powertrain,
    drivetrain: values.drivetrain ?? car.drivetrain,
    turbocharged: values.turbocharged ?? car.turbocharged,
    supercharged: values.supercharged ?? car.supercharged,
    engineDisplacement: values.engineDisplacement ?? car.engineDisplacement,
    engineCylinders: values.engineCylinders ?? car.engineCylinders,
    horsepower: values.horsepower ?? car.horsepower,
    torque: values.torque ?? car.torque,
    zeroToSixty: values.zeroToSixty ?? car.zeroToSixty,
    mpgCity: values.mpgCity ?? car.mpgCity,
    mpgHighway: values.mpgHighway ?? car.mpgHighway,
    mpgCombined: values.mpgCombined ?? car.mpgCombined,
    livabilityGrade: values.livabilityGrade ?? car.livabilityGrade,
    ratings: nextRatings,
  }
}
