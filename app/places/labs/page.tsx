import Link from "next/link"
import PlacesLabs from "@/components/places/places-labs"
import LocationsAnalytics from "@/components/places/locations-analytics"
import { AppShell } from "@/components/ui/app-shell"
import { PageHeader } from "@/components/ui/page-header"
import { cn } from "@/lib/utils"

type SearchParams = Record<string, string | string[] | undefined>

const getSearchParam = (searchParams: SearchParams | undefined, key: string) => {
  const value = searchParams?.[key]
  return Array.isArray(value) ? value[0] : value
}

type PlacesLabsPageProps = {
  searchParams?: SearchParams
}

export default function PlacesLabsPage({ searchParams }: PlacesLabsPageProps) {
  const view = getSearchParam(searchParams, "view")?.toLowerCase()
  const isLocationsView = view === "locations"

  return (
    <AppShell backgroundClassName="bg-[#050505]">
      <PageHeader
        title="Places Labs"
        subtitle="Atlas analysis"
        backHref="/places"
        rightAction={
          <div className="inline-flex rounded-full border border-white/10 bg-black/50 p-1 text-xs">
            <Link
              href="/places/labs"
              className={cn(
                "rounded-full px-3 py-1.5 transition",
                !isLocationsView ? "bg-white/10 text-foreground" : "text-muted-foreground"
              )}
            >
              Labs
            </Link>
            <Link
              href="/places/labs?view=locations"
              className={cn(
                "rounded-full px-3 py-1.5 transition",
                isLocationsView ? "bg-white/10 text-foreground" : "text-muted-foreground"
              )}
            >
              History
            </Link>
          </div>
        }
      />
      {isLocationsView ? <LocationsAnalytics wrapContainer={false} /> : <PlacesLabs showHeader={false} wrapContainer={false} />}
    </AppShell>
  )
}
