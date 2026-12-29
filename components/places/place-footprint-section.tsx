import type { PlaceAtlasItem } from "@/app/actions/places"
import PlaceDetailSection from "@/components/places/place-detail-section"
import { formatAtlasDate } from "@/lib/place-atlas"

type PlaceFootprintSectionProps = {
  place: PlaceAtlasItem
}

export default function PlaceFootprintSection({ place }: PlaceFootprintSectionProps) {
  return (
    <PlaceDetailSection title="Footprint">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-white/8 bg-white/[0.02] px-3 py-3">
          <div className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">Days</div>
          <div className="mt-2 text-lg font-semibold text-zinc-100/90">{place.usage.total_day_count}</div>
        </div>
        <div className="rounded-xl border border-white/8 bg-white/[0.02] px-3 py-3">
          <div className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">Direct days</div>
          <div className="mt-2 text-lg font-semibold text-zinc-100/90">{place.usage.direct_day_count}</div>
        </div>
        <div className="rounded-xl border border-white/8 bg-white/[0.02] px-3 py-3">
          <div className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">First seen</div>
          <div className="mt-2 text-sm text-zinc-300/78">{formatAtlasDate(place.usage.first_seen) ?? "Never"}</div>
        </div>
        <div className="rounded-xl border border-white/8 bg-white/[0.02] px-3 py-3">
          <div className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">Last seen</div>
          <div className="mt-2 text-sm text-zinc-300/78">{formatAtlasDate(place.usage.last_seen) ?? "Never"}</div>
        </div>
      </div>
    </PlaceDetailSection>
  )
}
