"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ChevronLeft, Filter, Plus, Scale, Search, Star, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { useCarsData } from "@/lib/use-cars-data"
import { useCompareCars } from "@/lib/use-compare-cars"
import { APP_BRAND } from "@/lib/brand"
import { readCarsHomeBrowseState, writeCarsDetailBackContext, writeCarsHomeBrowseState } from "@/lib/cars-navigation"
import {
  CARS_CONTROL_SURFACE_CLASS,
  CARS_INPUT_SURFACE_CLASS,
  CARS_OVERLAY_SURFACE_CLASS,
  CARS_PAGE_BACKGROUND_CLASS,
  CARS_PANEL_BACKGROUND_CLASS,
  CARS_PANEL_BACKGROUND_SOFT_CLASS,
  CARS_PANEL_BACKGROUND_STRONG_CLASS,
} from "@/lib/cars-ui"
import {
  formatMpg,
  formatEngineDisplacement,
  formatEngineCylinders,
  formatHorsepower,
  formatTorque,
  formatPowertrain,
  formatSegmentFromCar,
  formatDrivetrain,
  getBrandById,
  getPersonalAverage,
  getPersonalTone,
  getDrivetrainTone,
  getPersonalScore,
  getLivabilityTone,
  getDisplacementTone,
  getCylindersTone,
  getHorsepowerTone,
  getTorqueTone,
  getMpgTone,
  getPowertrainTone,
  getYearRangeLabel,
  getZeroToSixtyTone,
  type Car as CarType,
} from "@/lib/cars-mock"

const QUICK_FILTERS = [
  { id: "luxury", label: "Luxury", predicate: (car: CarType) => car.luxuryFlag },
  { id: "premium", label: "Premium", predicate: (car: CarType) => car.premiumFlag },
  { id: "base", label: "Base", predicate: (car: CarType) => !car.luxuryFlag && !car.premiumFlag },
  { id: "sporty", label: "Sporty", predicate: (car: CarType) => car.sportyFlag },
  { id: "suv", label: "SUV", predicate: (car: CarType) => car.bodyStyle === "suv" },
  { id: "sedan", label: "Sedan", predicate: (car: CarType) => car.bodyStyle === "sedan" },
  { id: "coupe", label: "Coupe", predicate: (car: CarType) => car.bodyStyle === "coupe" },
  { id: "ev", label: "EV", predicate: (car: CarType) => car.powertrain === "ev" },
  { id: "hybrid", label: "Hybrid", predicate: (car: CarType) => car.powertrain === "hybrid" },
]

export default function CarsHomePage() {
  const [searchTerm, setSearchTerm] = useState("")
  const [activeFilters, setActiveFilters] = useState<string[]>([])
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [homeMode, setHomeMode] = useState<"top" | "brands" | "all">("top")
  const [hasHydratedBrowseState, setHasHydratedBrowseState] = useState(false)
  const { cars, brands, isLoading, error } = useCarsData()
  const compare = useCompareCars()

  useEffect(() => {
    const stored = readCarsHomeBrowseState()
    if (stored) {
      setSearchTerm(stored.searchTerm)
      setActiveFilters(stored.activeFilters)
      setHomeMode(stored.homeMode)
    }
    setHasHydratedBrowseState(true)
  }, [])

  useEffect(() => {
    if (!hasHydratedBrowseState) return
    writeCarsHomeBrowseState({ searchTerm, activeFilters, homeMode })
  }, [activeFilters, hasHydratedBrowseState, homeMode, searchTerm])

  const filteredCars = useMemo(() => {
    const needle = searchTerm.trim().toLowerCase()
    return cars.filter((car) => {
      if (needle) {
        const brand = getBrandById(car.brandId, brands)
        const haystack = [
          brand?.name,
          car.model,
          car.trim,
          car.generation,
          car.notes,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
        if (!haystack.includes(needle)) return false
      }

      if (activeFilters.length > 0) {
        for (const filter of QUICK_FILTERS) {
          if (activeFilters.includes(filter.id) && !filter.predicate(car)) return false
        }
      }

      return true
    })
  }, [activeFilters, searchTerm, cars, brands])

  const hasSearch = searchTerm.trim().length > 0 || activeFilters.length > 0
  const browseDisabled = hasSearch
  const topRankedCars = useMemo(() => {
    return [...cars]
      .sort((left, right) => {
        const leftScore = getPersonalScore(left.ratings) ?? -1
        const rightScore = getPersonalScore(right.ratings) ?? -1
        if (leftScore !== rightScore) return rightScore - leftScore
        const leftLivability = left.livabilityGrade ?? ""
        const rightLivability = right.livabilityGrade ?? ""
        if (leftLivability !== rightLivability) return rightLivability.localeCompare(leftLivability)
        return [left.model, left.trim].filter(Boolean).join(" ").localeCompare([right.model, right.trim].filter(Boolean).join(" "))
      })
      .slice(0, 10)
  }, [cars])
  const inventoryCars =
    hasSearch ? filteredCars : homeMode === "all" ? cars : homeMode === "brands" ? [] : topRankedCars
  const showSkeleton = isLoading && cars.length === 0
  const showBrandBrowse = !hasSearch && homeMode === "brands"

  const brandStats = useMemo(() => {
    return brands.map((brand) => {
      const count = filteredCars.filter((car) => car.brandId === brand.id).length
      return { ...brand, count }
    }).sort((a, b) => b.count - a.count)
  }, [brands, filteredCars])

  const brandBrowse = useMemo(() => {
    const byBrand = new Map<string, CarType[]>()
    cars.forEach((car) => {
      const list = byBrand.get(car.brandId) ?? []
      list.push(car)
      byBrand.set(car.brandId, list)
    })
    return brands
      .map((brand) => {
        const brandCars = byBrand.get(brand.id) ?? []
        if (brandCars.length === 0) return null
        const ordered = [...brandCars].sort((a, b) => {
          const aScore = getPersonalScore(a.ratings) ?? -1
          const bScore = getPersonalScore(b.ratings) ?? -1
          if (aScore !== bScore) return bScore - aScore
          return a.model.localeCompare(b.model)
        })
        return { brand, count: brandCars.length, topCars: ordered.slice(0, 3) }
      })
      .filter((entry): entry is { brand: (typeof brands)[number]; count: number; topCars: CarType[] } => Boolean(entry))
      .sort((a, b) => b.count - a.count)
  }, [brands, cars])

  const compareCars = compare.ids.length > 0 ? cars.filter((car) => compare.ids.includes(car.id)) : []
  const canOpenCompare = compareCars.length > 0
  const compareHref =
    compare.ids.length > 0 ? `/cars/compare?ids=${compare.ids.join(",")}` : "/cars/compare"

  const toggleFilter = (id: string) => {
    setActiveFilters((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  const clearFilters = () => {
    setActiveFilters([])
    setSearchTerm("")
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
            <Link href="/">
              <ChevronLeft className="h-5 w-5 drop-shadow-[0_0_6px_hsl(var(--magenta))] transition-transform duration-200 group-hover:-translate-x-0.5" />
            </Link>
          </Button>
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{APP_BRAND.name}</div>
            <h1 className="text-xl sm:text-2xl font-semibold">Cars</h1>
          </div>
          <Button variant="ghost" size="sm" asChild className={cn("hidden sm:inline-flex gap-2 border", CARS_CONTROL_SURFACE_CLASS)}>
            <Link href="/cars/new">
              <Plus className="h-4 w-4 text-[hsl(var(--magenta))]" />
              Add car
            </Link>
          </Button>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Link
            href="/cars"
            className="rounded-full border border-[hsl(var(--magenta))] bg-white/5 px-3 py-1 font-medium text-[hsl(var(--magenta))]"
          >
            Encyclopedia
          </Link>
          <Link
            href="/cars/diary"
            className="rounded-full border border-white/10 px-3 py-1 font-medium text-muted-foreground hover:text-foreground"
          >
            Diary
          </Link>
          <Link
            href="/cars/lists"
            className="rounded-full border border-white/10 px-3 py-1 font-medium text-muted-foreground hover:text-foreground"
          >
            Lists
          </Link>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.7fr_1fr]">
          <div className="space-y-6">
            <div className="sticky top-2 z-30 lg:static">
              <Card className={cn(CARS_PANEL_BACKGROUND_STRONG_CLASS)}>
                <CardContent className="p-3 sm:p-6 space-y-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                      <div className="flex w-full items-center gap-2 sm:max-w-[420px]">
                        <div className="relative flex-1">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                          <Input
                            value={searchTerm}
                            onChange={(event) => setSearchTerm(event.target.value)}
                            placeholder="Search brand, model, trim, generation..."
                            className={cn("h-8 pl-9 text-xs sm:h-9 sm:text-sm", CARS_INPUT_SURFACE_CLASS)}
                          />
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className={cn("sm:hidden border", CARS_CONTROL_SURFACE_CLASS)}
                          onClick={() => setFiltersOpen(true)}
                          aria-label="Open filters"
                        >
                          <Filter className="h-4 w-4 text-[hsl(var(--magenta))]" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          asChild
                          className={cn("sm:hidden border", CARS_CONTROL_SURFACE_CLASS)}
                        >
                          <Link href="/cars/new" aria-label="Add car">
                            <Plus className="h-4 w-4 text-[hsl(var(--magenta))]" />
                          </Link>
                        </Button>
                      </div>
                      <div className="hidden sm:flex items-center gap-2 text-xs">
                        {(["top", "all", "brands"] as const).map((mode) => {
                          const isActive = homeMode === mode
                          const label = mode === "top" ? "Top" : mode === "all" ? "All" : "Brands"
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => setHomeMode(mode)}
                              disabled={browseDisabled}
                              className={cn(
                                "rounded-full border px-3 py-1 font-medium transition-colors",
                                isActive
                                  ? "border-[hsl(var(--magenta))] text-[hsl(var(--magenta))] bg-white/5"
                                  : "border-white/10 text-muted-foreground hover:text-foreground",
                                browseDisabled && "opacity-50 cursor-not-allowed"
                              )}
                            >
                              {label}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Filter className="h-4 w-4 text-[hsl(var(--magenta))]" />
                      {isLoading
                        ? "Loading..."
                        : hasSearch
                          ? `${filteredCars.length} results`
                          : homeMode === "brands"
                            ? `${brandBrowse.length} brands`
                            : homeMode === "all"
                              ? `${cars.length} cars`
                              : `${topRankedCars.length} ranked`}
                    </div>
                  </div>
                  <div className="hidden sm:flex flex-nowrap gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
                    {QUICK_FILTERS.map((filter) => {
                      const isActive = activeFilters.includes(filter.id)
                      return (
                        <button
                          key={filter.id}
                          type="button"
                          onClick={() => toggleFilter(filter.id)}
                          className={cn(
                            "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                            isActive
                              ? "border-[hsl(var(--magenta))] text-[hsl(var(--magenta))] bg-white/5"
                              : "border-white/10 text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {filter.label}
                        </button>
                      )
                    })}
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card className={cn(CARS_PANEL_BACKGROUND_STRONG_CLASS)}>
              <CardContent className="p-4 sm:p-6 space-y-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Car Encyclopedia</div>
                    <div className="text-lg font-semibold">
                      {hasSearch
                        ? "Search results"
                        : homeMode === "brands"
                          ? "Browse by brand"
                          : homeMode === "all"
                            ? "All cars"
                            : "Top 10 Personal"}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>
                      {isLoading
                        ? "Loading..."
                        : hasSearch
                          ? `${inventoryCars.length} results`
                          : homeMode === "brands"
                            ? `${brandBrowse.length} brands`
                            : homeMode === "all"
                              ? `${inventoryCars.length} cars`
                              : `${inventoryCars.length} ranked`}
                    </span>
                  </div>
                </div>
                <div className="grid gap-3">
                  {showSkeleton &&
                    Array.from({ length: 3 }).map((_, index) => (
                      <div
                        key={`skeleton-${index}`}
                        className={cn("rounded-3xl p-5 animate-pulse", CARS_PANEL_BACKGROUND_CLASS)}
                      >
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                          <div className="h-36 w-full rounded-2xl bg-white/5 sm:h-40 md:h-44 lg:h-48 lg:w-60 lg:order-2" />
                          <div className="flex flex-1 flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:order-1 lg:max-w-[600px] lg:flex-[0_1_600px] xl:items-center">
                            <div className="flex items-center gap-4">
                              <div className="h-12 w-12 rounded-full bg-white/5" />
                              <div className="space-y-2">
                                <div className="h-4 w-40 rounded-full bg-white/5" />
                                <div className="h-3 w-56 rounded-full bg-white/5" />
                                <div className="mt-3 flex gap-2">
                                  <div className="h-5 w-16 rounded-full bg-white/5" />
                                  <div className="h-5 w-16 rounded-full bg-white/5" />
                                  <div className="h-5 w-16 rounded-full bg-white/5" />
                                  <div className="h-5 w-20 rounded-full bg-white/5" />
                                </div>
                              </div>
                            </div>
                            <div className="w-full md:max-w-[260px] lg:w-[220px] space-y-2">
                              <div className="grid grid-cols-2 gap-2">
                                <div className="h-12 rounded-xl bg-white/5" />
                                <div className="h-12 rounded-xl bg-white/5" />
                              </div>
                              <div className="h-8 rounded-full bg-white/5" />
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  {!showSkeleton && !showBrandBrowse &&
                    inventoryCars.map((car) => {
                      const brand = getBrandById(car.brandId, brands)
                      const personalAverage = getPersonalAverage(car.ratings)
                      const personalScore = getPersonalScore(car.ratings)
                      const segmentLabel = formatSegmentFromCar(car)
                      const livabilityTone = getLivabilityTone(car.livabilityGrade)
                      const personalTone = getPersonalTone(personalAverage)
                      const zeroToSixtyLabel = typeof car.zeroToSixty === "number" ? `${car.zeroToSixty}s` : "NA"
                      const displacementLabel = formatEngineDisplacement(car.engineDisplacement)
                      const cylindersLabel = formatEngineCylinders(car.engineCylinders)
                      const horsepowerLabel = formatHorsepower(car.horsepower)
                      const torqueLabel = formatTorque(car.torque)
                      const showEngineTags = Boolean(
                        displacementLabel || cylindersLabel || horsepowerLabel || torqueLabel
                      )
                      const isCompared = compare.isSelected(car.id)
                      const carTitle = [brand?.name, car.model, car.trim].filter(Boolean).join(" ")
                      return (
                        <Link
                          key={car.id}
                          href={`/cars/${car.id}`}
                          onClick={() => writeCarsDetailBackContext({ type: "home" })}
                          className={cn(
                            "group relative overflow-hidden rounded-3xl p-4 transition hover:border-white/25 hover:shadow-[0_22px_46px_rgba(0,0,0,0.5)] sm:p-5",
                            CARS_PANEL_BACKGROUND_CLASS
                          )}
                        >
                        {car.favoriteFlag && (
                          <span className="absolute left-3 top-3 inline-flex h-6 w-6 items-center justify-center">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          </span>
                        )}
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                          <div className="relative h-36 w-full flex-none overflow-hidden rounded-2xl bg-black/80 sm:h-40 md:h-44 lg:h-48 lg:w-60 lg:order-2">
                            {car.photoUrl ? (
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
                          <div className="flex flex-1 min-w-0 flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:order-1 lg:max-w-[600px] lg:flex-[0_1_600px] xl:items-center">
                            <div className="flex items-start gap-3 min-w-0">
                              <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-black/80 text-xs font-semibold text-muted-foreground">
                                {brand?.logoUrl ? (
                                  <img src={brand.logoUrl} alt={`${brand.name} logo`} className="h-8 w-8 object-contain" />
                                ) : (
                                  brand?.name.slice(0, 1) ?? "C"
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="text-base font-semibold text-foreground">
                                  {carTitle}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {getYearRangeLabel(car)} · {segmentLabel}
                                </div>
                                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                                  <span className={cn("rounded-full border px-2 py-0.5", getPowertrainTone(car.powertrain))}>
                                    {formatPowertrain(car.powertrain)}
                                  </span>
                                  <span className={cn("rounded-full border px-2 py-0.5", getDrivetrainTone(car.drivetrain))}>
                                    {formatDrivetrain(car.drivetrain)}
                                  </span>
                                  <span className={cn("rounded-full border px-2 py-0.5", getZeroToSixtyTone(car.zeroToSixty))}>
                                    {zeroToSixtyLabel}
                                  </span>
                                  <span className={cn("rounded-full border px-2 py-0.5", getMpgTone(car.mpgCombined))}>
                                    {formatMpg(car.mpgCombined)}
                                  </span>
                                </div>
                                {showEngineTags && (
                                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px]">
                                    {displacementLabel && (
                                      <span className={cn("rounded-full border px-2 py-0.5", getDisplacementTone(car.engineDisplacement))}>
                                        {displacementLabel}
                                      </span>
                                    )}
                                    {cylindersLabel && (
                                      <span className={cn("rounded-full border px-2 py-0.5", getCylindersTone(car.engineCylinders))}>
                                        {cylindersLabel}
                                      </span>
                                    )}
                                    {horsepowerLabel && (
                                      <span className={cn("rounded-full border px-2 py-0.5", getHorsepowerTone(car.horsepower))}>
                                        {horsepowerLabel}
                                      </span>
                                    )}
                                    {torqueLabel && (
                                      <span className={cn("rounded-full border px-2 py-0.5", getTorqueTone(car.torque))}>
                                        {torqueLabel}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-col items-start gap-2 w-full md:max-w-[260px] lg:w-[220px] lg:items-end xl:w-auto">
                              <div className="grid w-full grid-cols-2 gap-2 lg:w-[220px]">
                                <div className={cn("rounded-xl border px-2 py-2 text-center", CARS_PANEL_BACKGROUND_SOFT_CLASS)}>
                                  <div className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">Livability</div>
                                  <div className={cn("text-lg font-semibold", livabilityTone)}>
                                    {car.livabilityGrade ?? "—"}
                                  </div>
                                </div>
                                <div className={cn("rounded-xl border px-2 py-2 text-center", CARS_PANEL_BACKGROUND_SOFT_CLASS)}>
                                  <div className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">Personal</div>
                                  <div className={cn("text-lg font-semibold", personalTone)}>{personalScore ?? "—"}</div>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.preventDefault()
                                  event.stopPropagation()
                                  compare.toggle(car.id)
                                }}
                                className={cn(
                                  "inline-flex w-full items-center justify-center gap-1 rounded-full border px-3 py-1 text-xs lg:w-[220px]",
                                  isCompared
                                    ? "border-[hsl(var(--magenta))] text-[hsl(var(--magenta))]"
                                    : "border-white/10 text-muted-foreground hover:text-foreground"
                                )}
                              >
                                <Scale className="h-3 w-3" />
                                {isCompared ? "Compared" : "Compare"}
                              </button>
                            </div>
                          </div>
                        </div>
                      </Link>
                    )
                  })}
                  {!showSkeleton && showBrandBrowse && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {brandBrowse.map((entry) => (
                        <Link
                          key={entry.brand.id}
                          href={`/cars/brands/${entry.brand.id}`}
                          className={cn(
                            "rounded-3xl p-5 transition hover:border-white/25 hover:shadow-[0_22px_42px_rgba(0,0,0,0.5)]",
                            CARS_PANEL_BACKGROUND_CLASS
                          )}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-black/80 text-xs font-semibold text-muted-foreground">
                                {entry.brand.logoUrl ? (
                                  <img
                                    src={entry.brand.logoUrl}
                                    alt={`${entry.brand.name} logo`}
                                    className="h-6 w-6 object-contain"
                                  />
                                ) : (
                                  entry.brand.name.slice(0, 1)
                                )}
                              </div>
                              <div>
                                <div className="text-sm font-semibold text-foreground">{entry.brand.name}</div>
                                <div className="text-xs text-muted-foreground">{entry.count} cars</div>
                              </div>
                            </div>
                            <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                              Browse
                            </span>
                          </div>
                          {entry.topCars.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                              {entry.topCars.map((car) => (
                                <span
                                  key={car.id}
                                  className="rounded-full border border-white/10 bg-white/[0.06] px-2 py-0.5 backdrop-blur-sm"
                                >
                                  {[car.model, car.trim].filter(Boolean).join(" ")}
                                </span>
                              ))}
                            </div>
                          )}
                        </Link>
                      ))}
                    </div>
                  )}
                  {!showSkeleton && !showBrandBrowse && inventoryCars.length === 0 && (
                    <div className="rounded-2xl border border-dashed border-white/10 p-4 text-sm text-muted-foreground">
                      {hasSearch ? "No cars match the current filters." : "No ranked cars yet."}
                    </div>
                  )}
                  {!showSkeleton && showBrandBrowse && brandBrowse.length === 0 && (
                    <div className="rounded-2xl border border-dashed border-white/10 p-4 text-sm text-muted-foreground">
                      No brands yet.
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

          <div className="space-y-6">
            <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Compare</div>
                    <div className="text-lg font-semibold">Tray</div>
                  </div>
                  {canOpenCompare ? (
                    <Button variant="ghost" size="sm" asChild className={cn("border", CARS_CONTROL_SURFACE_CLASS)}>
                      <Link href={compareHref}>Open</Link>
                    </Button>
                  ) : (
                    <Button variant="ghost" size="sm" className={cn("border", CARS_CONTROL_SURFACE_CLASS)} disabled>
                      Open
                    </Button>
                  )}
                </div>
                <div className="space-y-2">
                  {compareCars.length === 0 && (
                    <div className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-muted-foreground">
                      Add cars to compare.
                    </div>
                  )}
                  {compareCars.map((car) => {
                    const brand = getBrandById(car.brandId, brands)
                    return (
                      <div key={car.id} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 backdrop-blur-sm">
                          <div>
                            <div className="text-sm font-semibold text-foreground">
                              {[brand?.name, car.model].filter(Boolean).join(" ")}
                            </div>
                            {car.trim && (
                              <div className="text-xs text-muted-foreground">{car.trim}</div>
                            )}
                          </div>
                        <button
                          type="button"
                          onClick={() => compare.remove(car.id)}
                          className="rounded-full border border-white/10 p-1 text-muted-foreground hover:text-foreground"
                          aria-label="Remove from compare"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    )
                  })}
                </div>
                <div className="text-xs text-muted-foreground">
                  Pick 2-4 cars to compare specs and Personal ratings.
                </div>
              </CardContent>
            </Card>

            <Card className={cn("hidden lg:block", CARS_PANEL_BACKGROUND_CLASS)}>
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Brands</div>
                    <div className="text-lg font-semibold">Index</div>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {isLoading ? "Loading..." : `${brands.length} brands`}
                  </div>
                </div>
                <div className="space-y-2">
                  {brandStats.map((brand) => (
                    <Link
                      key={brand.id}
                      href={`/cars/brands/${brand.id}`}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-sm text-foreground transition-colors hover:border-white/30 backdrop-blur-sm"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/80 text-xs font-semibold text-muted-foreground">
                          {brand.name.slice(0, 1)}
                        </div>
                        <span className="font-medium">{brand.name}</span>
                      </div>
                      <span className="text-xs text-muted-foreground">{brand.count}</span>
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {filtersOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
            onClick={() => setFiltersOpen(false)}
          />
          <div className={cn("fixed inset-x-0 bottom-0 z-50 max-h-[80vh] overflow-y-auto rounded-t-3xl border p-5", CARS_OVERLAY_SURFACE_CLASS)}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Browse</div>
                <div className="text-lg font-semibold">Filters</div>
              </div>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="rounded-full border border-white/10 p-2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-6">
              <div className="space-y-2">
                <div className="text-[11px] uppercase tracking-[0.3em] text-muted-foreground">Browse</div>
                <div className="flex flex-wrap gap-2">
                  {(["top", "all", "brands"] as const).map((mode) => {
                    const isActive = homeMode === mode
                    const label = mode === "top" ? "Top" : mode === "all" ? "All" : "Brands"
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setHomeMode(mode)}
                        disabled={browseDisabled}
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                          isActive
                            ? "border-[hsl(var(--magenta))] text-[hsl(var(--magenta))] bg-white/5"
                            : "border-white/10 text-muted-foreground hover:text-foreground",
                          browseDisabled && "opacity-50 cursor-not-allowed"
                        )}
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div className="space-y-2">
                <div className="text-[11px] uppercase tracking-[0.3em] text-muted-foreground">Quick filters</div>
                <div className="flex flex-wrap gap-2">
                  {QUICK_FILTERS.map((filter) => {
                    const isActive = activeFilters.includes(filter.id)
                    return (
                      <button
                        key={filter.id}
                        type="button"
                        onClick={() => toggleFilter(filter.id)}
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                          isActive
                            ? "border-[hsl(var(--magenta))] text-[hsl(var(--magenta))] bg-white/5"
                            : "border-white/10 text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {filter.label}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {isLoading
                    ? "Loading..."
                    : hasSearch
                      ? `${filteredCars.length} results`
                      : homeMode === "brands"
                        ? `${brandBrowse.length} brands`
                        : homeMode === "all"
                          ? `${cars.length} cars`
                          : `${topRankedCars.length} ranked`}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={cn("border", CARS_CONTROL_SURFACE_CLASS)}
                  onClick={clearFilters}
                >
                  Clear
                </Button>
              </div>
            </div>
          </div>
        </>
      )}

      {compareCars.length > 0 && (
        <div className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-40 sm:hidden">
          <div className={cn("flex items-center justify-between rounded-2xl border px-4 py-3", CARS_OVERLAY_SURFACE_CLASS)}>
            <div>
              <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Compare</div>
              <div className="text-sm font-semibold">{compareCars.length} cars selected</div>
            </div>
            <Button variant="ghost" size="sm" asChild className={cn("border", CARS_CONTROL_SURFACE_CLASS)}>
              <Link href={compareHref}>Open</Link>
            </Button>
          </div>
        </div>
      )}
    </main>
  )
}
