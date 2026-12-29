"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { ChevronLeft, Plus, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { useCarsData } from "@/lib/use-cars-data"
import { useCarDiaryData } from "@/lib/use-car-diary-data"
import { APP_BRAND } from "@/lib/brand"
import {
  CARS_CONTROL_SURFACE_CLASS,
  CARS_INPUT_SURFACE_CLASS,
  CARS_PAGE_BACKGROUND_CLASS,
  CARS_PANEL_BACKGROUND_CLASS,
  CARS_PANEL_BACKGROUND_SOFT_CLASS,
} from "@/lib/cars-ui"
import {
  CONTEXT_TAGS,
  formatDiaryDate,
  formatDiaryRange,
  getOwnerAverage,
  getOwnerScore,
  type CarDiaryEntry,
} from "@/lib/car-diary"
import {
  formatSegmentFromCar,
  getBrandById,
  getPersonalAverage,
  getPersonalScore,
  getPersonalTone,
} from "@/lib/cars-mock"

type DiaryViewMode = "cars" | "log"

const DIARY_ACCENT_STYLES = [
  "border-amber-400/40 bg-amber-500/10 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.2)]",
  "border-cyan-400/40 bg-cyan-500/10 text-cyan-200 shadow-[0_0_16px_rgba(34,211,238,0.2)]",
  "border-emerald-400/40 bg-emerald-500/10 text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.2)]",
  "border-fuchsia-400/40 bg-fuchsia-500/10 text-fuchsia-200 shadow-[0_0_16px_rgba(217,70,239,0.2)]",
  "border-orange-400/40 bg-orange-500/10 text-orange-200 shadow-[0_0_16px_rgba(251,146,60,0.2)]",
  "border-violet-400/40 bg-violet-500/10 text-violet-200 shadow-[0_0_16px_rgba(167,139,250,0.2)]",
] as const

const getDiaryAccentClass = (seed: string) => {
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash + seed.charCodeAt(i) * (i + 1)) % DIARY_ACCENT_STYLES.length
  }
  return DIARY_ACCENT_STYLES[hash]
}

export default function CarDiaryPage() {
  const { cars, brands } = useCarsData()
  const { entries, featureTags, isLoading, error } = useCarDiaryData()
  const [searchTerm, setSearchTerm] = useState("")
  const [viewMode, setViewMode] = useState<DiaryViewMode>("cars")
  const [isMobile, setIsMobile] = useState(false)
  const hasSetDefaultView = useRef(false)

  useEffect(() => {
    if (typeof window === "undefined") return
    const media = window.matchMedia("(max-width: 640px)")
    const update = () => setIsMobile(media.matches)
    update()
    media.addEventListener("change", update)
    return () => media.removeEventListener("change", update)
  }, [])

  useEffect(() => {
    if (!isMobile || hasSetDefaultView.current) return
    setViewMode("log")
    hasSetDefaultView.current = true
  }, [isMobile])

  const carById = useMemo(() => new Map(cars.map((car) => [car.id, car])), [cars])

  const filteredEntries = useMemo(() => {
    const needle = searchTerm.trim().toLowerCase()
    if (!needle) return entries
    return entries.filter((entry) => {
      const car = carById.get(entry.carId)
      const brand = car ? getBrandById(car.brandId, brands) : null
      const haystack = [
        brand?.name,
        car?.model,
        car?.trim,
        entry.vehicleName,
        entry.ownerNotes,
        entry.drivingFeelNotes,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
      return haystack.includes(needle)
    })
  }, [entries, searchTerm, carById, brands])

  const primaryDailyDriver = useMemo(
    () => entries.find((entry) => entry.primaryDailyDriver) ?? null,
    [entries]
  )

  const currentFleetEntries = useMemo(
    () =>
      entries.filter((entry) => entry.contextTags.includes("current_fleet") || entry.isCurrent),
    [entries]
  )

  const allDrivenCars = useMemo(() => {
    const map = new Map<string, { entry: CarDiaryEntry; count: number }>()
    filteredEntries.forEach((entry) => {
      const existing = map.get(entry.carId)
      if (!existing) {
        map.set(entry.carId, { entry, count: 1 })
        return
      }
      const existingDate = new Date(existing.entry.startDate).getTime()
      const nextDate = new Date(entry.startDate).getTime()
      map.set(entry.carId, {
        entry: nextDate >= existingDate ? entry : existing.entry,
        count: existing.count + 1,
      })
    })
    return Array.from(map.values()).sort((a, b) => {
      const aDate = new Date(a.entry.startDate).getTime()
      const bDate = new Date(b.entry.startDate).getTime()
      return bDate - aDate
    })
  }, [filteredEntries])

  const logEntries = useMemo(
    () => [...filteredEntries].sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime()),
    [filteredEntries]
  )

  const logByYear = useMemo(() => {
    const grouped = new Map<number, CarDiaryEntry[]>()
    logEntries.forEach((entry) => {
      const year = new Date(entry.startDate).getFullYear()
      const list = grouped.get(year) ?? []
      list.push(entry)
      grouped.set(year, list)
    })
    return Array.from(grouped.entries()).sort((a, b) => b[0] - a[0])
  }, [logEntries])

  const contextTagsById = useMemo(
    () => new Map<string, string>(CONTEXT_TAGS.map((tag) => [tag.id, tag.label])),
    []
  )

  const renderEntryCard = (
    entry: CarDiaryEntry,
    showCarSummary: boolean,
    showRange = true,
    variant: "row" | "log" = "row"
  ) => {
    const car = carById.get(entry.carId)
    const brand = car ? getBrandById(car.brandId, brands) : null
    const nickname = entry.vehicleName?.trim()
    const modelLabel = [brand?.name, car?.model, car?.trim].filter(Boolean).join(" ")
    const nameLabel = nickname || modelLabel || "Unknown car"
    const yearLabel = entry.vehicleYear ? String(entry.vehicleYear) : null
    const ownerAverage = car ? getOwnerAverage(car.ratings, entry.ownerRatings) : null
    const ownerScore = car ? getOwnerScore(car.ratings, entry.ownerRatings) : null
    const ownerTone = getPersonalTone(ownerAverage)
    const personalAverage = car ? getPersonalAverage(car.ratings) : null
    const personalScore = car ? getPersonalScore(car.ratings) : null
    const personalTone = getPersonalTone(personalAverage)
    const accentClass = getDiaryAccentClass(entry.carId)
    const tagLabels = entry.contextTags.map((tag) => contextTagsById.get(tag) ?? tag)
    const compactTags =
      tagLabels.length === 0
        ? "No tags"
        : `${tagLabels.slice(0, 2).join(" • ")}${tagLabels.length > 2 ? ` +${tagLabels.length - 2}` : ""}`
    const summaryParts = nickname
      ? [modelLabel, yearLabel]
      : [yearLabel]
    if (showCarSummary && car) summaryParts.push(formatSegmentFromCar(car))
    const summaryLabel = summaryParts.filter(Boolean).join(" · ")

    const wrapperClass =
      variant === "log"
        ? cn("block rounded-2xl border p-3 transition-colors hover:border-white/30", CARS_PANEL_BACKGROUND_CLASS)
        : cn(
            "block overflow-hidden rounded-2xl p-4 transition hover:border-white/25 hover:shadow-[0_18px_34px_rgba(0,0,0,0.5)]",
            CARS_PANEL_BACKGROUND_CLASS
          )

    return (
      <Link
        key={entry.id}
        href={`/cars/diary/${entry.id}`}
        className={wrapperClass}
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <div className="relative h-16 w-24 sm:h-20 sm:w-28 overflow-hidden rounded-xl bg-black/80">
              {car?.photoUrl ? (
                <img
                  src={car.photoUrl}
                  alt={`${brand?.name ?? "Car"} ${car.model}`}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                  Photo
                </div>
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-foreground">
                <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5", accentClass)}>
                  {nameLabel}
                </span>
              </div>
              {summaryLabel && (
                <div className="mt-2 text-xs text-muted-foreground">
                  {summaryLabel}
                </div>
              )}
              <div className="mt-2 text-[11px] text-muted-foreground sm:hidden">{compactTags}</div>
              <div className="mt-2 hidden flex-wrap gap-2 text-[11px] text-muted-foreground sm:flex">
                {tagLabels.map((tag) => (
                  <span key={tag} className="rounded-full border border-white/10 px-2 py-0.5">
                    {tag}
                  </span>
                ))}
              </div>
              {showRange && (
                <div className="mt-2 text-xs text-muted-foreground">{formatDiaryRange(entry)}</div>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground sm:hidden">
                <span>Owner {ownerScore ?? "NA"}</span>
                <span>Personal {personalScore ?? "NA"}</span>
              </div>
            </div>
          </div>
          <div className="hidden w-full grid-cols-2 gap-2 sm:grid md:w-[200px]">
            <div className={cn("rounded-xl border px-2 py-2 text-center", CARS_PANEL_BACKGROUND_SOFT_CLASS)}>
              <div className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">Owner</div>
              <div className={cn("text-lg font-semibold", ownerTone)}>{ownerScore ?? "NA"}</div>
            </div>
            <div className={cn("rounded-xl border px-2 py-2 text-center", CARS_PANEL_BACKGROUND_SOFT_CLASS)}>
              <div className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">Personal</div>
              <div className={cn("text-lg font-semibold", personalTone)}>{personalScore ?? "NA"}</div>
            </div>
          </div>
        </div>
      </Link>
    )
  }

  const renderFleetCard = (entry: CarDiaryEntry) => {
    const car = carById.get(entry.carId)
    const brand = car ? getBrandById(car.brandId, brands) : null
    const nickname = entry.vehicleName?.trim()
    const modelLabel = [brand?.name, car?.model, car?.trim].filter(Boolean).join(" ")
    const nameLabel = nickname || modelLabel || "Unknown car"
    const accentClass = getDiaryAccentClass(entry.carId)
    return (
      <Link
        key={entry.id}
        href={`/cars/diary/${entry.id}`}
        className={cn("rounded-2xl border p-4 transition-colors hover:border-white/30", CARS_PANEL_BACKGROUND_CLASS)}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-black/80 text-xs font-semibold text-muted-foreground">
            {brand?.logoUrl ? (
              <img src={brand.logoUrl} alt={`${brand.name} logo`} className="h-8 w-8 object-contain" />
            ) : (
              brand?.name.slice(0, 1) ?? "C"
            )}
          </div>
          <div>
            <div className="text-sm font-semibold text-foreground">
              <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5", accentClass)}>
                {nameLabel}
              </span>
            </div>
            {entry.vehicleYear && (
              <div className="text-xs text-muted-foreground">{entry.vehicleYear}</div>
            )}
          </div>
        </div>
      </Link>
    )
  }

  const renderPrimaryCard = (entry: CarDiaryEntry) => {
    const car = carById.get(entry.carId)
    const brand = car ? getBrandById(car.brandId, brands) : null
    const nickname = entry.vehicleName?.trim()
    const modelLabel = [brand?.name, car?.model, car?.trim].filter(Boolean).join(" ")
    const nameLabel = nickname || modelLabel || "Unknown car"
    const yearLabel = entry.vehicleYear ? String(entry.vehicleYear) : null
    const ownerAverage = car ? getOwnerAverage(car.ratings, entry.ownerRatings) : null
    const ownerScore = car ? getOwnerScore(car.ratings, entry.ownerRatings) : null
    const ownerTone = getPersonalTone(ownerAverage)
    const personalAverage = car ? getPersonalAverage(car.ratings) : null
    const personalScore = car ? getPersonalScore(car.ratings) : null
    const personalTone = getPersonalTone(personalAverage)
    const rangeLabel = formatDiaryRange(entry)
    const accentClass = getDiaryAccentClass(entry.carId)
    const subline = nickname
      ? [modelLabel, yearLabel].filter(Boolean).join(" · ")
      : [yearLabel, car ? formatSegmentFromCar(car) : null].filter(Boolean).join(" · ")
    return (
      <Link
        key={entry.id}
        href={`/cars/diary/${entry.id}`}
        className={cn(
          "group block overflow-hidden rounded-3xl border p-4 transition hover:border-white/30 hover:shadow-[0_18px_36px_rgba(0,0,0,0.45)]",
          CARS_PANEL_BACKGROUND_CLASS
        )}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="relative h-40 w-full overflow-hidden rounded-2xl border border-white/10 bg-black/80 sm:h-32 sm:w-52">
            {car?.photoUrl ? (
              <img
                src={car.photoUrl}
                alt={`${brand?.name ?? "Car"} ${car.model}`}
                className="h-full w-full object-cover"
                loading="lazy"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                Photo
              </div>
            )}
          </div>
          <div className="flex-1 space-y-3">
            <div>
              <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Primary daily driver</div>
              <div className="text-lg font-semibold text-foreground">
                <span className={cn("inline-flex items-center rounded-full border px-3 py-1", accentClass)}>
                  {nameLabel}
                </span>
              </div>
              <div className="mt-2 text-xs text-muted-foreground">
                {[subline, rangeLabel].filter(Boolean).join(" · ")}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className={cn("rounded-full border px-2 py-0.5", ownerTone)}>
                Owner {ownerScore ?? "NA"}
              </span>
              <span className={cn("rounded-full border px-2 py-0.5", personalTone)}>
                Personal {personalScore ?? "NA"}
              </span>
            </div>
          </div>
        </div>
      </Link>
    )
  }

  const renderTimelineEntry = (entry: CarDiaryEntry) => {
    const dateLabel = formatDiaryDate(entry.startDate, entry.startPrecision)
    return (
      <div key={entry.id} className="relative pl-6">
        <div className="absolute left-1 top-2 h-2 w-2 rounded-full bg-[hsl(var(--magenta))]" />
        <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">{dateLabel}</div>
        <div className="mt-2">{renderEntryCard(entry, false, true, "log")}</div>
      </div>
    )
  }

  return (
    <main className={cn("min-h-[100svh] overscroll-none", CARS_PAGE_BACKGROUND_CLASS)}>
      <div className="container mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-[calc(env(safe-area-inset-bottom)+2.5rem)] space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Button
            variant="ghost"
            size="icon"
            asChild
            className="group h-10 w-10 rounded-full border border-[hsl(var(--magenta))] bg-white/[0.08] text-[hsl(var(--magenta))] shadow-[0_0_10px_rgba(192,38,211,0.3)] backdrop-blur-md hover:bg-white/[0.12]"
          >
            <Link href="/cars">
              <ChevronLeft className="h-5 w-5 drop-shadow-[0_0_6px_hsl(var(--magenta))] transition-transform duration-200 group-hover:-translate-x-0.5" />
            </Link>
          </Button>
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{APP_BRAND.name}</div>
            <h1 className="text-xl sm:text-2xl font-semibold">Diary</h1>
          </div>
          <Button variant="ghost" size="sm" asChild className={cn("gap-2 border", CARS_CONTROL_SURFACE_CLASS)}>
            <Link href="/cars/diary/new">
              <Plus className="h-4 w-4 text-[hsl(var(--magenta))]" />
              <span className="hidden sm:inline">Add entry</span>
            </Link>
          </Button>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Link
            href="/cars"
            className="rounded-full border border-white/10 px-3 py-1 font-medium text-muted-foreground hover:text-foreground"
          >
            Encyclopedia
          </Link>
          <span className="rounded-full border border-[hsl(var(--magenta))] bg-white/5 px-3 py-1 font-medium text-[hsl(var(--magenta))]">
            Diary
          </span>
          <Link
            href="/cars/lists"
            className="rounded-full border border-white/10 px-3 py-1 font-medium text-muted-foreground hover:text-foreground"
          >
            Lists
          </Link>
        </div>

        <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
          <CardContent className="p-3 sm:p-6 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:max-w-[420px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="Search diary entries..."
                  className={cn("h-8 pl-9 text-xs sm:h-9 sm:text-sm", CARS_INPUT_SURFACE_CLASS)}
                />
              </div>
              <div className="text-xs text-muted-foreground">
                {isLoading ? "Loading..." : `${filteredEntries.length} entries`}
              </div>
            </div>
            <div className="text-xs text-muted-foreground">
              {featureTags.length} feature tags available for quick add.
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
            <CardContent className="p-4 sm:p-6 space-y-4">
              <div>
                <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Daily driver</div>
                <div className="text-lg font-semibold">Primary</div>
              </div>
              {primaryDailyDriver ? (
                renderPrimaryCard(primaryDailyDriver)
              ) : (
                <div className="rounded-2xl border border-dashed border-white/10 p-4 text-sm text-muted-foreground">
                  Set a primary daily driver in any diary entry.
                </div>
              )}
            </CardContent>
          </Card>

          <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
            <CardContent className="p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Current fleet</div>
                  <div className="text-lg font-semibold">Active cars</div>
                </div>
                <div className="text-xs text-muted-foreground">
                  {isLoading ? "Loading..." : currentFleetEntries.length}
                </div>
              </div>
              {currentFleetEntries.length > 0 ? (
                <div className="flex gap-3 overflow-x-auto pb-2 sm:grid sm:grid-cols-2 sm:overflow-visible">
                  {currentFleetEntries.map(renderFleetCard)}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-white/10 p-4 text-sm text-muted-foreground">
                  Tag entries as Current fleet to show them here.
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
          <CardContent className="p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Driving diary</div>
                <div className="text-lg font-semibold">All driven cars</div>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setViewMode("cars")}
                  className={cn(
                    "rounded-full border px-3 py-1 font-medium transition-colors",
                    viewMode === "cars"
                      ? "border-[hsl(var(--magenta))] text-[hsl(var(--magenta))] bg-white/5"
                      : "border-white/10 text-muted-foreground hover:text-foreground"
                  )}
                >
                  All cars
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("log")}
                  className={cn(
                    "rounded-full border px-3 py-1 font-medium transition-colors",
                    viewMode === "log"
                      ? "border-[hsl(var(--magenta))] text-[hsl(var(--magenta))] bg-white/5"
                      : "border-white/10 text-muted-foreground hover:text-foreground"
                  )}
                >
                  Log
                </button>
              </div>
            </div>
            <div className="grid gap-3">
              {viewMode === "cars" &&
                allDrivenCars.map(({ entry, count }) => (
                  <div key={entry.id} className="space-y-2">
                    {renderEntryCard(entry, true, true, "row")}
                    {count > 1 && (
                      <div className="text-xs text-muted-foreground">
                        {count} entries logged for this car.
                      </div>
                    )}
                  </div>
                ))}
              {viewMode === "log" &&
                logByYear.map(([year, entries]) => (
                  <div key={year} className="space-y-3">
                    <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{year}</div>
                    <div className="relative space-y-4 border-l border-white/10 pl-4">
                      {entries.map(renderTimelineEntry)}
                    </div>
                  </div>
                ))}
              {isLoading && allDrivenCars.length === 0 && (
                <div className="rounded-2xl border border-dashed border-white/10 p-4 text-sm text-muted-foreground">
                  Loading diary entries...
                </div>
              )}
              {!isLoading && allDrivenCars.length === 0 && (
                <div className="rounded-2xl border border-dashed border-white/10 p-4 text-sm text-muted-foreground">
                  No diary entries yet. Add your first driven car.
                </div>
              )}
            </div>
            {error && (
              <div className="text-xs text-muted-foreground">
                Data load error: {error}.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
