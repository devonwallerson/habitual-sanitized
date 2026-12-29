import PlaceDetailPage from "@/components/places/place-detail-page"

type PlaceDetailRouteProps = {
  params: {
    placeId: string
  }
}

export default function PlaceDetailRoute({ params }: PlaceDetailRouteProps) {
  return <PlaceDetailPage placeId={params.placeId} />
}
