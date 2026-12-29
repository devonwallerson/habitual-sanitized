import Link from "next/link"
import type { PlaceAtlasItem } from "@/app/actions/places"
import PlaceBadges from "@/components/places/place-badges"
import PlaceCover from "@/components/places/place-cover"
import PlaceScorePair from "@/components/places/place-score-pair"
import { ATLAS_PANEL_SOFT, formatPlaceTypeLabel } from "@/lib/place-atlas"

type PlaceSearchResultCardProps = {
  place: PlaceAtlasItem
}

export default function PlaceSearchResultCard({ place }: PlaceSearchResultCardProps) {
  return (
    <Link href={`/places/${place.id}`} className={ATLAS_PANEL_SOFT + " group block p-3 transition hover:bg-white/[0.05]"}>
      <div className="flex gap-3">
        <PlaceCover
          title={place.name}
          subtitle={place.lineage_label || formatPlaceTypeLabel(place.place_type)}
          imageUrl={place.cover_image_url}
          compact
          className="w-28 shrink-0 sm:w-32"
          placeType={place.place_type}
        />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-[0.24em] text-white/40">{formatPlaceTypeLabel(place.place_type)}</div>
              <div className="mt-1 truncate text-lg font-semibold leading-tight text-white group-hover:text-sky-100">{place.name}</div>
              <div className="mt-1 truncate text-xs text-white/48">{place.lineage_label || "Standalone atlas entry"}</div>
            </div>
            <div className="text-right text-xs text-white/48">
              <div>{place.usage.total_tag_count} tagged</div>
              {place.usage.last_seen ? <div>Last {place.usage.last_seen}</div> : null}
            </div>
          </div>
          {place.summary ? <p className="line-clamp-2 text-sm leading-5 text-white/64">{place.summary}</p> : null}
          <PlaceBadges place={place} />
          <PlaceScorePair place={place} compact />
        </div>
      </div>
    </Link>
  )
}
