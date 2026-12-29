"use client"

import { Fragment } from "react"
import Link from "next/link"
import type { PlaceAtlasItem } from "@/app/actions/places"
import { formatPlaceTypeLabel, getPersonalTone, getLivabilityTone } from "@/lib/place-atlas"
import { cn } from "@/lib/utils"

type PlaceAtlasRowProps = {
  place: PlaceAtlasItem
  className?: string
}

const TYPE_TONE: Record<PlaceAtlasItem["place_type"], string> = {
  country: "border-sky-400/20 bg-sky-400/8 text-sky-100",
  state: "border-emerald-400/20 bg-emerald-400/8 text-emerald-100",
  county: "border-violet-400/20 bg-violet-400/8 text-violet-100",
  city: "border-amber-400/20 bg-amber-400/8 text-amber-100",
  borough: "border-orange-400/20 bg-orange-400/8 text-orange-100",
  neighborhood: "border-lime-400/20 bg-lime-400/8 text-lime-100",
  poi: "border-fuchsia-400/20 bg-fuchsia-400/8 text-fuchsia-100",
}

export default function PlaceAtlasRow({ place, className }: PlaceAtlasRowProps) {
  const inlineContext = place.place_type === "neighborhood" ? place.lineage.at(-2)?.name ?? null : null

  return (
    <div
      className={cn(
        "px-3 py-3 transition hover:bg-white/[0.03] focus-within:ring-2 focus-within:ring-white/50 focus-within:ring-inset sm:px-4",
        className
      )}
    >
      <div className="space-y-2.5 sm:hidden">
        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            href={`/places/${place.id}`}
            className="min-w-0 break-words text-[15px] font-medium text-zinc-100/90 transition hover:text-[hsl(var(--magenta))] focus-visible:outline-none focus-visible:text-[hsl(var(--magenta))]"
          >
            {place.name}
          </Link>
          {inlineContext ? <span className="text-[11px] text-zinc-400/80">{inlineContext}</span> : null}
          <span className={cn("rounded-full border px-1.5 py-0.5 text-[9px] uppercase tracking-[0.18em]", TYPE_TONE[place.place_type])}>
            {formatPlaceTypeLabel(place.place_type)}
          </span>
          {place.airport_code ? (
            <span className="rounded-full border border-white/8 bg-white/[0.03] px-1.5 py-0.5 text-[9px] uppercase tracking-[0.18em] text-zinc-400">
              {place.airport_code}
            </span>
          ) : null}
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/6 bg-white/[0.02] px-3 py-2">
          <div>
            <div className="text-[9px] uppercase tracking-[0.14em] text-zinc-600">Personal</div>
            <div className={cn("mt-1 text-[15px] font-medium uppercase tracking-[0.16em]", getPersonalTone(place.personal_score))}>
              {place.personal_score ?? "NA"}
            </div>
          </div>

          <div>
            <div className="text-[9px] uppercase tracking-[0.14em] text-zinc-600">Liv</div>
            <div className={cn("mt-1 text-[15px] font-medium uppercase tracking-[0.16em]", getLivabilityTone(place.livability_grade))}>
              {place.livability_grade ?? "NA"}
            </div>
          </div>

          <div>
            <div className="text-[9px] uppercase tracking-[0.14em] text-zinc-600">Pins</div>
            <div
              className="mt-1 text-[15px] font-medium uppercase tracking-[0.14em] text-zinc-300/70"
              aria-label={`${place.usage.total_day_count} pinned day${place.usage.total_day_count === 1 ? "" : "s"}`}
            >
              {place.usage.total_day_count} <span aria-hidden="true">📍</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] leading-4 text-zinc-400">
          {place.lineage.length > 0 ? (
            place.lineage.map((entry, index) => (
              <Fragment key={entry.id}>
                {index > 0 ? <span className="text-zinc-700/80">/</span> : null}
                <Link
                  href={`/places/${entry.id}`}
                  className="transition hover:text-[hsl(var(--magenta))] focus-visible:outline-none focus-visible:text-[hsl(var(--magenta))]"
                >
                  {entry.name}
                </Link>
              </Fragment>
            ))
          ) : (
            <span className="text-zinc-500">Standalone atlas entry</span>
          )}
        </div>
      </div>

      <div className="hidden grid-cols-[minmax(0,1fr)_50px_44px_54px] gap-x-3 gap-y-2 sm:grid">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href={`/places/${place.id}`}
              className="min-w-0 break-words text-sm font-medium text-zinc-100/90 transition hover:text-[hsl(var(--magenta))] focus-visible:outline-none focus-visible:text-[hsl(var(--magenta))] sm:text-[15px]"
            >
              {place.name}
            </Link>
            {inlineContext ? <span className="text-[11px] text-zinc-400/80">{inlineContext}</span> : null}
            <span className={cn("rounded-full border px-1.5 py-0.5 text-[9px] uppercase tracking-[0.18em]", TYPE_TONE[place.place_type])}>
              {formatPlaceTypeLabel(place.place_type)}
            </span>
            {place.airport_code ? (
              <span className="rounded-full border border-white/8 bg-white/[0.03] px-1.5 py-0.5 text-[9px] uppercase tracking-[0.18em] text-zinc-400">
                {place.airport_code}
              </span>
            ) : null}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-1 text-[10px] uppercase tracking-[0.16em]">
            {place.lineage.length > 0 ? (
              place.lineage.map((entry, index) => (
                <Fragment key={entry.id}>
                  {index > 0 ? <span className="text-zinc-700/70">/</span> : null}
                  <Link
                    href={`/places/${entry.id}`}
                    className="text-zinc-400 transition hover:text-[hsl(var(--magenta))] focus-visible:outline-none focus-visible:text-[hsl(var(--magenta))]"
                  >
                    {entry.name}
                  </Link>
                </Fragment>
              ))
            ) : (
              <span className="text-zinc-500">Standalone atlas entry</span>
            )}
          </div>
        </div>

        <div className="text-right">
          <div className="text-[9px] uppercase tracking-[0.16em] text-zinc-600">Personal</div>
          <div className={cn("mt-1 text-[12px] font-medium uppercase tracking-[0.18em]", getPersonalTone(place.personal_score))}>
            {place.personal_score ?? "NA"}
          </div>
        </div>

        <div className="text-right">
          <div className="text-[9px] uppercase tracking-[0.16em] text-zinc-600">Liv</div>
          <div className={cn("mt-1 text-[12px] font-medium uppercase tracking-[0.18em]", getLivabilityTone(place.livability_grade))}>
            {place.livability_grade ?? "NA"}
          </div>
        </div>

        <div className="text-right">
          <div className="text-[9px] uppercase tracking-[0.16em] text-zinc-600">Pins</div>
          <div
            className="mt-1 text-[12px] font-medium uppercase tracking-[0.16em] text-zinc-300/70"
            aria-label={`${place.usage.total_day_count} pinned day${place.usage.total_day_count === 1 ? "" : "s"}`}
          >
            {place.usage.total_day_count} <span aria-hidden="true">📍</span>
          </div>
        </div>
      </div>
    </div>
  )
}
