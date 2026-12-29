import { redirect } from "next/navigation"
import PlaceAtlasHome from "@/components/places/place-atlas-home"

type SearchParams = Record<string, string | string[] | undefined>

const getSearchParam = (searchParams: SearchParams | undefined, key: string) => {
  const value = searchParams?.[key]
  return Array.isArray(value) ? value[0] : value
}

type PlacesPageProps = {
  searchParams?: SearchParams
}

export default function PlacesPage({ searchParams }: PlacesPageProps) {
  const tab = getSearchParam(searchParams, "tab")?.toLowerCase()

  if (tab === "labs") {
    redirect("/places/labs")
  }

  if (tab === "locations") {
    redirect("/places/labs?view=locations")
  }

  return <PlaceAtlasHome />
}
