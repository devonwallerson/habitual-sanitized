import type { PlaceAtlasDetailData } from "@/app/actions/places"
import PlaceChildRankings from "@/components/places/place-child-rankings"

type PlaceCityShellProps = {
  detail: PlaceAtlasDetailData
}

export default function PlaceCityShell({ detail }: PlaceCityShellProps) {
  const peerCities = detail.siblings
    .filter((entry) => entry.place_type === "city" || entry.place_type === "borough")
    .slice(0, 8)

  return (
    <>
      <PlaceChildRankings title="Top neighborhoods" places={detail.neighborhood_rankings} emptyMessage="No neighborhoods ranked here yet." />
      <PlaceChildRankings title="Top places in the city" places={detail.top_pois} emptyMessage="No places surfaced here yet." />
      {peerCities.length > 0 ? (
        <PlaceChildRankings title="Regional peers" places={peerCities} emptyMessage="No peer cities surfaced here yet." />
      ) : null}
    </>
  )
}
