import type { PlaceAtlasItem } from "@/app/actions/places"
import PlaceBadges from "@/components/places/place-badges"
import PlaceCover from "@/components/places/place-cover"
import PlaceHierarchyLadder from "@/components/places/place-hierarchy-ladder"
import PlaceScorePair from "@/components/places/place-score-pair"
import {
  ATLAS_EYEBROW,
  formatCityTypeLabel,
  formatPlaceTypeLabel,
  formatPoiSubtypeLabel,
} from "@/lib/place-atlas"
import { cn } from "@/lib/utils"

type PlaceHeroProps = {
  place: PlaceAtlasItem
  scoreVariant?: "default" | "gym"
  gymScore?: number | null
}

export default function PlaceHero({ place, scoreVariant = "default", gymScore = null }: PlaceHeroProps) {
  const isNeighborhood = place.place_type === "neighborhood"
  const isPoi = place.place_type === "poi"
  const descriptors = [formatCityTypeLabel(place.city_type), formatPoiSubtypeLabel(place.poi_subtype), place.airport_code ? `Airport ${place.airport_code}` : null].filter(
    Boolean
  )
  const summary =
    place.summary ??
    place.notes ??
    "This atlas entry centers score signal, lived footprint, and the local context that makes the place worth keeping."

  return (
    <section>
      <div className="space-y-4 p-4 sm:p-5">
        <PlaceCover
          title={place.name}
          subtitle={place.lineage_label}
          imageUrl={place.cover_image_url}
          className={isNeighborhood ? "h-32 sm:h-40" : isPoi ? "h-36 sm:h-44" : "h-48 sm:h-60"}
          placeType={place.place_type}
          cityType={place.city_type}
          poiSubtype={place.poi_subtype}
        />
        <PlaceHierarchyLadder lineage={place.lineage} />

        <div className={cn("grid gap-5", isNeighborhood ? "xl:grid-cols-[minmax(0,1fr)_300px]" : "xl:grid-cols-[minmax(0,1fr)_340px]")}>
          <div className="space-y-4">
            <div className={ATLAS_EYEBROW}>{formatPlaceTypeLabel(place.place_type)}</div>
            <div className="max-w-3xl">
              <h2 className="text-3xl font-semibold tracking-tight text-zinc-100 sm:text-4xl">{place.name}</h2>
              <div className="mt-3 text-sm leading-6 text-zinc-300/78 sm:text-base">{summary}</div>
              {descriptors.length > 0 ? (
                <div className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-[10px] uppercase tracking-[0.18em] text-zinc-500">
                  {descriptors.map((entry) => (
                    <span key={entry}>{entry}</span>
                  ))}
                </div>
              ) : null}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <PlaceBadges place={place} compact />
              </div>
            </div>
          </div>

          <div className="self-start">
            <PlaceScorePair place={place} scoreVariant={scoreVariant} gymScore={gymScore} />
          </div>
        </div>
      </div>
    </section>
  )
}
