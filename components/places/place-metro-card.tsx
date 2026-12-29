import Link from "next/link"
import type { PlaceAtlasMetroSummary } from "@/app/actions/places"
import PlaceDetailSection from "@/components/places/place-detail-section"
import { formatPlaceTypeLabel } from "@/lib/place-atlas"

type PlaceMetroCardProps = {
  metro: PlaceAtlasMetroSummary | null
  currentPlaceId?: string | null
  omittedPlaceIds?: string[]
}

export default function PlaceMetroCard({ metro, currentPlaceId = null, omittedPlaceIds = [] }: PlaceMetroCardProps) {
  if (!metro) return null
  const omittedIds = new Set<string>([currentPlaceId, ...omittedPlaceIds].filter((value): value is string => Boolean(value)))
  const principalCity = metro.principal_city && !omittedIds.has(metro.principal_city.id) ? metro.principal_city : null
  const linkedPlaces = metro.linked_places.filter((entry) => !omittedIds.has(entry.place.id))

  if (!principalCity && linkedPlaces.length === 0) return null

  return (
    <PlaceDetailSection
      title="Metro network"
      subtitle={!principalCity && metro.principal_city ? `Principal city: ${metro.principal_city.name}` : undefined}
    >
      {principalCity ? (
        <Link
          href={`/places/${principalCity.id}`}
          className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-white/[0.02] px-3 py-3 transition hover:bg-white/[0.04]"
        >
          <div className="min-w-0">
            <div className="text-sm font-medium text-zinc-100/90">{principalCity.name}</div>
            <div className="mt-1 text-[10px] uppercase tracking-[0.16em] text-zinc-500">
              {formatPlaceTypeLabel(principalCity.place_type)}
            </div>
          </div>
          <div className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">Principal city</div>
        </Link>
      ) : null}

      {linkedPlaces.length > 0 ? (
        <div className={principalCity ? "mt-3 divide-y divide-white/6" : "divide-y divide-white/6"}>
          {linkedPlaces.map((entry) => (
            <Link
              key={`${entry.place.id}-${entry.relation_type}`}
              href={`/places/${entry.place.id}`}
              className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-zinc-100/90">{entry.place.name}</div>
                <div className="mt-1 text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                  {formatPlaceTypeLabel(entry.place.place_type)}
                </div>
              </div>
              <span className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">{entry.relation_type}</span>
            </Link>
          ))}
        </div>
      ) : null}
    </PlaceDetailSection>
  )
}
