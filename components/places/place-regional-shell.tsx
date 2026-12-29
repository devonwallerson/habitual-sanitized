import Link from "next/link"
import type { PlaceAtlasDetailData } from "@/app/actions/places"
import PlaceChildRankings from "@/components/places/place-child-rankings"
import PlaceDetailSection from "@/components/places/place-detail-section"
import { formatPlaceTypeLabel } from "@/lib/place-atlas"

type PlaceRegionalShellProps = {
  detail: PlaceAtlasDetailData
}

export default function PlaceRegionalShell({ detail }: PlaceRegionalShellProps) {
  const { place, parent, children, neighborhood_rankings, top_pois } = detail
  const stateChildren = children.filter((item) => item.place_type === "state")
  const countyChildren = children.filter((item) => item.place_type === "county")
  const cityChildren = children.filter((item) => item.place_type === "city" || item.place_type === "borough")
  const neighborhoodChildren = children.filter((item) => item.place_type === "neighborhood").slice(0, 8)

  return (
    <>
      {parent ? (
        <PlaceDetailSection title="Parent geography">
          <Link
            href={`/places/${parent.id}`}
            className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-white/[0.02] px-3 py-3 transition hover:bg-white/[0.04]"
          >
            <div className="min-w-0">
              <div className="text-sm font-medium text-zinc-100/90">{parent.name}</div>
              <div className="mt-1 text-[10px] uppercase tracking-[0.16em] text-zinc-500">{formatPlaceTypeLabel(parent.place_type)}</div>
            </div>
            <div className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">Open</div>
          </Link>
        </PlaceDetailSection>
      ) : null}

      {place.place_type === "country" && stateChildren.length > 0 ? (
        <PlaceChildRankings title="Top states" places={stateChildren.slice(0, 10)} emptyMessage="No states surfaced here yet." />
      ) : null}

      {place.place_type !== "country" && countyChildren.length > 0 ? (
        <PlaceChildRankings title="Top counties" places={countyChildren.slice(0, 10)} emptyMessage="No counties surfaced here yet." />
      ) : null}

      {cityChildren.length > 0 ? (
        <PlaceChildRankings title="Top cities" places={cityChildren.slice(0, 10)} emptyMessage="No cities surfaced here yet." />
      ) : null}

      {neighborhoodChildren.length > 0 ? (
        <PlaceChildRankings title="Direct neighborhoods" places={neighborhoodChildren} emptyMessage="No direct neighborhoods surfaced here yet." />
      ) : null}

      <PlaceChildRankings title="Standout districts" places={neighborhood_rankings} emptyMessage="No districts ranked here yet." />
      <PlaceChildRankings title="Top places" places={top_pois} emptyMessage="No places surfaced here yet." />
    </>
  )
}
