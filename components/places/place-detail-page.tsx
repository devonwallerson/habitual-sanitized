"use client"

import Link from "next/link"
import useSWR from "swr"
import { AppShell } from "@/components/ui/app-shell"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import PlaceCityShell from "@/components/places/place-city-shell"
import PlacePersonalBreakdown from "@/components/places/place-personal-breakdown"
import PlaceFootprintSection from "@/components/places/place-footprint-section"
import PlaceGymShell from "@/components/places/place-gym-shell"
import PlaceHero from "@/components/places/place-hero"
import PlaceMetroCard from "@/components/places/place-metro-card"
import PlaceRelatedPlaces from "@/components/places/place-related-places"
import PlaceNeighborhoodContext from "@/components/places/place-neighborhood-context"
import PlacePoiLocalAnchor from "@/components/places/place-poi-local-anchor"
import PlaceRegionalShell from "@/components/places/place-regional-shell"
import { getPlaceAtlasDetail } from "@/app/actions/places"
import { useAuth } from "@/components/auth-provider"
import { ATLAS_PAGE_BACKGROUND, ATLAS_PANEL, formatPlaceTypeLabel } from "@/lib/place-atlas"

type PlaceDetailPageProps = {
  placeId: string
}

export default function PlaceDetailPage({ placeId }: PlaceDetailPageProps) {
  const { user, loading: isAuthLoading } = useAuth()
  const { data, error, isLoading } = useSWR(
    !isAuthLoading && user ? ["place-atlas-detail", placeId] : null,
    () => getPlaceAtlasDetail(placeId),
    { revalidateOnFocus: false, dedupingInterval: 60000 }
  )

  const place = data?.place ?? null
  const detail = data ?? null
  const isRegional = detail ? ["country", "state", "county"].includes(detail.place.place_type) : false
  const isCity = detail ? ["city", "borough"].includes(detail.place.place_type) : false
  const isNeighborhood = detail?.place.place_type === "neighborhood"
  const isPoi = detail?.place.place_type === "poi"
  const isGym = isPoi && detail?.place.poi_subtype === "gym"
  const principalMetroCityId = detail?.metro?.principal_city?.id ?? null
  const parentMatchesMetro = Boolean(
    isNeighborhood && detail?.parent && principalMetroCityId && detail.parent.id === principalMetroCityId
  )

  return (
    <AppShell backgroundClassName={ATLAS_PAGE_BACKGROUND} containerClassName="relative z-10 space-y-6">
      <PageHeader
        title={place?.name ?? "Place"}
        subtitle={place ? `${formatPlaceTypeLabel(place.place_type)} atlas entry` : "Atlas entry"}
        backHref="/places"
        tone="quiet"
        rightAction={
          place ? (
            <Button asChild variant="ghost" className="border border-white/10 bg-black/60 text-white hover:bg-white/10">
              <Link href={`/places/${place.id}/edit`}>Edit</Link>
            </Button>
          ) : null
        }
      />

      {isLoading ? <div className="rounded-[24px] border border-white/10 bg-black/40 p-4 text-sm text-white/48">Loading atlas entry...</div> : null}
      {error ? <div className="rounded-[24px] border border-rose-400/20 bg-rose-500/10 p-4 text-sm text-rose-100">Failed to load this place.</div> : null}
      {!isLoading && !place ? (
        <div className="rounded-[24px] border border-white/10 bg-black/40 p-4 text-sm text-white/48">This place could not be found.</div>
      ) : null}

      {place && detail ? (
        <div className={ATLAS_PANEL}>
          <PlaceHero place={place} scoreVariant={isGym ? "gym" : "default"} gymScore={detail.gym_profile?.score ?? null} />
          <div className="divide-y divide-white/6">
            {!isGym ? <PlacePersonalBreakdown place={place} /> : null}
            {isRegional ? <PlaceRegionalShell detail={detail} /> : null}
            {isCity ? <PlaceCityShell detail={detail} /> : null}
            {isNeighborhood ? <PlaceNeighborhoodContext detail={detail} /> : null}
            {isGym ? <PlaceGymShell detail={detail} /> : null}
            {isPoi && !isGym ? <PlacePoiLocalAnchor detail={detail} /> : null}
            <PlaceFootprintSection place={place} />
            <PlaceMetroCard
              metro={detail.metro ?? null}
              currentPlaceId={place.id}
              omittedPlaceIds={parentMatchesMetro && detail.parent ? [detail.parent.id] : []}
            />
            <PlaceRelatedPlaces places={detail.related_places ?? []} />
          </div>
        </div>
      ) : null}
    </AppShell>
  )
}
