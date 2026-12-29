import PlaceEditPage from "@/components/places/place-edit-page"

type PlaceEditRouteProps = {
  params: {
    placeId: string
  }
}

export default function PlaceEditRoute({ params }: PlaceEditRouteProps) {
  return <PlaceEditPage placeId={params.placeId} />
}
