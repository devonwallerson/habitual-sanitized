export type WeedStrainType = "indica" | "sativa" | "hybrid_indica" | "hybrid_sativa" | "hybrid"
export type WeedProductType = "flower" | "cartridge" | "disposable" | "preroll" | "edible" | "concentrate"
export type WeedExtractionType = "live_rosin" | "live_resin" | "distillate"
export type WeedUsageMethod =
  | "dry_herb_vape"
  | "avb"
  | "joint"
  | "bong"
  | "pipe"
  | "blunt"
  | "vape_cart"
  | "dab"
  | "edible"
  | "other"
export type WeedMethodGroup = "flower" | "cartridge" | "edible" | "concentrate"
export type WeedUsageEntry = {
  strainId: string | null
  methods: WeedUsageMethod[]
}
export type WeedUsageValue = {
  usageLevel?: "low" | "medium" | "high" | "wake_and_bake" | null
  entries?: WeedUsageEntry[]
}
export const WEED_ENJOYMENT_GRADES = ["A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "F"] as const
export type WeedEnjoymentGrade = (typeof WEED_ENJOYMENT_GRADES)[number]

export type WeedRatings = {
  effects?: number | null
  flavor?: number | null
  comfortSideEffects?: number | null
  potencyControl?: number | null
  value?: number | null
}
export type WeedMethodRatings = Partial<Record<WeedUsageMethod, WeedRatings>>
export type WeedPersonalMethod = WeedUsageMethod | "computed"

export type WeedBrand = {
  id: string
  name: string
  notes?: string
  photoUrl?: string
}

export type WeedStrain = {
  id: string
  brandId?: string | null
  name: string
  strainType: WeedStrainType
  notes?: string
}

export type WeedItem = {
  id: string
  strainId: string
  brandId?: string | null
  productName: string
  productType: WeedProductType
  extractionType?: WeedExtractionType | null
  dispensaryPlaceId?: string | null
  amountGrams?: number | null
  edibleMgEach?: number | null
  edibleCount?: number | null
  thcPercent?: number | null
  hardwareQuality?: number | null
  cloggingRate?: number | null
  burnQuality?: number | null
  edibleDuration?: number | null
  enjoymentGrade?: WeedEnjoymentGrade | null
  trackStash?: boolean | null
  price?: number | null
  purchaseDate?: string | null
  endDate?: string | null
  notes?: string | null
  photoUrl?: string | null
  ratings: WeedRatings
  methodRatings?: WeedMethodRatings | null
}

export type WeedTerpene = {
  id: string
  name: string
}

export type WeedContextTag = {
  id: string
  name: string
}

export type WeedItemTerpene = {
  itemId: string
  terpeneId: string
}

export type WeedItemContextTag = {
  itemId: string
  tagId: string
}

export type WeedStrainTerpene = {
  strainId: string
  terpeneId: string
}

export const WEED_PRODUCT_TYPES: { value: WeedProductType; label: string }[] = [
  { value: "flower", label: "Flower" },
  { value: "cartridge", label: "Cartridge" },
  { value: "disposable", label: "Disposable" },
  { value: "preroll", label: "Pre-roll" },
  { value: "edible", label: "Edible" },
  { value: "concentrate", label: "Concentrate" },
]

export const WEED_STRAIN_TYPES: { value: WeedStrainType; label: string }[] = [
  { value: "indica", label: "Indica" },
  { value: "sativa", label: "Sativa" },
  { value: "hybrid_indica", label: "Indica-leaning hybrid" },
  { value: "hybrid_sativa", label: "Sativa-leaning hybrid" },
  { value: "hybrid", label: "Hybrid" },
]

export const WEED_EXTRACTION_TYPES: { value: WeedExtractionType; label: string }[] = [
  { value: "live_rosin", label: "Live rosin" },
  { value: "live_resin", label: "Live resin" },
  { value: "distillate", label: "Distillate" },
]
export const WEED_USAGE_METHODS: { value: WeedUsageMethod; label: string }[] = [
  { value: "dry_herb_vape", label: "Dry herb vape" },
  { value: "avb", label: "AVB" },
  { value: "joint", label: "Joint" },
  { value: "bong", label: "Bong" },
  { value: "other", label: "Other" },
  { value: "vape_cart", label: "Cartridge" },
  { value: "dab", label: "Concentrate" },
  { value: "edible", label: "Edible" },
]
export const DEFAULT_WEED_METHOD: WeedUsageMethod = "dry_herb_vape"

export const WEED_METHOD_LABELS = new Map<WeedUsageMethod, string>(
  WEED_USAGE_METHODS.map((method) => [method.value, method.label])
)

export const normalizeWeedMethod = (method: WeedUsageMethod) => {
  if (method === "pipe" || method === "blunt") return "other"
  return method
}

export const getWeedMethodLabel = (method: WeedUsageMethod) => {
  const normalized = normalizeWeedMethod(method)
  return WEED_METHOD_LABELS.get(normalized) ?? normalized.replace(/_/g, " ")
}

export const WEED_METHOD_STYLES: Record<WeedUsageMethod, string> = {
  dry_herb_vape: "border-fuchsia-400/60 bg-fuchsia-500/15 text-fuchsia-200",
  avb: "border-stone-400/60 bg-stone-500/15 text-stone-200",
  joint: "border-amber-400/60 bg-amber-500/15 text-amber-200",
  bong: "border-cyan-400/60 bg-cyan-500/15 text-cyan-200",
  pipe: "border-white/15 bg-white/5 text-muted-foreground",
  blunt: "border-white/15 bg-white/5 text-muted-foreground",
  vape_cart: "border-sky-400/60 bg-sky-500/15 text-sky-200",
  dab: "border-violet-400/60 bg-violet-500/15 text-violet-200",
  edible: "border-pink-400/60 bg-pink-500/15 text-pink-200",
  other: "border-white/15 bg-white/5 text-muted-foreground",
}

export const getWeedMethodStyle = (method: WeedUsageMethod) => {
  const normalized = normalizeWeedMethod(method)
  return WEED_METHOD_STYLES[normalized] ?? WEED_METHOD_STYLES.other
}

export const WEED_FLOWER_METHODS: WeedUsageMethod[] = [
  "dry_herb_vape",
  "avb",
  "joint",
  "bong",
  "other",
]
const WEED_FLOWER_LEGACY_METHODS: WeedUsageMethod[] = ["pipe", "blunt"]

export const WEED_METHOD_GROUPS: Record<
  WeedMethodGroup,
  { label: string; methods: WeedUsageMethod[]; computedLabel?: string }
> = {
  flower: { label: "Flower", methods: WEED_FLOWER_METHODS, computedLabel: "All flower" },
  cartridge: { label: "Cartridge", methods: ["vape_cart"] },
  edible: { label: "Edible", methods: ["edible"] },
  concentrate: { label: "Concentrate", methods: ["dab"] },
}

export const WEED_METHOD_GROUP_BY_PRODUCT_TYPE: Record<WeedProductType, WeedMethodGroup> = {
  flower: "flower",
  preroll: "flower",
  cartridge: "cartridge",
  disposable: "cartridge",
  edible: "edible",
  concentrate: "concentrate",
}

export const WEED_METHOD_GROUP_BY_METHOD: Record<WeedUsageMethod, WeedMethodGroup> = {
  dry_herb_vape: "flower",
  avb: "flower",
  joint: "flower",
  bong: "flower",
  pipe: "flower",
  blunt: "flower",
  other: "flower",
  vape_cart: "cartridge",
  dab: "concentrate",
  edible: "edible",
}

export const getWeedMethodGroupForProductType = (type: WeedProductType) => {
  return WEED_METHOD_GROUP_BY_PRODUCT_TYPE[type]
}

export const getWeedMethodGroup = (method: WeedUsageMethod) => {
  return WEED_METHOD_GROUP_BY_METHOD[normalizeWeedMethod(method)]
}

export const getWeedMethodGroupsForProductTypes = (types: WeedProductType[]) => {
  const unique = new Set<WeedMethodGroup>()
  types.forEach((type) => unique.add(getWeedMethodGroupForProductType(type)))
  return Array.from(unique)
}

export const expandWeedMethodsForScoring = (method: WeedUsageMethod) => {
  if (normalizeWeedMethod(method) === "other") {
    return ["other", ...WEED_FLOWER_LEGACY_METHODS]
  }
  return [method]
}

export const getWeedMethodsForProductTypes = (types: WeedProductType[]) => {
  const unique = new Set<WeedUsageMethod>()
  getWeedMethodGroupsForProductTypes(types).forEach((group) => {
    WEED_METHOD_GROUPS[group].methods.forEach((method) => unique.add(method))
  })
  return Array.from(unique)
}

export const DEFAULT_WEED_CONTEXT_TAGS = [
  "Daytime Social",
  "Sleep",
  "Creative",
  "Anxiety",
  "Body High",
  "Head High",
  "Solo Relaxation",
  "Solo Focus",
]

const PRODUCT_TYPE_STYLES: Record<WeedProductType, string> = {
  flower: "text-emerald-50 border-emerald-300/85 bg-emerald-600/60",
  cartridge: "text-cyan-50 border-cyan-300/85 bg-cyan-600/60",
  disposable: "text-sky-50 border-sky-300/85 bg-sky-600/60",
  preroll: "text-green-100 border-green-700/85 bg-green-950/80",
  edible: "text-pink-50 border-pink-300/85 bg-pink-600/60",
  concentrate: "text-violet-50 border-violet-300/85 bg-violet-600/60",
}

const STRAIN_TYPE_STYLES: Record<WeedStrainType, string> = {
  indica: "text-purple-50 border-purple-300/85 bg-purple-800/70",
  sativa: "text-pink-50 border-pink-300/85 bg-pink-600/70",
  hybrid_indica:
    "text-fuchsia-50 border-fuchsia-300/85 bg-gradient-to-r from-purple-800/75 via-fuchsia-600/70 to-fuchsia-500/65",
  hybrid_sativa:
    "text-fuchsia-50 border-fuchsia-300/85 bg-gradient-to-r from-fuchsia-600/70 via-pink-600/70 to-pink-600/75",
  hybrid: "text-fuchsia-50 border-fuchsia-300/85 bg-gradient-to-r from-purple-800/70 via-fuchsia-600/70 to-pink-600/70",
}

const STRAIN_NAME_STYLES: Record<WeedStrainType, string> = {
  indica: "text-purple-200 drop-shadow-[0_0_10px_rgba(168,85,247,0.25)]",
  sativa: "text-pink-200 drop-shadow-[0_0_12px_rgba(236,72,153,0.3)]",
  hybrid_indica: "bg-gradient-to-r from-purple-200 via-fuchsia-200 to-fuchsia-100 bg-clip-text text-transparent",
  hybrid_sativa: "bg-gradient-to-r from-fuchsia-200 via-pink-200 to-pink-100 bg-clip-text text-transparent",
  hybrid: "bg-gradient-to-r from-purple-200 via-fuchsia-200 to-pink-200 bg-clip-text text-transparent",
}

const AMOUNT_LABELS: Record<string, string> = {
  "0.5": "0.5g",
  "1": "1g",
  "2": "2g",
  "3.5": "3.5g",
  "7": "7g",
  "14": "14g",
  "28": "1oz",
}

export const getProductTypeStyle = (type: WeedProductType) => PRODUCT_TYPE_STYLES[type] ?? ""
export const getStrainTypeStyle = (type: WeedStrainType) => STRAIN_TYPE_STYLES[type] ?? ""
export const getStrainNameStyle = (type: WeedStrainType) => STRAIN_NAME_STYLES[type] ?? ""

export const getWeedPersonalAverage = (ratings: WeedRatings) => {
  const values = [
    ratings.effects,
    ratings.flavor,
    ratings.comfortSideEffects,
    ratings.potencyControl,
    ratings.value,
  ].filter((value): value is number => typeof value === "number")
  if (values.length === 0) return null
  const avg = values.reduce((sum, value) => sum + value, 0) / values.length
  return Number(avg.toFixed(2))
}

export const hasWeedRatings = (ratings: WeedRatings | null | undefined): ratings is WeedRatings => {
  return Object.values(ratings ?? {}).some((value) => typeof value === "number")
}

export const getWeedMethodRatingEntries = (
  methodRatings: WeedMethodRatings | null | undefined,
  method: WeedUsageMethod
) => {
  if (!methodRatings) return []
  const normalized = normalizeWeedMethod(method)
  const keys = normalized === "other" ? ["other", "pipe", "blunt"] : [method]
  const ratings: WeedRatings[] = []
  keys.forEach((key) => {
    const entry = methodRatings[key as WeedUsageMethod] ?? null
    if (hasWeedRatings(entry)) ratings.push(entry)
  })
  return ratings
}

export const hasWeedMethodRatings = (
  methodRatings: WeedMethodRatings | null | undefined,
  method: WeedUsageMethod
) => {
  return getWeedMethodRatingEntries(methodRatings, method).length > 0
}

export const getWeedPrimaryMethodRatings = (
  methodRatings: WeedMethodRatings | null | undefined,
  method: WeedUsageMethod
) => {
  return getWeedMethodRatingEntries(methodRatings, method)[0] ?? null
}

export const getWeedPersonalScore = (ratings: WeedRatings) => {
  const avg = getWeedPersonalAverage(ratings)
  if (avg === null) return null
  return Number(((avg / 5) * 10).toFixed(1))
}

export const getWeedPersonalTone = (avg: number | null) => {
  if (avg === null) return "text-muted-foreground"
  if (avg >= 4.0) return "text-emerald-400"
  if (avg >= 3.75) return "text-emerald-200"
  if (avg >= 3.4) return "text-lime-200"
  if (avg >= 2.8) return "text-amber-300"
  if (avg >= 2.4) return "text-orange-400"
  return "text-red-500"
}

const WEED_ENJOYMENT_GRADE_ORDER: WeedEnjoymentGrade[] = ["F", "D", "D+", "C-", "C", "C+", "B-", "B", "B+", "A-", "A", "A+"]
const ENJOYMENT_GRADE_VALUES = new Map(WEED_ENJOYMENT_GRADE_ORDER.map((grade, index) => [grade, index + 1]))
const ENJOYMENT_GRADE_BY_VALUE = new Map(WEED_ENJOYMENT_GRADE_ORDER.map((grade, index) => [index + 1, grade]))

const getLivabilityToneFromGrade = (grade: string) => {
  if (grade.startsWith("A")) return "text-emerald-300"
  if (grade.startsWith("B")) return "text-lime-300"
  if (grade.startsWith("C")) return "text-amber-300"
  if (grade.startsWith("D")) return "text-orange-400"
  return "text-red-400"
}

export const getWeedEnjoymentTone = (grade: WeedEnjoymentGrade | null | undefined) => {
  if (!grade) return "text-muted-foreground"
  return getLivabilityToneFromGrade(grade)
}

export const getWeedEnjoymentValue = (grade: WeedEnjoymentGrade | null | undefined) => {
  if (!grade) return null
  return ENJOYMENT_GRADE_VALUES.get(grade) ?? null
}

export const getWeedEnjoymentGrade = (value: number | null | undefined) => {
  if (!value) return null
  return ENJOYMENT_GRADE_BY_VALUE.get(Math.round(value)) ?? null
}

export const formatWeedAmount = (item: Pick<WeedItem, "productType" | "amountGrams" | "edibleMgEach" | "edibleCount">) => {
  if (item.productType === "edible") {
    if (typeof item.edibleMgEach === "number" && typeof item.edibleCount === "number") {
      return `${item.edibleMgEach}mg x ${item.edibleCount}`
    }
    return "—"
  }
  if (typeof item.amountGrams === "number") {
    const key = String(Number(item.amountGrams))
    return AMOUNT_LABELS[key] ?? `${item.amountGrams}g`
  }
  return "—"
}

export const buildWeedProductLabel = (input: {
  brandName?: string | null
  strainName?: string | null
  productType: WeedProductType
  amountGrams?: number | null
  edibleMgEach?: number | null
  edibleCount?: number | null
  extractionType?: WeedExtractionType | null
  thcPercent?: number | null
}) => {
  const baseParts = [input.brandName?.trim(), input.strainName?.trim()].filter(Boolean)
  const base = baseParts.join(" ")
  const typeLabel = WEED_PRODUCT_TYPES.find((option) => option.value === input.productType)?.label ?? input.productType
  const amountLabel = formatWeedAmount({
    productType: input.productType,
    amountGrams: input.amountGrams,
    edibleMgEach: input.edibleMgEach,
    edibleCount: input.edibleCount,
  })
  const extractionLabel = input.extractionType
    ? WEED_EXTRACTION_TYPES.find((option) => option.value === input.extractionType)?.label ?? input.extractionType
    : null
  const thcLabel = typeof input.thcPercent === "number" ? `${input.thcPercent}% THC` : null
  const detailParts = [typeLabel, amountLabel !== "—" ? amountLabel : null, extractionLabel, thcLabel].filter(Boolean)
  if (base && detailParts.length > 0) return `${base} - ${detailParts.join(" | ")}`
  if (base) return base
  if (detailParts.length > 0) return detailParts.join(" | ")
  return "Weed entry"
}

export const getStashDurationDays = (
  item: Pick<WeedItem, "purchaseDate" | "endDate" | "trackStash">,
  now = new Date()
) => {
  if (item.trackStash === false) return null
  if (!item.purchaseDate) return null
  const start = new Date(item.purchaseDate)
  const end = item.endDate ? new Date(item.endDate) : now
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null
  const diff = Math.max(0, end.getTime() - start.getTime())
  return Math.ceil(diff / (1000 * 60 * 60 * 24))
}
