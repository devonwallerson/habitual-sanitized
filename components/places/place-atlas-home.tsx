"use client"

import Link from "next/link"
import { Menu, Plus, Search, X } from "lucide-react"
import { useDeferredValue, useMemo, useState } from "react"
import useSWR from "swr"
import { getPlacesAtlasBootstrap, type PlaceAtlasBootstrapData, type PlaceAtlasItem } from "@/app/actions/places"
import { useAuth } from "@/components/auth-provider"
import PlaceAtlasRow from "@/components/places/place-atlas-row"
import PlaceEmptyState from "@/components/places/place-empty-state"
import { AppShell } from "@/components/ui/app-shell"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeader } from "@/components/ui/page-header"
import { ATLAS_PAGE_BACKGROUND, formatPlaceTypeLabel } from "@/lib/place-atlas"
import type { PlaceType } from "@/lib/places"
import { cn } from "@/lib/utils"

type AtlasFilter = "all" | PlaceType | "gym"

type DirectorySection = {
  id: string
  title: string
  places: PlaceAtlasItem[]
}

const EMPTY_PLACES: PlaceAtlasItem[] = []
const SHELL_SURFACE = "overflow-hidden rounded-xl border border-white/5 bg-black/70 backdrop-blur-sm"

const FILTERS: Array<{ id: AtlasFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "country", label: "Countries" },
  { id: "state", label: "States" },
  { id: "county", label: "Counties" },
  { id: "city", label: "Cities" },
  { id: "borough", label: "Boroughs" },
  { id: "neighborhood", label: "Neighborhoods" },
  { id: "gym", label: "Gyms" },
  { id: "poi", label: "POIs" },
]

const getSearchRank = (place: PlaceAtlasItem, query: string) => {
  const name = place.name.toLowerCase()
  const lineage = place.lineage_label.toLowerCase()
  const summary = (place.summary ?? "").toLowerCase()
  const airport = (place.airport_code ?? "").toLowerCase()
  let score = 0

  if (name === query) score += 200
  else if (name.startsWith(query)) score += 140
  else if (name.includes(query)) score += 100
  else if (lineage.includes(query)) score += 56

  if (airport === query) score += 130
  else if (airport.startsWith(query)) score += 96
  if (summary.includes(query)) score += 12

  if (place.place_type === "poi" && place.poi_subtype === "gym") score += 18
  if (place.is_home) score += 40
  if (place.residency_status === "current") score += 30
  if (place.place_type === "city") score += 22
  if (place.place_type === "state") score += 18
  if (place.place_type === "neighborhood") score += 14
  if (place.place_type === "poi") score += 6
  score += Math.min(place.usage.total_day_count, 40)
  if (typeof place.personal_score === "number") score += Math.round(place.personal_score / 10)

  return score
}

const getLivabilityNumeric = (grade: string | null | undefined) => {
  switch (grade) {
    case "A+":
      return 100
    case "A":
      return 96
    case "A-":
      return 92
    case "B+":
      return 88
    case "B":
      return 84
    case "B-":
      return 80
    case "C+":
      return 74
    case "C":
      return 70
    case "C-":
      return 66
    case "D+":
      return 60
    case "D":
      return 55
    case "F":
      return 40
    default:
      return null
  }
}

const sortByPersonalScore = (places: PlaceAtlasItem[]) =>
  [...places].sort((a, b) => {
    const personalDelta = (b.personal_score ?? -1) - (a.personal_score ?? -1)
    if (personalDelta !== 0) return personalDelta
    const livabilityDelta = (getLivabilityNumeric(b.livability_grade) ?? -1) - (getLivabilityNumeric(a.livability_grade) ?? -1)
    if (livabilityDelta !== 0) return livabilityDelta
    const dayDelta = b.usage.total_day_count - a.usage.total_day_count
    if (dayDelta !== 0) return dayDelta
    return a.name.localeCompare(b.name)
  })

function AtlasDirectorySection({ section }: { section: DirectorySection }) {
  return (
    <section className="border-t border-white/8 first:border-t-0">
      <div className="flex items-center justify-between gap-3 px-3 py-2.5 sm:px-4">
        <h2 className="truncate text-[11px] uppercase tracking-[0.22em] text-zinc-400">{section.title}</h2>
        <div className="shrink-0 text-[11px] uppercase tracking-[0.2em] text-zinc-500">{section.places.length}</div>
      </div>
      {section.places.length === 0 ? (
        <div className="px-3 pb-4 text-sm text-zinc-500 sm:px-4">Nothing here yet.</div>
      ) : (
        <div className="divide-y divide-white/6">
          {section.places.map((place) => (
            <PlaceAtlasRow key={place.id} place={place} />
          ))}
        </div>
      )}
    </section>
  )
}

export default function PlaceAtlasHome() {
  const { user, loading: isAuthLoading } = useAuth()
  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState<AtlasFilter>("all")
  const [showFilters, setShowFilters] = useState(false)
  const deferredSearch = useDeferredValue(search)

  const {
    data,
    error,
    isLoading,
  } = useSWR<PlaceAtlasBootstrapData>(
    !isAuthLoading && user ? "places-atlas-bootstrap" : null,
    () => getPlacesAtlasBootstrap(),
    { revalidateOnFocus: false, dedupingInterval: 60000 }
  )

  const query = deferredSearch.trim().toLowerCase()
  const places = data?.places ?? EMPTY_PLACES

  const filteredPlaces = useMemo(
    () =>
      places.filter((place) => {
        if (filter === "all") return true
        if (filter === "gym") return place.place_type === "poi" && place.poi_subtype === "gym"
        if (filter === "poi") return place.place_type === "poi" && place.poi_subtype !== "gym"
        return place.place_type === filter
      }),
    [filter, places]
  )

  const searchResults = useMemo(() => {
    if (!query) return sortByPersonalScore(filteredPlaces)
    return filteredPlaces
      .map((place) => ({ place, score: getSearchRank(place, query) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => {
        const scoreDelta = b.score - a.score
        if (scoreDelta !== 0) return scoreDelta
        return a.place.name.localeCompare(b.place.name)
      })
      .map((entry) => entry.place)
  }, [filteredPlaces, query])

  const topOverall = useMemo(
    () =>
      sortByPersonalScore(
        places.filter(
          (place) =>
            !place.is_vacation &&
            (place.place_type === "city" || place.place_type === "borough" || place.place_type === "neighborhood")
        )
      ).slice(0, 10),
    [places]
  )
  const browseSections = useMemo<DirectorySection[]>(() => {
    if (query) {
      return [
        {
          id: "results",
          title: "Search results",
          places: searchResults.slice(0, 24),
        },
      ]
    }

    if (filter !== "all") {
      const filterLabel =
        FILTERS.find((entry) => entry.id === filter)?.label ?? (filter === "gym" ? "Gyms" : formatPlaceTypeLabel(filter))
      return [
        {
          id: filter,
          title: filterLabel,
          places: searchResults.slice(0, 24),
        },
      ]
    }

    return topOverall.length > 0 ? [{ id: "overall", title: "All", places: topOverall }] : []
  }, [filter, query, searchResults, topOverall])

  const atlasStats = useMemo(
    () => [
      { label: "Entries", value: String(places.length) },
      {
        label: "Scored",
        value: String(places.filter((place) => place.personal_score !== null || Boolean(place.livability_grade)).length),
      },
      { label: "Metros", value: String((data?.top_metros ?? []).length) },
    ],
    [data?.top_metros, places]
  )

  return (
    <AppShell backgroundClassName={ATLAS_PAGE_BACKGROUND} containerClassName="relative z-10 space-y-5">
      <PageHeader title="Places" subtitle="Personal atlas" backHref="/" tone="quiet" />

      <section className={SHELL_SURFACE}>
        <div className="px-3 py-3 sm:px-4 sm:py-4">
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search aria-hidden="true" className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/36" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search city, neighborhood, airport, hotel..."
                className="h-10 rounded-xl border-white/8 bg-black/50 pl-10 text-zinc-100 placeholder:text-zinc-500"
                aria-label="Search places atlas"
              />
            </div>
            <Button asChild variant="ghost" className="h-10 w-10 rounded-xl border border-white/8 bg-white/[0.03] px-0 text-zinc-300 hover:bg-white/[0.06] hover:text-zinc-100 sm:h-10 sm:w-auto sm:px-3">
              <Link href="/places/new" aria-label="Add place">
                <Plus aria-hidden="true" className="h-4 w-4 sm:mr-2" />
                <span className="hidden sm:inline">Add</span>
              </Link>
            </Button>
            <button
              type="button"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/8 bg-white/[0.03] text-zinc-300 transition hover:bg-white/[0.06] hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-black md:hidden"
              onClick={() => setShowFilters((current) => !current)}
              aria-label={showFilters ? "Hide filters" : "Show filters"}
              aria-expanded={showFilters}
              aria-controls="places-filters"
            >
              {showFilters ? <X aria-hidden="true" className="h-4 w-4" /> : <Menu aria-hidden="true" className="h-4 w-4" />}
            </button>
            <Button asChild variant="ghost" className="hidden h-10 rounded-xl border border-white/8 bg-black/50 px-3 text-zinc-300 hover:bg-white/[0.06] hover:text-zinc-100 md:inline-flex">
              <Link href="/places/labs">Labs</Link>
            </Button>
          </div>

          <div
            id="places-filters"
            className={cn(
              "mt-3 overflow-x-auto pb-1 scrollbar-none",
              showFilters ? "block md:block" : "hidden md:block"
            )}
          >
            <div className="inline-flex min-w-full items-center gap-1 rounded-xl border border-white/6 bg-white/[0.02] p-1 md:min-w-0">
              {FILTERS.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setFilter(entry.id)}
                  className={cn(
                    "shrink-0 rounded-lg px-2.5 py-1.5 text-[10px] uppercase tracking-[0.18em] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-black focus-visible:ring-offset-black/0",
                    filter === entry.id
                      ? "bg-white/[0.08] text-zinc-100"
                      : "text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-200"
                  )}
                  aria-pressed={filter === entry.id}
                >
                  {entry.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[10px] uppercase tracking-[0.18em] text-zinc-500">
            {atlasStats.map((stat) => (
              <span key={stat.label}>
                <span className="text-zinc-300">{stat.value}</span> {stat.label}
              </span>
            ))}
            {query ? (
              <span>
                <span className="text-zinc-300">{searchResults.length}</span> Hits
              </span>
            ) : null}
            {filter !== "all" ? <span className="text-zinc-400">{FILTERS.find((entry) => entry.id === filter)?.label}</span> : null}
          </div>
        </div>
      </section>

      {error ? <div className="rounded-xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">Failed to load Places atlas.</div> : null}
      {isLoading ? <div className="rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm text-zinc-500">Loading atlas...</div> : null}
      {!isLoading && places.length === 0 ? <PlaceEmptyState /> : null}

      {!isLoading && places.length > 0 ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
          <section className={SHELL_SURFACE}>
            {browseSections.length === 0 ? (
              <div className="px-3 py-6 sm:px-4">
                <div className="text-sm text-zinc-500">No atlas entries matched this view.</div>
                <Button asChild variant="ghost" className="mt-4 h-9 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-zinc-200 hover:bg-white/[0.08]">
                  <Link href="/places/new">Add place</Link>
                </Button>
              </div>
            ) : (
              browseSections.map((section) => <AtlasDirectorySection key={section.id} section={section} />)
            )}
          </section>

          <aside className="space-y-4">
            <section className={SHELL_SURFACE}>
              <div className="px-4 py-3">
                <div className="text-[10px] uppercase tracking-[0.18em] text-zinc-500">Metro network</div>
              </div>
              {data?.top_metros?.length ? (
                <div className="divide-y divide-white/6">
                  {data.top_metros.slice(0, 6).map((metro) => (
                    <div key={metro.principal_city_id} className="grid grid-cols-[minmax(0,1fr)_54px] gap-x-3 px-4 py-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-zinc-100/90">{metro.principal_city_name}</div>
                        <div className="mt-1 text-[10px] uppercase tracking-[0.14em] text-zinc-500">
                          {metro.linked_places} linked place{metro.linked_places === 1 ? "" : "s"}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[9px] uppercase tracking-[0.16em] text-zinc-600">Pins</div>
                        <div className="mt-1 text-[12px] font-medium uppercase tracking-[0.16em] text-zinc-300/70">
                          {metro.day_count} <span aria-hidden="true">📍</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="px-4 pb-4 text-sm text-zinc-500">No metro relationships yet.</div>
              )}
            </section>
          </aside>
        </div>
      ) : null}
    </AppShell>
  )
}
