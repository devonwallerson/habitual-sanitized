import Link from "next/link"
import type { PlaceAtlasDetailData } from "@/app/actions/places"
import PlaceChildRankings from "@/components/places/place-child-rankings"
import PlaceDetailSection from "@/components/places/place-detail-section"
import { formatPlaceTypeLabel } from "@/lib/place-atlas"

type PlaceNeighborhoodContextProps = {
  detail: PlaceAtlasDetailData
}

export default function PlaceNeighborhoodContext({ detail }: PlaceNeighborhoodContextProps) {
  const { parent, siblings, metro } = detail
  const siblingNeighborhoods = siblings
    .filter((entry) => entry.place_type === "neighborhood" || entry.place_type === "borough")
    .slice(0, 8)
  const metroCity = metro?.principal_city ?? null
  const parentMatchesMetro = Boolean(parent && metroCity && parent.id === metroCity.id)

  return (
    <>
      {parent ? (
        <PlaceDetailSection title="Parent city" subtitle={parentMatchesMetro ? "Also the principal metro city." : undefined}>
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

      {metroCity && !parentMatchesMetro ? (
        <PlaceDetailSection title="Metro">
          <Link
            href={`/places/${metroCity.id}`}
            className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-white/[0.02] px-3 py-3 transition hover:bg-white/[0.04]"
          >
            <div className="min-w-0">
              <div className="text-sm font-medium text-zinc-100/90">{metroCity.name}</div>
              <div className="mt-1 text-[10px] uppercase tracking-[0.16em] text-zinc-500">Principal city</div>
            </div>
            <div className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">Open</div>
          </Link>
        </PlaceDetailSection>
      ) : null}

      <PlaceChildRankings title="Sibling districts" places={siblingNeighborhoods} emptyMessage="No sibling districts surfaced here yet." />
      <PlaceChildRankings title="Top places in this neighborhood" places={detail.top_pois} emptyMessage="No places surfaced here yet." />
    </>
  )
}
