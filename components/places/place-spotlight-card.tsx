import Link from "next/link"
import type { PlaceAtlasItem } from "@/app/actions/places"
import PlaceBadges from "@/components/places/place-badges"
import PlaceCover from "@/components/places/place-cover"
import PlaceScorePair from "@/components/places/place-score-pair"
import { Button } from "@/components/ui/button"
import { ATLAS_EYEBROW, ATLAS_PANEL, ATLAS_PANEL_MUTED, formatPlaceTypeLabel } from "@/lib/place-atlas"

type PlaceSpotlightCardProps = {
  place: PlaceAtlasItem
}

export default function PlaceSpotlightCard({ place }: PlaceSpotlightCardProps) {
  return (
    <section className={ATLAS_PANEL}>
      <div className="grid gap-5 p-4 sm:p-5 xl:grid-cols-[minmax(0,1.1fr)_320px]">
        <div className="space-y-4">
          <div className={ATLAS_EYEBROW}>General spotlight</div>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="max-w-2xl">
              <div className="text-[11px] uppercase tracking-[0.26em] text-white/42">{formatPlaceTypeLabel(place.place_type)}</div>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-white">{place.name}</h2>
              <p className="mt-3 text-sm leading-6 text-white/68 sm:text-base">
                {place.summary ?? "Open this atlas entry to view its score pair, child rankings, movement history, and metro context."}
              </p>
            </div>
            <PlaceBadges place={place} />
          </div>
          <PlaceScorePair place={place} />
          <div className="grid gap-3 sm:grid-cols-3">
            <div className={ATLAS_PANEL_MUTED + " p-3"}>
              <div className="text-[10px] uppercase tracking-[0.24em] text-white/40">Lineage</div>
              <div className="mt-2 text-sm text-white/78">{place.lineage_label || "Standalone entry"}</div>
            </div>
            <div className={ATLAS_PANEL_MUTED + " p-3"}>
              <div className="text-[10px] uppercase tracking-[0.24em] text-white/40">Tagged days</div>
              <div className="mt-2 text-2xl font-semibold text-white">{place.usage.total_tag_count}</div>
            </div>
            <div className={ATLAS_PANEL_MUTED + " p-3"}>
              <div className="text-[10px] uppercase tracking-[0.24em] text-white/40">Last seen</div>
              <div className="mt-2 text-sm text-white/78">{place.usage.last_seen ?? "Not yet logged"}</div>
            </div>
          </div>
          <Button asChild className="w-full sm:w-auto">
            <Link href={`/places/${place.id}`}>Open atlas entry</Link>
          </Button>
        </div>
        <PlaceCover
          title={place.name}
          subtitle={place.lineage_label || formatPlaceTypeLabel(place.place_type)}
          imageUrl={place.cover_image_url}
          className="h-full min-h-[240px]"
          placeType={place.place_type}
        />
      </div>
    </section>
  )
}
