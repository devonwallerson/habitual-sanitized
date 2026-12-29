import Link from "next/link"
import type { PlaceAtlasDetailData, PlaceAtlasItem } from "@/app/actions/places"
import PlaceChildRankings from "@/components/places/place-child-rankings"
import PlaceDetailSection from "@/components/places/place-detail-section"
import { formatPlaceTypeLabel, formatPoiSubtypeLabel } from "@/lib/place-atlas"

type PlacePoiLocalAnchorProps = {
  detail: PlaceAtlasDetailData
}

type Signal = {
  label: string
  value: number | null | undefined
}

function getPoiAnchorCopy(place: PlaceAtlasItem) {
  switch (place.poi_subtype) {
    case "airport":
      return "Airport entries should read as infrastructure anchors first: reliability of access, transit fit, and whether the place actually improves the surrounding travel story."
    case "hotel":
    case "airbnb":
    case "house":
      return "Stay-focused POIs should emphasize overnight usefulness, arrival ease, and whether the immediate area supports the experience beyond the room itself."
    case "restaurant":
    case "cafe":
    case "food":
      return "Food-led POIs should stay grounded in repeatability, local fit, and whether the surrounding area makes returning feel obvious."
    case "park":
    case "beach":
    case "national_park":
      return "Outdoor POIs should emphasize aesthetics, weather fit, and whether the place is worth planning around rather than just passively noting."
    case "metro_station":
      return "Transit anchors should be judged on connective power, not just vibes. A strong station changes how the surrounding district works."
    default:
      return "POI pages should stay compact and precise. The point is whether this exact place deserves to remain in the atlas and how it anchors the area around it."
  }
}

function getPoiSignals(place: PlaceAtlasItem): Signal[] {
  switch (place.poi_subtype) {
    case "airport":
      return [
        { label: "Transit", value: place.rating_transit },
        { label: "Safety", value: place.rating_safety },
        { label: "Car fit", value: place.rating_car_feasibility },
        { label: "Vibes", value: place.rating_vibes },
      ]
    case "hotel":
    case "airbnb":
    case "house":
      return [
        { label: "Safety", value: place.rating_safety },
        { label: "Walkability", value: place.rating_walkability },
        { label: "Vibes", value: place.rating_vibes },
        { label: "Likeability", value: place.rating_likeability },
      ]
    case "restaurant":
    case "cafe":
    case "food":
      return [
        { label: "Likeability", value: place.rating_likeability },
        { label: "Vibes", value: place.rating_vibes },
        { label: "Walkability", value: place.rating_walkability },
        { label: "Transit", value: place.rating_transit },
      ]
    case "park":
    case "beach":
    case "national_park":
      return [
        { label: "Aesthetics", value: place.rating_aesthetics },
        { label: "Weather", value: place.rating_weather },
        { label: "Likeability", value: place.rating_likeability },
        { label: "Car fit", value: place.rating_car_feasibility },
      ]
    case "metro_station":
      return [
        { label: "Transit", value: place.rating_transit },
        { label: "Walkability", value: place.rating_walkability },
        { label: "Safety", value: place.rating_safety },
        { label: "Vibes", value: place.rating_vibes },
      ]
    default:
      return [
        { label: "Likeability", value: place.rating_likeability },
        { label: "Walkability", value: place.rating_walkability },
        { label: "Car fit", value: place.rating_car_feasibility },
        { label: "Vibes", value: place.rating_vibes },
      ]
  }
}

export default function PlacePoiLocalAnchor({ detail }: PlacePoiLocalAnchorProps) {
  const { place, parent, siblings } = detail
  const peerPois = siblings.filter((entry) => entry.place_type === "poi").slice(0, 8)
  const signals = getPoiSignals(place)
  const facts = [
    { label: "Subtype", value: formatPoiSubtypeLabel(place.poi_subtype) ?? "General POI" },
    { label: "Parent", value: parent ? `${parent.name} · ${formatPlaceTypeLabel(parent.place_type)}` : "No parent set" },
    { label: "Airport code", value: place.airport_code ?? null },
    { label: "Residency", value: place.residency_status ?? null },
    { label: "Frequent", value: place.is_frequent ? "Yes" : null },
    { label: "Overnight", value: place.is_overnight ? "Yes" : null },
    { label: "Destination", value: place.is_destination ? "Yes" : null },
  ].filter((fact): fact is { label: string; value: string } => Boolean(fact.value))
  return (
    <>
      <PlaceDetailSection title="Why it belongs">
        <p className="max-w-3xl text-sm leading-6 text-zinc-300/78">{getPoiAnchorCopy(place)}</p>
        {parent ? (
          <Link
            href={`/places/${parent.id}`}
            className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-white/[0.02] px-3 py-3 transition hover:bg-white/[0.04]"
          >
            <div className="min-w-0">
              <div className="text-sm font-medium text-zinc-100/90">{parent.name}</div>
              <div className="mt-1 text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                Parent {formatPlaceTypeLabel(parent.place_type)}
              </div>
            </div>
            <div className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">Open</div>
          </Link>
        ) : null}
      </PlaceDetailSection>

      <PlaceDetailSection title="Signals">
        <div className="grid gap-2 sm:grid-cols-2">
          {signals.map((signal) => (
            <div key={signal.label} className="rounded-xl border border-white/8 bg-white/[0.02] px-3 py-3">
              <div className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">{signal.label}</div>
              <div className="mt-2 text-lg font-semibold text-zinc-100/90">{signal.value ?? "NA"}</div>
            </div>
          ))}
        </div>
      </PlaceDetailSection>

      {facts.length > 0 ? (
        <PlaceDetailSection title="Facts">
          <div className="divide-y divide-white/6">
            {facts.map((fact) => (
              <div key={fact.label} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">{fact.label}</div>
                <div className="text-sm text-zinc-200/90">{fact.value}</div>
              </div>
            ))}
          </div>
        </PlaceDetailSection>
      ) : null}

      <PlaceChildRankings title="Nearby peers" places={peerPois} emptyMessage="No nearby peer POIs surfaced here yet." />
    </>
  )
}
