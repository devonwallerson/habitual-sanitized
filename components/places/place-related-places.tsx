import Link from "next/link"
import type { PlaceAtlasItem } from "@/app/actions/places"
import PlaceDetailSection from "@/components/places/place-detail-section"
import { formatCityTypeLabel, formatPlaceTypeLabel, formatPoiSubtypeLabel, getPersonalTone } from "@/lib/place-atlas"
import { cn } from "@/lib/utils"

type PlaceRelatedPlacesProps = {
  places: PlaceAtlasItem[]
}

export default function PlaceRelatedPlaces({ places }: PlaceRelatedPlacesProps) {
  if (places.length === 0) return null

  return (
    <PlaceDetailSection title="Related places">
      <div className="divide-y divide-white/6">
        {places.map((place) => (
          <Link key={place.id} href={`/places/${place.id}`} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0">
              <div className="font-medium text-zinc-100/90">{place.name}</div>
              <div className="mt-1 text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                {formatPoiSubtypeLabel(place.poi_subtype) ??
                  formatCityTypeLabel(place.city_type) ??
                  formatPlaceTypeLabel(place.place_type)}
              </div>
            </div>
            <div className="text-right">
              <div className={cn("font-semibold", getPersonalTone(place.personal_score))}>{place.personal_score ?? "NA"}</div>
              <div className="mt-1 text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                {place.usage.total_day_count} <span aria-hidden="true">📍</span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </PlaceDetailSection>
  )
}
