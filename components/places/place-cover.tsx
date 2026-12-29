import { cn } from "@/lib/utils"
import { ATLAS_PANEL_MUTED, formatCityTypeLabel, formatPlaceTypeLabel, formatPoiSubtypeLabel, getPlaceTypeCoverGradient } from "@/lib/place-atlas"
import type { CityType, PlaceType, PoiSubtype } from "@/lib/places"

type PlaceCoverProps = {
  title: string
  subtitle?: string | null
  imageUrl?: string | null
  className?: string
  compact?: boolean
  placeType?: PlaceType | null
  cityType?: CityType | null
  poiSubtype?: PoiSubtype | null
}

const CITY_SKYLINE_MAP: Partial<Record<CityType, number[]>> = {
  rural: [18, 24, 16],
  suburban_sparse: [20, 26, 18, 24],
  suburban_dense: [22, 30, 24, 28, 20],
  xs_city: [24, 34, 22, 30],
  s_city: [26, 40, 28, 34, 24],
  medium_city: [28, 46, 32, 54, 38, 28],
  large_city: [32, 56, 40, 68, 48, 60, 34],
  xl_city: [34, 64, 44, 78, 56, 70, 42],
  megacity: [38, 74, 52, 92, 64, 84, 58, 70],
}

const PLACE_SKYLINE_MAP: Partial<Record<PlaceType, number[]>> = {
  country: [22, 30, 18, 26],
  state: [24, 34, 26, 30, 20],
  county: [22, 28, 32, 24],
  borough: [28, 48, 36, 54, 40],
  city: [28, 46, 32, 54, 38],
  neighborhood: [18, 28, 22, 26, 20],
  poi: [22, 34, 26],
}

const POI_MARK_MAP: Partial<Record<PoiSubtype, string>> = {
  airport: "AIR",
  gym: "GYM",
  hotel: "STAY",
  airbnb: "STAY",
  house: "HOME",
  restaurant: "FOOD",
  cafe: "CAFE",
  beach: "SEA",
  park: "PARK",
  national_park: "PARK",
  metro_station: "RAIL",
}

function CoverMark({
  placeType,
  cityType,
  poiSubtype,
}: {
  placeType?: PlaceType | null
  cityType?: CityType | null
  poiSubtype?: PoiSubtype | null
}) {
  const label =
    (placeType === "city" || placeType === "borough") && cityType
      ? formatCityTypeLabel(cityType)
      : placeType === "poi" && poiSubtype
        ? formatPoiSubtypeLabel(poiSubtype)
        : placeType
          ? formatPlaceTypeLabel(placeType)
          : "Atlas"

  const skyline =
    ((placeType === "city" || placeType === "borough") && cityType ? CITY_SKYLINE_MAP[cityType] : undefined) ??
    (placeType ? PLACE_SKYLINE_MAP[placeType] : undefined) ??
    [22, 34, 28, 30]

  const poiMark = placeType === "poi" ? POI_MARK_MAP[poiSubtype ?? "poi"] ?? "POI" : null

  return (
    <>
      <div className="flex items-center justify-between">
        <div className="flex h-11 min-w-11 items-center justify-center rounded-full border border-white/10 bg-black/25 px-2 text-[10px] uppercase tracking-[0.22em] text-white/55 shadow-[0_0_30px_rgba(125,211,252,0.14)]">
          {poiMark ?? (placeType ? formatPlaceTypeLabel(placeType).slice(0, 3) : "ATL")}
        </div>
        <div className="h-px w-20 bg-gradient-to-r from-white/30 to-transparent" />
      </div>

      <div className="flex h-full items-end justify-between gap-6">
        <div className="max-w-[58%]">
          <div className="text-[10px] uppercase tracking-[0.22em] text-white/45">{label ?? "Atlas"}</div>
        </div>
        <div className="flex h-24 items-end gap-1.5 self-end">
          {skyline.map((height, index) => (
            <div
              key={`${height}-${index}`}
              className="w-4 rounded-t-[6px] border border-white/8 bg-[linear-gradient(180deg,rgba(255,255,255,0.14),rgba(255,255,255,0.04)_24%,rgba(0,0,0,0.38)_100%)] shadow-[0_18px_30px_rgba(0,0,0,0.24)]"
              style={{ height }}
            />
          ))}
        </div>
      </div>
    </>
  )
}

export default function PlaceCover({
  imageUrl,
  className,
  compact = false,
  placeType,
  cityType,
  poiSubtype,
}: PlaceCoverProps) {
  if (imageUrl) {
    return (
      <div
        className={cn(
          ATLAS_PANEL_MUTED,
          "overflow-hidden",
          compact ? "h-28" : "h-48 sm:h-56",
          className
        )}
      >
        <div className="relative h-full w-full bg-cover bg-center" style={{ backgroundImage: `url(${imageUrl})` }}>
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.02),rgba(0,0,0,0.2)_36%,rgba(0,0,0,0.76)_100%)]" />
          <div className="absolute inset-0 p-4">
            <CoverMark placeType={placeType} cityType={cityType} poiSubtype={poiSubtype} />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className={cn(
        ATLAS_PANEL_MUTED,
        "overflow-hidden",
        getPlaceTypeCoverGradient(placeType),
        compact ? "h-28" : "h-48 sm:h-56",
        className
      )}
    >
      <div className="flex h-full flex-col justify-between bg-[linear-gradient(180deg,rgba(255,255,255,0.06),transparent_28%,rgba(0,0,0,0.65)_100%)] p-4">
        <CoverMark placeType={placeType} cityType={cityType} poiSubtype={poiSubtype} />
      </div>
    </div>
  )
}
