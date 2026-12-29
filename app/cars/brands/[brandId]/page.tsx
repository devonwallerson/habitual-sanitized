"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ChevronLeft, Filter, Search } from "lucide-react"
import { useParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  readCarsBrandBrowseState,
  writeCarsBrandBrowseState,
  writeCarsDetailBackContext,
} from "@/lib/cars-navigation"
import {
  CARS_CONTROL_SURFACE_CLASS,
  CARS_INPUT_SURFACE_CLASS,
  CARS_PAGE_BACKGROUND_CLASS,
  CARS_PANEL_BACKGROUND_CLASS,
  CARS_PANEL_BACKGROUND_SOFT_CLASS,
} from "@/lib/cars-ui"
import { cn } from "@/lib/utils"
import { updateCarBrand } from "@/app/actions/cars"
import { useCarsData } from "@/lib/use-cars-data"
import { useCompareCars } from "@/lib/use-compare-cars"
import { APP_BRAND } from "@/lib/brand"
import {
  getPersonalAverage,
  getPersonalTone,
  formatSegmentFromCar,
  formatMpg,
  formatPowertrain,
  formatDrivetrain,
  getBrandById,
  getPersonalScore,
  getDrivetrainTone,
  getLivabilityTone,
  getMpgTone,
  getPowertrainTone,
  getTierLabel,
  getYearRangeLabel,
  getZeroToSixtyTone,
  type Car as CarType,
} from "@/lib/cars-mock"

const BRAND_FILTERS = [
  { id: "luxury", label: "Luxury", predicate: (car: CarType) => car.luxuryFlag },
  { id: "premium", label: "Premium", predicate: (car: CarType) => car.premiumFlag },
  { id: "base", label: "Base", predicate: (car: CarType) => !car.luxuryFlag && !car.premiumFlag },
  { id: "sporty", label: "Sporty", predicate: (car: CarType) => car.sportyFlag },
  { id: "ev", label: "EV", predicate: (car: CarType) => car.powertrain === "ev" },
  { id: "hybrid", label: "Hybrid", predicate: (car: CarType) => car.powertrain === "hybrid" },
]

export default function BrandDetailPage() {
  const params = useParams()
  const brandId = typeof params.brandId === "string" ? params.brandId : ""
  const { cars, brands, isLoading, error, refresh } = useCarsData()
  const compare = useCompareCars()
  const brand = getBrandById(brandId, brands)
  const [searchTerm, setSearchTerm] = useState("")
  const [activeFilters, setActiveFilters] = useState<string[]>([])
  const [brandName, setBrandName] = useState("")
  const [brandLogoUrl, setBrandLogoUrl] = useState("")
  const [brandSaveError, setBrandSaveError] = useState<string | null>(null)
  const [brandSaved, setBrandSaved] = useState(false)
  const [isSavingBrand, setIsSavingBrand] = useState(false)
  const [restoredBrowseBrandId, setRestoredBrowseBrandId] = useState<string | null>(null)

  useEffect(() => {
    if (!brand) return
    setBrandName(brand.name)
    setBrandLogoUrl(brand.logoUrl ?? "")
    setBrandSaved(false)
    setBrandSaveError(null)
  }, [brand])

  useEffect(() => {
    const stored = readCarsBrandBrowseState()
    if (stored?.brandId === brandId) {
      setSearchTerm(stored.searchTerm)
      setActiveFilters(stored.activeFilters)
    } else {
      setSearchTerm("")
      setActiveFilters([])
    }
    setRestoredBrowseBrandId(brandId)
  }, [brandId])

  useEffect(() => {
    if (!brandId || restoredBrowseBrandId !== brandId) return
    writeCarsBrandBrowseState({ brandId, searchTerm, activeFilters })
  }, [activeFilters, brandId, restoredBrowseBrandId, searchTerm])

  const brandCars = useMemo(() => cars.filter((car) => car.brandId === brandId), [cars, brandId])

  const filteredCars = useMemo(() => {
    const needle = searchTerm.trim().toLowerCase()
    return brandCars.filter((car) => {
      if (needle) {
        const haystack = [car.model, car.trim, car.generation, car.notes]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
        if (!haystack.includes(needle)) return false
      }

      if (activeFilters.length > 0) {
        for (const filter of BRAND_FILTERS) {
          if (activeFilters.includes(filter.id) && !filter.predicate(car)) return false
        }
      }

      return true
    })
  }, [activeFilters, brandCars, searchTerm])

  const avgPersonal = useMemo(() => {
    const scores = brandCars
      .map((car) => getPersonalScore(car.ratings))
      .filter((score): score is number => typeof score === "number")
    if (scores.length === 0) return null
    const total = scores.reduce((sum, score) => sum + score, 0)
    return Math.round(total / scores.length)
  }, [brandCars])

  const toggleFilter = (id: string) => {
    setActiveFilters((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  const handleBrandSave = async () => {
    if (!brand) return
    const nextName = brandName.trim()
    if (!nextName) {
      setBrandSaveError("Brand name is required.")
      return
    }
    setBrandSaveError(null)
    setBrandSaved(false)
    setIsSavingBrand(true)
    try {
      await updateCarBrand({
        id: brand.id,
        name: nextName,
        logoUrl: brandLogoUrl.trim() || null,
      })
      await refresh()
      setBrandSaved(true)
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to update brand"
      setBrandSaveError(message)
    } finally {
      setIsSavingBrand(false)
    }
  }

  if (!brand) {
    if (isLoading && brands.length === 0) {
      return (
        <main className={cn("min-h-[100svh] overscroll-none", CARS_PAGE_BACKGROUND_CLASS)}>
          <div className="container mx-auto px-4 sm:px-6 py-10">
            <div className="flex items-center gap-3">
              <Button variant="ghost" size="icon" asChild className="h-10 w-10 rounded-full border border-white/10">
                <Link href="/cars">
                  <ChevronLeft className="h-5 w-5" />
                </Link>
              </Button>
              <div>
                <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{APP_BRAND.name}</div>
                <h1 className="text-xl font-semibold">Loading brand...</h1>
              </div>
            </div>
          </div>
        </main>
      )
    }
    return (
      <main className={cn("min-h-[100svh] overscroll-none", CARS_PAGE_BACKGROUND_CLASS)}>
        <div className="container mx-auto px-4 sm:px-6 py-10">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" asChild className="h-10 w-10 rounded-full border border-white/10">
              <Link href="/cars">
                <ChevronLeft className="h-5 w-5" />
              </Link>
            </Button>
            <div>
              <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{APP_BRAND.name}</div>
              <h1 className="text-xl font-semibold">Brand not found</h1>
            </div>
          </div>
        </div>
      </main>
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
            <h1 className="text-xl sm:text-2xl font-semibold">{brand.name}</h1>
          </div>
          <div className="text-xs text-muted-foreground">
            {isLoading ? "Loading..." : `${brandCars.length} cars`}
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.7fr_1fr]">
          <div className="space-y-6">
            <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Brand summary</div>
                    <div className="text-lg font-semibold">Stats</div>
                  </div>
                  <div className="text-sm text-muted-foreground">Avg Personal {avgPersonal ?? "NA"}</div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className={cn("rounded-xl border p-3", CARS_PANEL_BACKGROUND_SOFT_CLASS)}>
                    <div className="text-xs text-muted-foreground">Cars</div>
                    <div className="text-lg font-semibold">{brandCars.length}</div>
                  </div>
                  <div className={cn("rounded-xl border p-3", CARS_PANEL_BACKGROUND_SOFT_CLASS)}>
                    <div className="text-xs text-muted-foreground">Luxury</div>
                    <div className="text-lg font-semibold">
                      {brandCars.filter((car) => car.luxuryFlag).length}
                    </div>
                  </div>
                  <div className={cn("rounded-xl border p-3", CARS_PANEL_BACKGROUND_SOFT_CLASS)}>
                    <div className="text-xs text-muted-foreground">Sporty</div>
                    <div className="text-lg font-semibold">
                      {brandCars.filter((car) => car.sportyFlag).length}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="sticky top-2 z-30 sm:static">
              <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
                <CardContent className="p-4 sm:p-6 space-y-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="relative w-full lg:max-w-[420px]">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={searchTerm}
                        onChange={(event) => setSearchTerm(event.target.value)}
                        placeholder={`Search ${brand.name} trims...`}
                        className={cn("h-9 pl-9", CARS_INPUT_SURFACE_CLASS)}
                      />
                    </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Filter className="h-4 w-4 text-[hsl(var(--magenta))]" />
                  {isLoading ? "Loading..." : `${filteredCars.length} visible`}
                </div>
              </div>
                  <div className="flex flex-wrap gap-2">
                    {BRAND_FILTERS.map((filter) => {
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
          </div>

          <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
            <CardContent className="p-4 sm:p-6 space-y-4">
              <div>
                <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">About</div>
                <div className="text-lg font-semibold">Brand profile</div>
              </div>
              <div className={cn("rounded-2xl border p-4 space-y-4", CARS_PANEL_BACKGROUND_SOFT_CLASS)}>
                <div className="flex items-center gap-3">
                  <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-black/80 text-xs font-semibold text-muted-foreground">
                    {brandLogoUrl ? (
                      <img src={brandLogoUrl} alt={`${brandName} logo`} className="h-10 w-10 object-contain" />
                    ) : (
                      brandName.slice(0, 1) || brand.name.slice(0, 1)
                    )}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-foreground">Logo preview</div>
                    <div className="text-xs text-muted-foreground">Square PNG with transparent background works best.</div>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="brand-name">Brand name</Label>
                  <Input
                    id="brand-name"
                    value={brandName}
                    onChange={(event) => {
                      setBrandName(event.target.value)
                      setBrandSaved(false)
                    }}
                    className={cn("h-9", CARS_INPUT_SURFACE_CLASS)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="brand-logo-url">Brand logo URL</Label>
                  <Input
                    id="brand-logo-url"
                    value={brandLogoUrl}
                    onChange={(event) => {
                      setBrandLogoUrl(event.target.value)
                      setBrandSaved(false)
                    }}
                    className={cn("h-9", CARS_INPUT_SURFACE_CLASS)}
                    placeholder="https://..."
                  />
                </div>
                {brandSaveError && (
                  <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                    {brandSaveError}
                  </div>
                )}
                {brandSaved && !brandSaveError && (
                  <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200">
                    Brand updated.
                  </div>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleBrandSave}
                  disabled={isSavingBrand}
                  className={cn("border", CARS_CONTROL_SURFACE_CLASS)}
                >
                  {isSavingBrand ? "Saving..." : "Save brand"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
          <CardContent className="p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Lineup</div>
                <div className="text-lg font-semibold">Cars</div>
              </div>
              <div className="text-xs text-muted-foreground">Showing {filteredCars.length}</div>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {filteredCars.map((car) => {
                const personalAverage = getPersonalAverage(car.ratings)
                const personalScore = getPersonalScore(car.ratings)
                const personalTone = getPersonalTone(personalAverage)
                const livabilityTone = getLivabilityTone(car.livabilityGrade)
                const tier = getTierLabel(car)
                const isCompared = compare.isSelected(car.id)
                return (
                  <Link
                    key={car.id}
                    href={`/cars/${car.id}`}
                    onClick={() => writeCarsDetailBackContext({ type: "brand", brandId })}
                    className={cn("group overflow-hidden rounded-3xl border p-4 transition-colors hover:border-white/30", CARS_PANEL_BACKGROUND_CLASS)}
                  >
                    <div className="grid gap-4 sm:grid-cols-[168px_minmax(0,1fr)]">
                      <div className="relative aspect-[16/9] overflow-hidden rounded-2xl border border-white/10 bg-black/70">
                        {car.photoUrl ? (
                          <img src={car.photoUrl} alt={`${brand.name} ${car.model}`} className="h-full w-full object-cover" loading="lazy" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[10px] uppercase tracking-[0.28em] text-muted-foreground">
                            Photo
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-foreground">
                              {[getYearRangeLabel(car), car.model, car.trim].filter(Boolean).join(" ")}
                            </div>
                            <div className="text-xs text-muted-foreground">{formatSegmentFromCar(car)}</div>
                          </div>
                          <div className="grid shrink-0 grid-cols-2 gap-2 sm:self-start">
                            <div className={cn("rounded-xl border px-2 py-2 text-center", CARS_PANEL_BACKGROUND_SOFT_CLASS)}>
                              <div className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Personal</div>
                              <div className={cn("text-sm font-semibold", personalTone)}>{personalScore ?? "—"}</div>
                            </div>
                            <div className={cn("rounded-xl border px-2 py-2 text-center", CARS_PANEL_BACKGROUND_SOFT_CLASS)}>
                              <div className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Livability</div>
                              <div className={cn("text-sm font-semibold", livabilityTone)}>{car.livabilityGrade ?? "—"}</div>
                            </div>
                          </div>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="rounded-full border border-white/10 px-2 py-0.5 text-muted-foreground">{tier}</span>
                          <span className={cn("rounded-full border px-2 py-0.5", getPowertrainTone(car.powertrain))}>
                            {formatPowertrain(car.powertrain)}
                          </span>
                          <span className={cn("rounded-full border px-2 py-0.5", getDrivetrainTone(car.drivetrain))}>
                            {formatDrivetrain(car.drivetrain)}
                          </span>
                          <span className={cn("rounded-full border px-2 py-0.5", getZeroToSixtyTone(car.zeroToSixty))}>
                            {typeof car.zeroToSixty === "number" ? `${car.zeroToSixty}s` : "NA"}
                          </span>
                          <span className={cn("rounded-full border px-2 py-0.5", getMpgTone(car.mpgCombined))}>
                            {formatMpg(car.mpgCombined)}
                          </span>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.preventDefault()
                              event.stopPropagation()
                              compare.toggle(car.id)
                            }}
                            className={cn(
                              "ml-auto inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs",
                              isCompared
                                ? "border-[hsl(var(--magenta))] text-[hsl(var(--magenta))]"
                                : "border-white/10 text-muted-foreground hover:text-foreground"
                            )}
                          >
                            {isCompared ? "Compared" : "Compare"}
                          </button>
                        </div>
                      </div>
                    </div>
                  </Link>
                )
              })}
              {filteredCars.length === 0 && (
                <div className="rounded-2xl border border-dashed border-white/10 p-4 text-sm text-muted-foreground">
                  No cars match the current filters.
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
