import { CITY_TYPE_OPTIONS, POI_SUBTYPE_OPTIONS, type CityType, type PlaceType, type PoiSubtype } from "@/lib/places"

export const ATLAS_PAGE_BACKGROUND =
  "relative overflow-hidden bg-[#040506] before:pointer-events-none before:absolute before:inset-0 before:bg-[radial-gradient(circle_at_top_left,rgba(56,189,248,0.12),transparent_30%),radial-gradient(circle_at_85%_0%,rgba(245,158,11,0.1),transparent_22%),radial-gradient(circle_at_bottom_right,rgba(255,255,255,0.05),transparent_32%),linear-gradient(180deg,#040404_0%,#06090d_45%,#030303_100%)] before:content-[''] after:pointer-events-none after:absolute after:inset-0 after:bg-[linear-gradient(rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.02)_1px,transparent_1px)] after:bg-[size:72px_72px] after:opacity-[0.06] after:content-['']"

export const ATLAS_PANEL =
  "relative overflow-hidden rounded-[30px] border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.08),rgba(255,255,255,0.02)_18%,rgba(0,0,0,0.42)_100%)] shadow-[0_30px_90px_rgba(0,0,0,0.35)] backdrop-blur-sm"

export const ATLAS_PANEL_MUTED = "rounded-[24px] border border-white/10 bg-black/35 backdrop-blur-sm"
export const ATLAS_PANEL_SOFT = "rounded-[20px] border border-white/10 bg-white/[0.03] backdrop-blur-sm"
export const ATLAS_EYEBROW = "text-[10px] uppercase tracking-[0.34em] text-white/45"

const PLACE_TYPE_LABELS: Record<PlaceType, string> = {
  country: "Country",
  state: "State",
  county: "County",
  borough: "Borough",
  city: "City",
  neighborhood: "Neighborhood",
  poi: "POI",
}

const CITY_TYPE_LABELS = new Map(CITY_TYPE_OPTIONS.map((option) => [option.value, option.label]))
const POI_SUBTYPE_LABELS = new Map(POI_SUBTYPE_OPTIONS.map((option) => [option.value, option.label]))
const ATLAS_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

export const formatPlaceTypeLabel = (placeType: PlaceType) => PLACE_TYPE_LABELS[placeType]

export const formatCityTypeLabel = (cityType: CityType | null | undefined) => {
  if (!cityType) return null
  return CITY_TYPE_LABELS.get(cityType) ?? cityType
}

export const formatPoiSubtypeLabel = (poiSubtype: PoiSubtype | null | undefined) => {
  if (!poiSubtype) return null
  return POI_SUBTYPE_LABELS.get(poiSubtype) ?? poiSubtype
}

export const formatAtlasDate = (value: string | null | undefined) => {
  if (!value) return null
  const parsed = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return value
  return ATLAS_DATE_FORMATTER.format(parsed)
}

export const getPersonalTone = (score: number | null) => {
  if (score === null) return "text-muted-foreground"
  if (score >= 77) return "text-emerald-300"
  if (score >= 72) return "text-green-300"
  if (score >= 69) return "text-lime-300"
  if (score >= 65) return "text-amber-300"
  if (score >= 55) return "text-orange-300"
  return "text-rose-300"
}

export const getLivabilityTone = (grade: string | null | undefined) => {
  if (!grade) return "text-muted-foreground"
  if (grade.startsWith("A")) return "text-emerald-300"
  if (grade.startsWith("B")) return "text-lime-300"
  if (grade.startsWith("C")) return "text-amber-300"
  if (grade.startsWith("D")) return "text-orange-300"
  return "text-rose-300"
}

export const getVacationTone = (score: number | null | undefined) => {
  if (typeof score !== "number") return "text-muted-foreground"
  if (score >= 8) return "text-cyan-200"
  if (score >= 6) return "text-sky-200"
  if (score >= 4) return "text-amber-200"
  return "text-rose-200"
}

export const getPlaceTypeCoverGradient = (placeType: PlaceType | null | undefined) => {
  switch (placeType) {
    case "country":
      return "bg-[radial-gradient(circle_at_top_left,rgba(125,211,252,0.2),transparent_34%),radial-gradient(circle_at_80%_18%,rgba(255,255,255,0.12),transparent_24%),linear-gradient(135deg,#0b1720,#050505)]"
    case "state":
      return "bg-[radial-gradient(circle_at_top_left,rgba(45,212,191,0.18),transparent_34%),radial-gradient(circle_at_78%_18%,rgba(148,163,184,0.18),transparent_26%),linear-gradient(135deg,#0d1615,#050505)]"
    case "county":
      return "bg-[radial-gradient(circle_at_top_left,rgba(192,132,252,0.16),transparent_34%),radial-gradient(circle_at_82%_18%,rgba(251,191,36,0.16),transparent_26%),linear-gradient(135deg,#151018,#050505)]"
    case "city":
    case "borough":
      return "bg-[radial-gradient(circle_at_top_left,rgba(251,191,36,0.22),transparent_34%),radial-gradient(circle_at_82%_18%,rgba(56,189,248,0.18),transparent_26%),linear-gradient(135deg,#18120a,#050505)]"
    case "neighborhood":
      return "bg-[radial-gradient(circle_at_top_left,rgba(74,222,128,0.2),transparent_34%),radial-gradient(circle_at_82%_18%,rgba(56,189,248,0.16),transparent_26%),linear-gradient(135deg,#0d1611,#050505)]"
    case "poi":
      return "bg-[radial-gradient(circle_at_top_left,rgba(244,114,182,0.18),transparent_34%),radial-gradient(circle_at_82%_18%,rgba(251,191,36,0.16),transparent_26%),linear-gradient(135deg,#180c13,#050505)]"
    default:
      return "bg-[radial-gradient(circle_at_top_left,rgba(125,211,252,0.24),transparent_36%),radial-gradient(circle_at_80%_20%,rgba(245,158,11,0.18),transparent_28%),linear-gradient(135deg,#111111,#050505)]"
  }
}
