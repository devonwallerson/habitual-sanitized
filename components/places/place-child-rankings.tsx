import Link from "next/link"
import type { PlaceAtlasItem } from "@/app/actions/places"
import PlaceDetailSection from "@/components/places/place-detail-section"
import { cn } from "@/lib/utils"
import {
  formatCityTypeLabel,
  formatPlaceTypeLabel,
  formatPoiSubtypeLabel,
  getPersonalTone,
  getLivabilityTone,
} from "@/lib/place-atlas"

type PlaceChildRankingsProps = {
  title: string
  description?: string
  places: PlaceAtlasItem[]
  emptyMessage: string
}

function getContextLabel(place: PlaceAtlasItem) {
  if (place.place_type === "poi") return formatPoiSubtypeLabel(place.poi_subtype) ?? formatPlaceTypeLabel(place.place_type)
  return formatCityTypeLabel(place.city_type) ?? formatPlaceTypeLabel(place.place_type)
}

export default function PlaceChildRankings({ title, description, places, emptyMessage }: PlaceChildRankingsProps) {
  return (
    <PlaceDetailSection title={title} subtitle={description}>
      {places.length === 0 ? (
        <p className="text-sm text-zinc-500">{emptyMessage}</p>
      ) : (
        <div className="divide-y divide-white/6">
          {places.map((place, index) => (
            <Link key={place.id} href={`/places/${place.id}`} className="block py-3 first:pt-0 last:pb-0">
              <div className="hidden items-center gap-3 sm:grid sm:grid-cols-[30px_minmax(0,1fr)_52px_44px_56px]">
                <div className="text-sm font-semibold text-zinc-500">{index + 1}</div>
                <div className="min-w-0">
                  <div className="truncate font-medium text-zinc-100/90">{place.name}</div>
                  <div className="mt-1 text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                    {getContextLabel(place)} · {place.usage.total_day_count} day{place.usage.total_day_count === 1 ? "" : "s"}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[9px] uppercase tracking-[0.16em] text-zinc-600">Personal</div>
                  <div className={cn("mt-1 font-semibold", getPersonalTone(place.personal_score))}>{place.personal_score ?? "NA"}</div>
                </div>
                <div className="text-right">
                  <div className="text-[9px] uppercase tracking-[0.16em] text-zinc-600">Liv</div>
                  <div className={cn("mt-1 font-semibold", getLivabilityTone(place.livability_grade))}>{place.livability_grade ?? "NA"}</div>
                </div>
                <div className="text-right">
                  <div className="text-[9px] uppercase tracking-[0.16em] text-zinc-600">Pins</div>
                  <div className="mt-1 font-semibold text-zinc-300/70">
                    {place.usage.total_day_count} <span aria-hidden="true">📍</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2 sm:hidden">
                <div className="flex items-start gap-3">
                  <div className="text-sm font-semibold text-zinc-500">{index + 1}</div>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-zinc-100/90">{place.name}</div>
                    <div className="mt-1 text-[11px] text-zinc-500">{getContextLabel(place)}</div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/6 bg-white/[0.02] px-3 py-2">
                  <div>
                    <div className="text-[9px] uppercase tracking-[0.14em] text-zinc-600">Personal</div>
                    <div className={cn("mt-1 font-semibold", getPersonalTone(place.personal_score))}>{place.personal_score ?? "NA"}</div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase tracking-[0.14em] text-zinc-600">Liv</div>
                    <div className={cn("mt-1 font-semibold", getLivabilityTone(place.livability_grade))}>{place.livability_grade ?? "NA"}</div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase tracking-[0.14em] text-zinc-600">Pins</div>
                    <div className="mt-1 font-semibold text-zinc-300/70">
                      {place.usage.total_day_count} <span aria-hidden="true">📍</span>
                    </div>
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </PlaceDetailSection>
  )
}
