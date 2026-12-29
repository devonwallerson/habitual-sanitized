"use client"

import { Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { PlaceAtlasBootstrapData } from "@/app/actions/places"
import { ATLAS_EYEBROW, ATLAS_PANEL, ATLAS_PANEL_MUTED, formatAtlasDate } from "@/lib/place-atlas"
import { cn } from "@/lib/utils"
import type { PlaceType } from "@/lib/places"

type AtlasFilter = "all" | PlaceType

type PlaceSearchHeroProps = {
  search: string
  onSearchChange: (value: string) => void
  filter: AtlasFilter
  onFilterChange: (value: AtlasFilter) => void
  resultCount: number
  stats: Array<{ label: string; value: string; hint: string }>
  topMetros: PlaceAtlasBootstrapData["top_metros"]
}

const FILTERS: Array<{ id: AtlasFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "country", label: "Countries" },
  { id: "state", label: "States" },
  { id: "county", label: "Counties" },
  { id: "city", label: "Cities" },
  { id: "borough", label: "Boroughs" },
  { id: "neighborhood", label: "Neighborhoods" },
  { id: "poi", label: "POIs" },
]

export default function PlaceSearchHero({
  search,
  onSearchChange,
  filter,
  onFilterChange,
  resultCount,
  stats,
  topMetros,
}: PlaceSearchHeroProps) {
  return (
    <section className={ATLAS_PANEL}>
      <div className="grid gap-5 p-4 sm:p-5 xl:grid-cols-[minmax(0,1.45fr)_360px]">
        <div>
          <div className={ATLAS_EYEBROW}>Personal atlas</div>
          <div className="mt-3 max-w-3xl text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Search every layer of place, from country down to the specific POI you actually remember.
          </div>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-white/68 sm:text-base">
            This should feel less like a dashboard and more like a lived encyclopedia: search-first, dark, minimal, and strong enough to
            show to someone without apologizing for it.
          </p>
          <div className="mt-5 relative">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
            <Input
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search city, neighborhood, airport, hotel..."
              className="h-12 rounded-[18px] border-white/10 bg-black/45 pl-11 text-white placeholder:text-white/35"
            />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {FILTERS.map((entry) => (
              <Button
                key={entry.id}
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onFilterChange(entry.id)}
                className={cn(
                  "rounded-full border border-white/10 bg-black/35 px-3 text-white/72 hover:bg-white/10 hover:text-white",
                  filter === entry.id && "border-white/20 bg-white/10 text-white"
                )}
              >
                {entry.label}
              </Button>
            ))}
          </div>
          <div className="mt-4 text-sm text-white/60">
            {search.trim()
              ? resultCount === 0
                ? "No atlas entries matched your search."
                : `${resultCount} atlas entries matched.`
              : "Search by place name, airport code, lineage, or a short editorial summary."}
          </div>
        </div>

        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-2">
            {stats.map((stat) => (
              <div key={stat.label} className={cn(ATLAS_PANEL_MUTED, "p-3.5")}>
                <div className="text-[10px] uppercase tracking-[0.26em] text-white/38">{stat.label}</div>
                <div className="mt-2 text-2xl font-semibold tracking-tight text-white">{stat.value}</div>
                <div className="mt-1 text-xs leading-5 text-white/52">{stat.hint}</div>
              </div>
            ))}
          </div>

          <div className={cn(ATLAS_PANEL_MUTED, "p-4")}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] uppercase tracking-[0.26em] text-white/38">Metro network</div>
                <div className="mt-1 text-sm text-white/70">Principal-city clusters that already have real usage behind them.</div>
              </div>
              <div className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] uppercase tracking-[0.26em] text-white/45">
                Core
              </div>
            </div>
            <div className="mt-4 space-y-2">
              {topMetros.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/10 px-3 py-4 text-sm text-white/45">
                  No metro relationships have been assigned yet.
                </div>
              ) : (
                topMetros.slice(0, 3).map((metro) => (
                  <div key={metro.principal_city_id} className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-white">{metro.principal_city_name}</div>
                      <div className="text-xs text-white/45">
                        {metro.linked_places} linked place{metro.linked_places === 1 ? "" : "s"}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-semibold text-white">{metro.total_tag_count}</div>
                      <div className="text-[10px] uppercase tracking-[0.2em] text-white/40">Tagged</div>
                    </div>
                  </div>
                ))
              )}
            </div>
            {search.trim() ? (
              <div className="mt-3 text-xs text-white/40">Search updated {formatAtlasDate(new Date().toISOString().slice(0, 10))}</div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}
