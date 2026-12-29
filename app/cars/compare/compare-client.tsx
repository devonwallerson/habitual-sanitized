"use client"

import Link from "next/link"
import { Fragment, useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { ChevronLeft, RotateCcw, Timer, X, Zap } from "lucide-react"
import { updateCar } from "@/app/actions/cars"
import { StarRating } from "@/components/star-rating"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { useCarListsData } from "@/lib/use-car-lists-data"
import { useCarsData } from "@/lib/use-cars-data"
import { useCompareCars } from "@/lib/use-compare-cars"
import { writeCarsDetailBackContext } from "@/lib/cars-navigation"
import { APP_BRAND } from "@/lib/brand"
import {
  CARS_CONTROL_SURFACE_CLASS,
  CARS_PAGE_BACKGROUND_CLASS,
  CARS_PANEL_BACKGROUND_CLASS,
} from "@/lib/cars-ui"
import { cn } from "@/lib/utils"
import {
  formatBodyStyle,
  formatDrivetrain,
  formatEngineCylinders,
  formatEngineDisplacement,
  formatEngineSummary,
  formatHorsepower,
  formatMpg,
  formatPowertrain,
  formatSegmentFromCar,
  formatSizeClass,
  formatTorque,
  getBrandById,
  getCylindersTone,
  getPersonalAverage,
  getPersonalScore,
  getPersonalTone,
  getDisplacementTone,
  getDrivetrainTone,
  getHorsepowerTone,
  getLivabilityTone,
  getMpgTone,
  getPowertrainTone,
  getTorqueTone,
  getYearRangeLabel,
  getZeroToSixtyTone,
  type Car as CarType,
} from "@/lib/cars-mock"

type RatingKey = keyof CarType["ratings"]
type CompareSection = "overview" | "specs" | "personal"
type ComparePreset = "all" | "top" | "fast" | "efficient"
type CompareDirection = "higher" | "lower"

type CompareMatrixCell = {
  label: string
  tone?: string
  numericValue?: number | null
}

type CompareMatrixRow = {
  key: string
  section: CompareSection
  label: string
  values: CompareMatrixCell[]
  better?: CompareDirection | null
  kind?: "rating"
  ratingKey?: RatingKey
}

const MAX_FOCUS_CARS = 4
const SOURCE_TABLE_MIN_WIDTH = 1040
const DEEP_COMPARE_LABEL_WIDTH_PX = 128
const DEEP_COMPARE_COLUMN_MIN_WIDTH_PX = 220
const SECTION_LABELS: Record<CompareSection, string> = {
  overview: "Overview",
  specs: "Specs",
  personal: "Personal",
}
const LIVABILITY_RANK: Record<string, number> = {
  "A+": 13,
  A: 12,
  "A-": 11,
  "B+": 10,
  B: 9,
  "B-": 8,
  "C+": 7,
  C: 6,
  "C-": 5,
  "D+": 4,
  D: 3,
  "D-": 2,
  F: 1,
}
const STICKY_LEFT_CLASS = "sticky left-0 z-10 bg-[#090b0d]/96 supports-[backdrop-filter]:bg-[#090b0d]/82 backdrop-blur"
const STICKY_HEADER_CLASS = "sticky top-0 z-20 bg-[#0d1014]/96 supports-[backdrop-filter]:bg-[#0d1014]/82 backdrop-blur"
const DATA_CELL_CLASS = "border-b border-white/6 px-2 py-2 align-top text-sm sm:px-3 sm:py-3"
const LABEL_CELL_CLASS = `${STICKY_LEFT_CLASS} ${DATA_CELL_CLASS} w-[128px] min-w-[128px] text-left text-[9px] uppercase leading-tight tracking-[0.2em] text-white/40 sm:text-[10px] sm:tracking-[0.24em] sm:text-white/44`

const RATING_ROWS: Array<{ key: RatingKey; label: string }> = [
  { key: "reliability", label: "Reliability" },
  { key: "looksPresence", label: "Looks + Presence" },
  { key: "performance", label: "Performance" },
  { key: "fuelEconomy", label: "Fuel Economy" },
  { key: "interiorTech", label: "Interior + Tech" },
  { key: "drivingDynamics", label: "Driving Dynamics" },
  { key: "cityAdaptability", label: "City Adaptability" },
  { key: "practicality", label: "Practicality" },
]

const valueOrDash = (value: string | null | undefined) => value ?? "NA"

const getLivabilityRank = (grade: CarType["livabilityGrade"] | null | undefined) => (grade ? LIVABILITY_RANK[grade] ?? null : null)

const getPresetOrder = (cars: CarType[], preset: ComparePreset) => {
  const ordered = [...cars]
  if (preset === "top") {
    return ordered.sort((left, right) => {
      const scoreDiff = (getPersonalScore(right.ratings) ?? -1) - (getPersonalScore(left.ratings) ?? -1)
      if (scoreDiff !== 0) return scoreDiff
      return (getLivabilityRank(right.livabilityGrade) ?? -1) - (getLivabilityRank(left.livabilityGrade) ?? -1)
    })
  }
  if (preset === "fast") {
    return ordered.sort((left, right) => {
      const zeroToSixtyDiff = (left.zeroToSixty ?? 999) - (right.zeroToSixty ?? 999)
      if (zeroToSixtyDiff !== 0) return zeroToSixtyDiff
      return (right.horsepower ?? -1) - (left.horsepower ?? -1)
    })
  }
  if (preset === "efficient") {
    return ordered.sort((left, right) => {
      const mpgDiff = (right.mpgCombined ?? -1) - (left.mpgCombined ?? -1)
      if (mpgDiff !== 0) return mpgDiff
      return (right.mpgCity ?? -1) - (left.mpgCity ?? -1)
    })
  }
  return ordered
}

const getPresetFocusIds = (cars: CarType[], preset: ComparePreset) =>
  getPresetOrder(cars, preset)
    .slice(0, Math.min(MAX_FOCUS_CARS, cars.length))
    .map((car) => car.id)

const formatBoolean = (value: boolean | null | undefined) => {
  if (value == null) return "NA"
  return value ? "Yes" : "No"
}

const buildDeepCompareRows = (cars: CarType[]): CompareMatrixRow[] => {
  const row = ({
    key,
    section,
    label,
    better = null,
    getLabel,
    getTone,
    getNumericValue,
  }: {
    key: string
    section: CompareSection
    label: string
    better?: CompareDirection | null
    getLabel: (car: CarType) => string
    getTone?: (car: CarType) => string | undefined
    getNumericValue?: (car: CarType) => number | null
  }): CompareMatrixRow => ({
    key,
    section,
    label,
    better,
    values: cars.map((car) => ({
      label: getLabel(car),
      tone: getTone?.(car),
      numericValue: getNumericValue ? getNumericValue(car) : undefined,
    })),
  })

  return [
    row({ key: "yearRange", section: "overview", label: "Year range", getLabel: (car) => getYearRangeLabel(car) }),
    row({ key: "generation", section: "overview", label: "Generation", getLabel: (car) => car.generation ?? "NA" }),
    row({ key: "segment", section: "overview", label: "Segment", getLabel: (car) => formatSegmentFromCar(car) }),
    row({ key: "bodyStyle", section: "overview", label: "Body style", getLabel: (car) => formatBodyStyle(car.bodyStyle) }),
    row({ key: "sizeClass", section: "overview", label: "Size class", getLabel: (car) => formatSizeClass(car.sizeClass) }),
    row({
      key: "powertrain",
      section: "overview",
      label: "Powertrain",
      getLabel: (car) => formatPowertrain(car.powertrain),
      getTone: (car) => getPowertrainTone(car.powertrain),
    }),
    row({
      key: "drivetrain",
      section: "overview",
      label: "Drivetrain",
      getLabel: (car) => formatDrivetrain(car.drivetrain),
      getTone: (car) => getDrivetrainTone(car.drivetrain),
    }),
    row({ key: "current", section: "overview", label: "Current", getLabel: (car) => formatBoolean(car.isCurrent) }),
    row({ key: "engine", section: "specs", label: "Engine", getLabel: (car) => formatEngineSummary(car) }),
    row({
      key: "displacement",
      section: "specs",
      label: "Displacement",
      getLabel: (car) => valueOrDash(formatEngineDisplacement(car.engineDisplacement)),
      getTone: (car) => getDisplacementTone(car.engineDisplacement),
    }),
    row({
      key: "cylinders",
      section: "specs",
      label: "Cylinders",
      getLabel: (car) => valueOrDash(formatEngineCylinders(car.engineCylinders)),
      getTone: (car) => getCylindersTone(car.engineCylinders),
    }),
    row({
      key: "horsepower",
      section: "specs",
      label: "Horsepower",
      better: "higher",
      getLabel: (car) => valueOrDash(formatHorsepower(car.horsepower)),
      getTone: (car) => getHorsepowerTone(car.horsepower),
      getNumericValue: (car) => car.horsepower ?? null,
    }),
    row({
      key: "torque",
      section: "specs",
      label: "Torque",
      better: "higher",
      getLabel: (car) => valueOrDash(formatTorque(car.torque)),
      getTone: (car) => getTorqueTone(car.torque),
      getNumericValue: (car) => car.torque ?? null,
    }),
    row({
      key: "zeroToSixty",
      section: "specs",
      label: "0-60",
      better: "lower",
      getLabel: (car) => (typeof car.zeroToSixty === "number" ? `${car.zeroToSixty}s` : "NA"),
      getTone: (car) => getZeroToSixtyTone(car.zeroToSixty),
      getNumericValue: (car) => car.zeroToSixty ?? null,
    }),
    row({
      key: "mpgCity",
      section: "specs",
      label: "MPG city",
      better: "higher",
      getLabel: (car) => formatMpg(car.mpgCity),
      getTone: (car) => getMpgTone(car.mpgCity),
      getNumericValue: (car) => car.mpgCity ?? null,
    }),
    row({
      key: "mpgHighway",
      section: "specs",
      label: "MPG highway",
      better: "higher",
      getLabel: (car) => formatMpg(car.mpgHighway),
      getTone: (car) => getMpgTone(car.mpgHighway),
      getNumericValue: (car) => car.mpgHighway ?? null,
    }),
    row({
      key: "mpgCombined",
      section: "specs",
      label: "MPG combined",
      better: "higher",
      getLabel: (car) => formatMpg(car.mpgCombined),
      getTone: (car) => getMpgTone(car.mpgCombined),
      getNumericValue: (car) => car.mpgCombined ?? null,
    }),
    row({ key: "turbocharged", section: "specs", label: "Turbo", getLabel: (car) => formatBoolean(car.turbocharged ?? null) }),
    row({ key: "supercharged", section: "specs", label: "Supercharged", getLabel: (car) => formatBoolean(car.supercharged ?? null) }),
    row({
      key: "value",
      section: "specs",
      label: "Value",
      better: "higher",
      getLabel: (car) => (car.valueUnder40kUnder40kMiles ? "Yes" : "No"),
      getNumericValue: (car) => (car.valueUnder40kUnder40kMiles ? 1 : 0),
      getTone: (car) =>
        car.valueUnder40kUnder40kMiles
          ? "text-emerald-300 border-emerald-300/30 bg-emerald-300/10"
          : "text-white/48 border-white/10 bg-white/[0.03]",
    }),
    row({
      key: "personalScore",
      section: "personal",
      label: "Personal score",
      better: "higher",
      getLabel: (car) => String(getPersonalScore(car.ratings) ?? "NA"),
      getTone: (car) => getPersonalTone(getPersonalAverage(car.ratings)),
      getNumericValue: (car) => getPersonalScore(car.ratings),
    }),
    row({
      key: "livability",
      section: "personal",
      label: "Livability",
      better: "higher",
      getLabel: (car) => car.livabilityGrade ?? "NA",
      getTone: (car) => getLivabilityTone(car.livabilityGrade),
      getNumericValue: (car) => getLivabilityRank(car.livabilityGrade),
    }),
    ...RATING_ROWS.map(
      ({ key, label }) =>
        ({
          key: `rating-${key}`,
          section: "personal",
          label,
          better: "higher",
          kind: "rating",
          ratingKey: key,
          values: cars.map((car) => {
            const value = typeof car.ratings[key] === "number" ? car.ratings[key] ?? null : null
            return {
              label: value === null ? "NA" : value.toFixed(1),
              numericValue: value,
            }
          }),
        }) satisfies CompareMatrixRow
    ),
  ]
}

const getComparableValues = (row: CompareMatrixRow) =>
  row.values
    .map((cell) => (typeof cell.numericValue === "number" ? cell.numericValue : null))
    .filter((value): value is number => Number.isFinite(value))

const isBestValue = (row: CompareMatrixRow, cell: CompareMatrixCell) => {
  if (!row.better || typeof cell.numericValue !== "number") return false
  const values = getComparableValues(row)
  if (values.length < 2) return false
  if (new Set(values.map((value) => value.toFixed(2))).size < 2) return false
  const target = row.better === "higher" ? Math.max(...values) : Math.min(...values)
  return cell.numericValue === target
}

const getCellToneClass = (tone?: string) => {
  if (!tone) return "text-white/72 border-white/10 bg-white/[0.03]"
  if (tone.includes("border") || tone.includes("bg")) return tone
  return `${tone} border-white/10 bg-white/[0.03]`
}

export function CompareClient() {
  const searchParams = useSearchParams()
  const { cars, brands, isLoading } = useCarsData()
  const compare = useCompareCars()
  const listId = searchParams.get("listId")?.trim() ?? ""
  const { lists, isLoading: isListLoading, error: listError } = useCarListsData(Boolean(listId))
  const idsParam = searchParams.get("ids")
  const parsedIds = idsParam
    ? idsParam
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean)
    : []

  const [focusIds, setFocusIds] = useState<string[]>([])
  const [carOverrides, setCarOverrides] = useState<Record<string, CarType>>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const [savingRatingKey, setSavingRatingKey] = useState<string | null>(null)

  const activeList = listId ? lists.find((list) => list.id === listId) ?? null : null
  const isListDriven = Boolean(listId)
  const ids = parsedIds.length > 0 ? parsedIds : compare.ids
  const sourceCarsBase = useMemo(
    () =>
      isListDriven
        ? activeList?.items.map((item) => item.car) ?? []
        : ids.length > 0
          ? ids.map((id) => cars.find((car) => car.id === id)).filter((car): car is CarType => Boolean(car))
          : [],
    [activeList, cars, ids, isListDriven]
  )
  const sourceCars = useMemo(
    () => sourceCarsBase.map((car) => carOverrides[car.id] ?? car),
    [carOverrides, sourceCarsBase]
  )
  const focusCars = useMemo(
    () => focusIds.map((id) => sourceCars.find((car) => car.id === id)).filter((car): car is CarType => Boolean(car)),
    [focusIds, sourceCars]
  )
  const deepCompareRows = useMemo(() => buildDeepCompareRows(focusCars), [focusCars])
  const focusColumnCount = Math.max(focusCars.length, 1)
  const deepCompareMinWidth = DEEP_COMPARE_LABEL_WIDTH_PX + focusColumnCount * DEEP_COMPARE_COLUMN_MIN_WIDTH_PX
  const deepCompareColumnWidth = `calc((100% - ${DEEP_COMPARE_LABEL_WIDTH_PX}px) / ${focusColumnCount})`
  const deepCompareColumnStyle = {
    width: deepCompareColumnWidth,
    minWidth: deepCompareColumnWidth,
    maxWidth: deepCompareColumnWidth,
  }
  const isUrlDriven = parsedIds.length > 0
  const canEditSourceSelection = !isUrlDriven && !isListDriven
  const isReady = isListDriven ? !isListLoading : parsedIds.length > 0 || compare.isLoaded
  const missingList = isListDriven && !isListLoading && !activeList
  const showSourceMatrix = isListDriven || sourceCars.length > MAX_FOCUS_CARS
  const backHref = activeList ? `/cars/lists/${activeList.id}` : "/cars"
  const actionHref = activeList ? `/cars/lists/${activeList.id}` : "/cars"
  const actionLabel = activeList ? "Open list" : "Browse cars"
  const statusLabel = activeList
    ? `${activeList.name} · ${sourceCars.length} cars`
    : sourceCars.length > 0
      ? `${sourceCars.length} cars loaded`
      : isListDriven
        ? "Loading list"
        : "Select cars"
  const sourceIdKey = sourceCars.map((car) => car.id).join("|")

  useEffect(() => {
    setFocusIds((current) => {
      const next = current.filter((id) => sourceCars.some((car) => car.id === id)).slice(-MAX_FOCUS_CARS)
      if (next.length > 0) return next
      return getPresetFocusIds(sourceCars, sourceCars.length <= MAX_FOCUS_CARS ? "all" : "top")
    })
  }, [sourceCars, sourceIdKey])

  const handleFocusPreset = (preset: ComparePreset) => {
    setFocusIds(getPresetFocusIds(sourceCars, preset))
  }

  const handleToggleFocus = (carId: string) => {
    setFocusIds((current) => {
      if (current.includes(carId)) return current.filter((id) => id !== carId)
      return [...current, carId].slice(-MAX_FOCUS_CARS)
    })
  }

  const handleRemoveFromSource = (carId: string) => {
    compare.remove(carId)
    setFocusIds((current) => current.filter((id) => id !== carId))
  }

  const handleResetFocus = () => {
    setFocusIds(getPresetFocusIds(sourceCars, sourceCars.length <= MAX_FOCUS_CARS ? "all" : "top"))
  }

  const handleRatingChange = async (carId: string, key: RatingKey, next: number | null) => {
    const currentCar = sourceCars.find((car) => car.id === carId)
    if (!currentCar) return

    const previousCar = currentCar
    const updatedCar: CarType = {
      ...currentCar,
      ratings: {
        ...currentCar.ratings,
        [key]: next === null ? undefined : next,
      },
    }

    const saveKey = `${carId}:${key}`
    setSaveError(null)
    setSavingRatingKey(saveKey)
    setCarOverrides((current) => ({ ...current, [carId]: updatedCar }))

    try {
      const saved = await updateCar(updatedCar)
      setCarOverrides((current) => ({ ...current, [carId]: saved }))
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to save rating."
      setSaveError(message)
      setCarOverrides((current) => ({ ...current, [carId]: previousCar }))
    } finally {
      setSavingRatingKey(null)
    }
  }

  const handleOpenCar = (carId: string) => {
    if (activeList) {
      writeCarsDetailBackContext({ type: "list", listId: activeList.id })
      return
    }
    writeCarsDetailBackContext({ type: "home" })
  }

  const getCarHeading = (car: CarType) => {
    const brand = getBrandById(car.brandId, brands)
    return {
      brand: brand?.name ?? "Unknown",
      title: [car.model, car.trim].filter(Boolean).join(" "),
      meta: car.generation ? `${getYearRangeLabel(car)} · ${car.generation}` : getYearRangeLabel(car),
    }
  }

  return (
    <main className={cn("min-h-[100svh] overscroll-none", CARS_PAGE_BACKGROUND_CLASS)}>
      <div className="container mx-auto space-y-6 px-4 py-6 pb-[calc(env(safe-area-inset-bottom)+2.5rem)] sm:px-6 sm:py-8">
        <div className="flex items-center justify-between gap-3">
          <Button
            variant="ghost"
            size="icon"
            asChild
            className="group h-10 w-10 rounded-full border border-[hsl(var(--magenta))] bg-white/[0.08] text-[hsl(var(--magenta))] shadow-[0_0_10px_rgba(192,38,211,0.3)] backdrop-blur-md hover:bg-white/[0.12]"
          >
            <Link href={backHref}>
              <ChevronLeft className="h-5 w-5 drop-shadow-[0_0_6px_hsl(var(--magenta))] transition-transform duration-200 group-hover:-translate-x-0.5" />
            </Link>
          </Button>
          <div className="text-center">
            <div className="text-xs uppercase tracking-[0.3em] text-white/42">{APP_BRAND.name}</div>
            <h1 className="text-xl font-semibold sm:text-2xl">Compare</h1>
            <div className="text-xs text-white/42">{statusLabel}</div>
          </div>
          <Button variant="ghost" size="sm" asChild className={cn("border", CARS_CONTROL_SURFACE_CLASS)}>
            <Link href={actionHref}>{actionLabel}</Link>
          </Button>
        </div>

        {missingList ? (
          <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
            <CardContent className="space-y-3 p-6 text-center">
              <div className="text-sm text-white/58">List not found.</div>
              <Button asChild variant="ghost" size="sm" className={cn("border", CARS_CONTROL_SURFACE_CLASS)}>
                <Link href="/cars/lists">Back to lists</Link>
              </Button>
            </CardContent>
          </Card>
        ) : !isReady || isLoading ? (
          <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
            <CardContent className="space-y-2 p-6 text-center">
              <div className="text-sm text-white/58">Loading compare...</div>
            </CardContent>
          </Card>
        ) : sourceCars.length === 0 ? (
          <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
            <CardContent className="space-y-3 p-6 text-center">
              <div className="text-sm text-white/58">
                {activeList ? "No cars in this list yet." : "No cars selected."}
              </div>
              <Button asChild className="bg-[hsl(var(--magenta))] text-black hover:bg-[hsl(var(--magenta))]/90">
                <Link href={actionHref}>{activeList ? "Open list" : "Pick cars"}</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            {showSourceMatrix ? (
              <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
                <CardContent className="space-y-4 p-4 sm:p-6">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="space-y-1">
                      <div className="text-xs uppercase tracking-[0.3em] text-white/42">
                        {activeList ? activeList.listType : "Source"}
                      </div>
                      <div className="text-lg font-semibold">{activeList ? activeList.name : "Matrix"}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button type="button" variant="ghost" size="sm" onClick={() => handleFocusPreset("top")} className={cn("border", CARS_CONTROL_SURFACE_CLASS)}>
                        Top Personal
                      </Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => handleFocusPreset("fast")} className={cn("border", CARS_CONTROL_SURFACE_CLASS)}>
                        <Timer className="mr-1.5 h-3.5 w-3.5" />
                        Fastest
                      </Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => handleFocusPreset("efficient")} className={cn("border", CARS_CONTROL_SURFACE_CLASS)}>
                        <Zap className="mr-1.5 h-3.5 w-3.5" />
                        Efficient
                      </Button>
                      <Button type="button" variant="ghost" size="sm" onClick={handleResetFocus} className={cn("border", CARS_CONTROL_SURFACE_CLASS)}>
                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                        Reset
                      </Button>
                      {canEditSourceSelection ? (
                        <Button type="button" variant="ghost" size="sm" onClick={compare.clear} className={cn("border", CARS_CONTROL_SURFACE_CLASS)}>
                          Clear all
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  <div className="space-y-2 md:hidden">
                    {sourceCars.map((car) => {
                      const isFocused = focusIds.includes(car.id)
                      const heading = getCarHeading(car)
                      const personalScore = getPersonalScore(car.ratings)

                      return (
                        <div
                          key={`mobile-source-${car.id}`}
                          className={cn(
                            "rounded-[18px] border border-white/10 bg-black/25 p-3",
                            isFocused && "border-[hsl(var(--magenta))]/35 bg-[hsl(var(--magenta))]/[0.06]"
                          )}
                        >
                          <div className="flex items-start gap-3">
                            <div className="h-14 w-20 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-white/[0.04]">
                              {car.photoUrl ? (
                                <img src={car.photoUrl} alt={`${heading.brand} ${car.model}`} className="h-full w-full object-cover" />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-[9px] uppercase tracking-[0.18em] text-white/24">No photo</div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="text-[9px] uppercase tracking-[0.2em] text-white/40">{heading.brand}</div>
                              <Link
                                href={`/cars/${car.id}`}
                                onClick={() => handleOpenCar(car.id)}
                                className="block truncate text-sm font-semibold text-white hover:text-[hsl(var(--magenta))]"
                              >
                                {heading.title}
                              </Link>
                              <div className="truncate text-[11px] text-white/46">{heading.meta}</div>
                            </div>
                            {canEditSourceSelection ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => handleRemoveFromSource(car.id)}
                                className={cn("h-8 w-8 shrink-0 rounded-full border", CARS_CONTROL_SURFACE_CLASS)}
                                aria-label="Remove from compare source"
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            ) : null}
                          </div>

                          <div className="mt-3 grid grid-cols-4 gap-1.5 text-[10px]">
                            <div className="rounded-[11px] border border-white/10 bg-white/[0.03] px-2 py-1.5">
                              <div className="text-[8px] uppercase tracking-[0.18em] text-white/40">Personal</div>
                              <div className={cn("text-sm font-semibold", getPersonalTone(getPersonalAverage(car.ratings)))}>{personalScore ?? "NA"}</div>
                            </div>
                            <div className="rounded-[11px] border border-white/10 bg-white/[0.03] px-2 py-1.5">
                              <div className="text-[8px] uppercase tracking-[0.18em] text-white/40">Live</div>
                              <div className={cn("text-sm font-semibold", getLivabilityTone(car.livabilityGrade))}>{car.livabilityGrade ?? "NA"}</div>
                            </div>
                            <div className={cn("rounded-[11px] border px-2 py-1.5", getZeroToSixtyTone(car.zeroToSixty))}>
                              <div className="text-[8px] uppercase tracking-[0.18em] text-white/40">0-60</div>
                              <div className="text-sm font-semibold">{typeof car.zeroToSixty === "number" ? `${car.zeroToSixty}s` : "NA"}</div>
                            </div>
                            <div className={cn("rounded-[11px] border px-2 py-1.5", getMpgTone(car.mpgCombined))}>
                              <div className="text-[8px] uppercase tracking-[0.18em] text-white/40">MPG</div>
                              <div className="text-sm font-semibold">{formatMpg(car.mpgCombined)}</div>
                            </div>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2">
                            <div className="flex min-w-0 flex-wrap gap-1">
                              <span className={cn("inline-flex rounded-full border px-2 py-1 text-[10px] font-medium", getPowertrainTone(car.powertrain))}>
                                {formatPowertrain(car.powertrain)}
                              </span>
                              <span className={cn("inline-flex rounded-full border px-2 py-1 text-[10px] font-medium", getDrivetrainTone(car.drivetrain))}>
                                {formatDrivetrain(car.drivetrain)}
                              </span>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleToggleFocus(car.id)}
                              className={cn(
                                "h-8 rounded-full border px-3 text-[11px]",
                                isFocused
                                  ? "border-[hsl(var(--magenta))] bg-[hsl(var(--magenta))]/10 text-[hsl(var(--magenta))]"
                                  : CARS_CONTROL_SURFACE_CLASS
                              )}
                            >
                              {isFocused ? "Focused" : "Focus"}
                            </Button>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <div className="hidden overflow-x-auto md:block">
                    <table
                      className="mx-auto w-full border-separate border-spacing-0"
                      style={{ minWidth: `${SOURCE_TABLE_MIN_WIDTH}px` }}
                    >
                      <thead>
                        <tr>
                          <th className={cn(STICKY_HEADER_CLASS, STICKY_LEFT_CLASS, "w-[240px] min-w-[240px] border-b border-white/6 px-3 py-2 text-left text-[9px] uppercase tracking-[0.2em] text-white/40 sm:w-[280px] sm:min-w-[280px] sm:px-4 sm:py-3 sm:text-[10px] sm:tracking-[0.24em] sm:text-white/44")}>
                            Car
                          </th>
                          <th className={cn(STICKY_HEADER_CLASS, "border-b border-white/6 px-2 py-2 text-left text-[9px] uppercase tracking-[0.2em] text-white/40 sm:px-3 sm:py-3 sm:text-[10px] sm:tracking-[0.24em] sm:text-white/44")}>Personal</th>
                          <th className={cn(STICKY_HEADER_CLASS, "border-b border-white/6 px-2 py-2 text-left text-[9px] uppercase tracking-[0.2em] text-white/40 sm:px-3 sm:py-3 sm:text-[10px] sm:tracking-[0.24em] sm:text-white/44")}>Livability</th>
                          <th className={cn(STICKY_HEADER_CLASS, "border-b border-white/6 px-2 py-2 text-left text-[9px] uppercase tracking-[0.2em] text-white/40 sm:px-3 sm:py-3 sm:text-[10px] sm:tracking-[0.24em] sm:text-white/44")}>Year</th>
                          <th className={cn(STICKY_HEADER_CLASS, "border-b border-white/6 px-2 py-2 text-left text-[9px] uppercase tracking-[0.2em] text-white/40 sm:px-3 sm:py-3 sm:text-[10px] sm:tracking-[0.24em] sm:text-white/44")}>Segment</th>
                          <th className={cn(STICKY_HEADER_CLASS, "border-b border-white/6 px-2 py-2 text-left text-[9px] uppercase tracking-[0.2em] text-white/40 sm:px-3 sm:py-3 sm:text-[10px] sm:tracking-[0.24em] sm:text-white/44")}>Power</th>
                          <th className={cn(STICKY_HEADER_CLASS, "border-b border-white/6 px-2 py-2 text-left text-[9px] uppercase tracking-[0.2em] text-white/40 sm:px-3 sm:py-3 sm:text-[10px] sm:tracking-[0.24em] sm:text-white/44")}>Drive</th>
                          <th className={cn(STICKY_HEADER_CLASS, "border-b border-white/6 px-2 py-2 text-left text-[9px] uppercase tracking-[0.2em] text-white/40 sm:px-3 sm:py-3 sm:text-[10px] sm:tracking-[0.24em] sm:text-white/44")}>0-60</th>
                          <th className={cn(STICKY_HEADER_CLASS, "border-b border-white/6 px-2 py-2 text-left text-[9px] uppercase tracking-[0.2em] text-white/40 sm:px-3 sm:py-3 sm:text-[10px] sm:tracking-[0.24em] sm:text-white/44")}>MPG</th>
                          <th className={cn(STICKY_HEADER_CLASS, "border-b border-white/6 px-2 py-2 text-left text-[9px] uppercase tracking-[0.2em] text-white/40 sm:px-3 sm:py-3 sm:text-[10px] sm:tracking-[0.24em] sm:text-white/44")}>HP</th>
                          <th className={cn(STICKY_HEADER_CLASS, "border-b border-white/6 px-2 py-2 text-right text-[9px] uppercase tracking-[0.2em] text-white/40 sm:px-3 sm:py-3 sm:text-[10px] sm:tracking-[0.24em] sm:text-white/44")}>Focus</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sourceCars.map((car) => {
                          const brand = getBrandById(car.brandId, brands)
                          const isFocused = focusIds.includes(car.id)
                          const personalScore = getPersonalScore(car.ratings)
                          const personalTone = getPersonalTone(getPersonalAverage(car.ratings))

                          return (
                            <tr key={car.id} className={cn(isFocused && "bg-[hsl(var(--magenta))]/[0.04]")}>
                              <td className={cn(STICKY_LEFT_CLASS, "min-w-[240px] border-b border-white/6 px-3 py-2 sm:min-w-[280px] sm:px-4 sm:py-3")}>
                                <div className="flex items-center gap-3">
                                  <div className="h-12 w-20 overflow-hidden rounded-xl border border-white/10 bg-white/[0.04] sm:h-14 sm:w-24">
                                    {car.photoUrl ? (
                                      <img src={car.photoUrl} alt={`${brand?.name ?? "Car"} ${car.model}`} className="h-full w-full object-cover" />
                                    ) : (
                                      <div className="flex h-full w-full items-center justify-center text-[10px] uppercase tracking-[0.2em] text-white/28">No photo</div>
                                    )}
                                  </div>
                                  <div className="min-w-0 space-y-1">
                                    <div className="text-[10px] uppercase tracking-[0.24em] text-white/42">{brand?.name ?? "Unknown"}</div>
                                    <Link
                                      href={`/cars/${car.id}`}
                                      onClick={() => handleOpenCar(car.id)}
                                      className="block truncate text-sm font-semibold text-white hover:text-[hsl(var(--magenta))]"
                                    >
                                      {[car.model, car.trim].filter(Boolean).join(" ")}
                                    </Link>
                                    <div className="truncate text-xs text-white/48">
                                      {car.generation ? `${getYearRangeLabel(car)} · ${car.generation}` : getYearRangeLabel(car)}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="border-b border-white/6 px-3 py-3 text-sm">
                                <span className={cn("font-semibold", personalTone)}>{personalScore ?? "NA"}</span>
                              </td>
                              <td className="border-b border-white/6 px-3 py-3 text-sm">
                                <span className={cn("inline-flex rounded-full border px-2 py-1 text-xs font-medium", getLivabilityTone(car.livabilityGrade))}>
                                  {car.livabilityGrade ?? "NA"}
                                </span>
                              </td>
                              <td className="border-b border-white/6 px-3 py-3 text-sm text-white/72">{getYearRangeLabel(car)}</td>
                              <td className="border-b border-white/6 px-3 py-3 text-sm text-white/72">{formatSegmentFromCar(car)}</td>
                              <td className="border-b border-white/6 px-3 py-3 text-sm">
                                <span className={cn("inline-flex rounded-full border px-2 py-1 text-xs font-medium", getPowertrainTone(car.powertrain))}>
                                  {formatPowertrain(car.powertrain)}
                                </span>
                              </td>
                              <td className="border-b border-white/6 px-3 py-3 text-sm">
                                <span className={cn("inline-flex rounded-full border px-2 py-1 text-xs font-medium", getDrivetrainTone(car.drivetrain))}>
                                  {formatDrivetrain(car.drivetrain)}
                                </span>
                              </td>
                              <td className="border-b border-white/6 px-3 py-3 text-sm">
                                <span className={cn("inline-flex rounded-full border px-2 py-1 text-xs font-medium", getZeroToSixtyTone(car.zeroToSixty))}>
                                  {typeof car.zeroToSixty === "number" ? `${car.zeroToSixty}s` : "NA"}
                                </span>
                              </td>
                              <td className="border-b border-white/6 px-3 py-3 text-sm">
                                <span className={cn("inline-flex rounded-full border px-2 py-1 text-xs font-medium", getMpgTone(car.mpgCombined))}>
                                  {formatMpg(car.mpgCombined)}
                                </span>
                              </td>
                              <td className="border-b border-white/6 px-3 py-3 text-sm">
                                <span className={cn("inline-flex rounded-full border px-2 py-1 text-xs font-medium", getHorsepowerTone(car.horsepower))}>
                                  {valueOrDash(formatHorsepower(car.horsepower))}
                                </span>
                              </td>
                              <td className="border-b border-white/6 px-3 py-3 text-right">
                                <div className="flex justify-end gap-2">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleToggleFocus(car.id)}
                                    className={cn(
                                      "rounded-full border px-3",
                                      isFocused
                                        ? "border-[hsl(var(--magenta))] bg-[hsl(var(--magenta))]/10 text-[hsl(var(--magenta))]"
                                        : CARS_CONTROL_SURFACE_CLASS
                                    )}
                                  >
                                    {isFocused ? "Focused" : "Focus"}
                                  </Button>
                                  {canEditSourceSelection ? (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      onClick={() => handleRemoveFromSource(car.id)}
                                      className={cn("h-8 w-8 rounded-full border", CARS_CONTROL_SURFACE_CLASS)}
                                      aria-label="Remove from compare source"
                                    >
                                      <X className="h-4 w-4" />
                                    </Button>
                                  ) : null}
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            ) : null}

            <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
              <CardContent className="space-y-4 p-4 sm:p-6">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1">
                    <div className="text-xs uppercase tracking-[0.3em] text-white/42">Deep compare</div>
                    <div className="text-lg font-semibold">
                      {focusCars.length} focused{focusCars.length === 1 ? " car" : " cars"}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!showSourceMatrix ? (
                      <>
                        <Button type="button" variant="ghost" size="sm" onClick={() => handleFocusPreset("top")} className={cn("border", CARS_CONTROL_SURFACE_CLASS)}>
                          Top Personal
                        </Button>
                        <Button type="button" variant="ghost" size="sm" onClick={() => handleFocusPreset("fast")} className={cn("border", CARS_CONTROL_SURFACE_CLASS)}>
                          Fastest
                        </Button>
                        <Button type="button" variant="ghost" size="sm" onClick={() => handleFocusPreset("efficient")} className={cn("border", CARS_CONTROL_SURFACE_CLASS)}>
                          Efficient
                        </Button>
                      </>
                    ) : null}
                    <Button type="button" variant="ghost" size="sm" onClick={handleResetFocus} className={cn("border", CARS_CONTROL_SURFACE_CLASS)}>
                      <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                      Reset focus
                    </Button>
                  </div>
                </div>

                {saveError ? <div className="text-xs text-rose-300">{saveError}</div> : null}

                {focusCars.length === 0 ? (
                  <div className="rounded-2xl border border-white/10 bg-black/20 px-4 py-5 text-sm text-white/58">
                    Select up to four cars to compare.
                  </div>
                ) : (
                  <>
                    <div className="space-y-3 md:hidden">
                      <div className="grid grid-cols-2 gap-2">
                        {focusCars.map((car) => {
                          const heading = getCarHeading(car)
                          const personalScore = getPersonalScore(car.ratings)
                          const personalTone = getPersonalTone(getPersonalAverage(car.ratings))
                          const livabilityTone = getLivabilityTone(car.livabilityGrade)

                          return (
                            <div key={`mobile-focus-${car.id}`} className="rounded-[16px] border border-white/10 bg-black/25 p-2.5">
                              <div className="relative overflow-hidden rounded-[12px] border border-white/10 bg-white/[0.04]">
                                <div className="aspect-[16/10]">
                                  {car.photoUrl ? (
                                    <img src={car.photoUrl} alt={`${heading.brand} ${car.model}`} className="h-full w-full object-cover" />
                                  ) : (
                                    <div className="flex h-full w-full items-center justify-center text-[9px] uppercase tracking-[0.18em] text-white/24">No photo</div>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleToggleFocus(car.id)}
                                  className="absolute right-1.5 top-1.5 rounded-full border border-white/10 bg-black/55 p-1 text-white/58 backdrop-blur hover:text-white"
                                  aria-label="Remove from deep compare"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              <div className="mt-2 space-y-1">
                                <div className="text-[9px] uppercase tracking-[0.2em] text-white/40">{heading.brand}</div>
                                <Link
                                  href={`/cars/${car.id}`}
                                  onClick={() => handleOpenCar(car.id)}
                                  className="block line-clamp-2 text-[13px] font-semibold leading-tight text-white hover:text-[hsl(var(--magenta))]"
                                >
                                  {heading.title}
                                </Link>
                                <div className="text-[11px] text-white/46">{heading.meta}</div>
                              </div>
                              <div className="mt-2 grid grid-cols-2 gap-1.5 text-[10px]">
                                <div className="rounded-[10px] border border-white/10 bg-white/[0.03] px-2 py-1.5">
                                  <div className="text-[8px] uppercase tracking-[0.18em] text-white/40">Personal</div>
                                  <div className={cn("text-base font-semibold", personalTone)}>{personalScore ?? "NA"}</div>
                                </div>
                                <div className="rounded-[10px] border border-white/10 bg-white/[0.03] px-2 py-1.5">
                                  <div className="text-[8px] uppercase tracking-[0.18em] text-white/40">Live</div>
                                  <div className={cn("text-base font-semibold", livabilityTone)}>{car.livabilityGrade ?? "NA"}</div>
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>

                      {(["overview", "specs", "personal"] as CompareSection[]).map((section) => {
                        const sectionRows = deepCompareRows.filter((row) => row.section === section)
                        if (sectionRows.length === 0) return null

                        return (
                          <div key={`mobile-section-${section}`} className="space-y-2">
                            <div className="border-b border-white/8 pb-2 text-[9px] uppercase tracking-[0.22em] text-white/40">
                              {SECTION_LABELS[section]}
                            </div>
                            {sectionRows.map((row) => (
                              <div key={`mobile-row-${row.key}`} className="rounded-[14px] border border-white/10 bg-black/20 p-2.5">
                                <div className="mb-2 text-[9px] uppercase tracking-[0.2em] text-white/40">{row.label}</div>
                                <div className="grid grid-cols-2 gap-2">
                                  {row.values.map((cell, index) => {
                                    const car = focusCars[index]
                                    const highlight = isBestValue(row, cell)
                                    const heading = car ? getCarHeading(car) : null

                                    if (row.kind === "rating" && row.ratingKey && car) {
                                      const pendingKey = `${car.id}:${row.ratingKey}`
                                      const isSaving = savingRatingKey === pendingKey
                                      const nextValue = typeof cell.numericValue === "number" ? cell.numericValue : null

                                      return (
                                        <div
                                          key={`mobile-rating-${row.key}-${car.id}`}
                                          className={cn(
                                            "space-y-1.5 rounded-[12px] border px-2 py-2",
                                            highlight
                                              ? "border-[hsl(var(--magenta))]/35 bg-[hsl(var(--magenta))]/[0.08]"
                                              : "border-white/10 bg-white/[0.02]",
                                            isSaving && "opacity-60"
                                          )}
                                        >
                                          <div className="truncate text-[10px] font-medium text-white/68">{heading?.title}</div>
                                          <StarRating value={nextValue} onChange={(value) => void handleRatingChange(car.id, row.ratingKey!, value)} size="xs" />
                                          <div className="flex items-center justify-between text-[10px]">
                                            <span className="text-white/38">{isSaving ? "Saving" : "Score"}</span>
                                            <span className="font-medium text-white/70">{cell.label}</span>
                                          </div>
                                        </div>
                                      )
                                    }

                                    return (
                                      <div
                                        key={`mobile-cell-${row.key}-${car?.id ?? index}`}
                                        className={cn(
                                          "space-y-1 rounded-[12px] border px-2 py-2",
                                          highlight
                                            ? "border-[hsl(var(--magenta))]/35 bg-[hsl(var(--magenta))]/[0.08]"
                                            : "border-white/10 bg-white/[0.02]"
                                        )}
                                      >
                                        <div className="truncate text-[10px] font-medium text-white/68">{heading?.title ?? "Car"}</div>
                                        <div
                                          className={cn(
                                            "inline-flex min-h-8 items-center rounded-full border px-2 py-1 text-[12px] font-medium",
                                            highlight
                                              ? "border-[hsl(var(--magenta))]/35 bg-[hsl(var(--magenta))]/[0.08] text-white"
                                              : getCellToneClass(cell.tone)
                                          )}
                                        >
                                          {cell.label}
                                        </div>
                                      </div>
                                    )
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        )
                      })}
                    </div>

                    <div className="hidden overflow-x-auto md:block">
                    <table
                      className="mx-auto table-fixed border-separate border-spacing-0"
                      style={{ width: "100%", minWidth: `${deepCompareMinWidth}px` }}
                    >
                      <colgroup>
                        <col style={{ width: `${DEEP_COMPARE_LABEL_WIDTH_PX}px` }} />
                        {focusCars.map((car) => (
                          <col key={`col-${car.id}`} style={{ width: deepCompareColumnWidth }} />
                        ))}
                      </colgroup>
                      <thead>
                        <tr>
                          <th className={cn(STICKY_HEADER_CLASS, STICKY_LEFT_CLASS, "w-[128px] min-w-[128px] border-b border-white/6 px-2 py-2 text-left text-[9px] uppercase tracking-[0.2em] text-white/40 sm:px-3 sm:py-3 sm:text-[10px] sm:tracking-[0.24em] sm:text-white/44")}>
                            Focus
                          </th>
                          {focusCars.map((car) => {
                            const brand = getBrandById(car.brandId, brands)
                            const personalScore = getPersonalScore(car.ratings)
                            const personalTone = getPersonalTone(getPersonalAverage(car.ratings))
                            const livabilityTone = getLivabilityTone(car.livabilityGrade)

                            return (
                              <th
                                key={car.id}
                                style={deepCompareColumnStyle}
                                className={cn(STICKY_HEADER_CLASS, "w-0 border-b border-white/6 px-2 py-2 align-top text-left sm:px-3 sm:py-3")}
                              >
                                <div className="min-w-0 w-full space-y-2 rounded-[16px] border border-white/10 bg-black/30 p-2.5 sm:space-y-3 sm:rounded-[18px] sm:p-3">
                                  <div className="relative w-full overflow-hidden rounded-[14px] border border-white/10 bg-white/[0.04]">
                                    <div className="aspect-[16/9]">
                                      {car.photoUrl ? (
                                        <img src={car.photoUrl} alt={`${brand?.name ?? "Car"} ${car.model}`} className="h-full w-full object-cover" />
                                      ) : (
                                        <div className="flex h-full w-full items-center justify-center text-[10px] uppercase tracking-[0.2em] text-white/28">No photo</div>
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleFocus(car.id)}
                                      className="absolute right-2 top-2 rounded-full border border-white/10 bg-black/50 p-1 text-white/58 backdrop-blur hover:text-white"
                                      aria-label="Remove from deep compare"
                                    >
                                      <X className="h-4 w-4" />
                                    </button>
                                  </div>
                                  <div className="min-w-0 space-y-1">
                                    <div className="text-[9px] uppercase tracking-[0.2em] text-white/40 sm:text-[10px] sm:tracking-[0.24em] sm:text-white/42">{brand?.name ?? "Unknown"}</div>
                                    <Link
                                      href={`/cars/${car.id}`}
                                      onClick={() => handleOpenCar(car.id)}
                                      className="block line-clamp-2 text-sm font-semibold text-white hover:text-[hsl(var(--magenta))] sm:text-base"
                                    >
                                      {[car.model, car.trim].filter(Boolean).join(" ")}
                                    </Link>
                                    <div className="text-[11px] text-white/46 sm:text-xs sm:text-white/48">
                                      {car.generation ? `${getYearRangeLabel(car)} · ${car.generation}` : getYearRangeLabel(car)}
                                    </div>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <div className="rounded-[12px] border border-white/10 bg-black/30 px-2.5 py-1.5 sm:rounded-[14px] sm:px-3 sm:py-2">
                                      <div className="text-[9px] uppercase tracking-[0.2em] text-white/40 sm:text-[10px] sm:tracking-[0.24em] sm:text-white/42">Personal</div>
                                      <div className={cn("text-xl font-semibold sm:text-2xl", personalTone)}>{personalScore ?? "NA"}</div>
                                    </div>
                                    <div className="rounded-[12px] border border-white/10 bg-black/30 px-2.5 py-1.5 sm:rounded-[14px] sm:px-3 sm:py-2">
                                      <div className="text-[9px] uppercase tracking-[0.2em] text-white/40 sm:text-[10px] sm:tracking-[0.24em] sm:text-white/42">Livability</div>
                                      <div className={cn("text-xl font-semibold sm:text-2xl", livabilityTone)}>{car.livabilityGrade ?? "NA"}</div>
                                    </div>
                                  </div>
                                  <div className="grid grid-cols-3 gap-1.5 text-[10px] sm:gap-2 sm:text-[11px]">
                                    <div className={cn("rounded-[11px] border px-2 py-1.5 sm:rounded-[12px] sm:px-2.5 sm:py-2", getZeroToSixtyTone(car.zeroToSixty))}>
                                      <div className="text-[8px] uppercase tracking-[0.18em] text-white/40 sm:text-[9px] sm:tracking-[0.22em] sm:text-white/42">0-60</div>
                                      <div className="text-sm font-semibold">{typeof car.zeroToSixty === "number" ? `${car.zeroToSixty}s` : "NA"}</div>
                                    </div>
                                    <div className={cn("rounded-[11px] border px-2 py-1.5 sm:rounded-[12px] sm:px-2.5 sm:py-2", getMpgTone(car.mpgCombined))}>
                                      <div className="text-[8px] uppercase tracking-[0.18em] text-white/40 sm:text-[9px] sm:tracking-[0.22em] sm:text-white/42">MPG</div>
                                      <div className="text-sm font-semibold">{formatMpg(car.mpgCombined)}</div>
                                    </div>
                                    <div className={cn("rounded-[11px] border px-2 py-1.5 sm:rounded-[12px] sm:px-2.5 sm:py-2", getHorsepowerTone(car.horsepower))}>
                                      <div className="text-[8px] uppercase tracking-[0.18em] text-white/40 sm:text-[9px] sm:tracking-[0.22em] sm:text-white/42">HP</div>
                                      <div className="text-sm font-semibold">{valueOrDash(formatHorsepower(car.horsepower))}</div>
                                    </div>
                                  </div>
                                </div>
                              </th>
                            )
                          })}
                        </tr>
                      </thead>
                      <tbody>
                        {(["overview", "specs", "personal"] as CompareSection[]).map((section) => {
                          const sectionRows = deepCompareRows.filter((row) => row.section === section)
                          if (sectionRows.length === 0) return null

                          return (
                            <Fragment key={section}>
                              <tr>
                                <th
                                  colSpan={focusCars.length + 1}
                                  className="bg-transparent px-0 pb-0 pt-3 text-left text-[9px] uppercase tracking-[0.22em] text-white/40 sm:pt-4 sm:text-[10px] sm:tracking-[0.28em] sm:text-white/42"
                                >
                                  <div className="border-b border-white/8 pb-2">{SECTION_LABELS[section]}</div>
                                </th>
                              </tr>
                              {sectionRows.map((row) => (
                                <tr key={row.key}>
                                  <th scope="row" className={LABEL_CELL_CLASS}>
                                    {row.label}
                                  </th>
                                  {row.values.map((cell, index) => {
                                    const car = focusCars[index]
                                    const highlight = isBestValue(row, cell)
                                    if (row.kind === "rating" && row.ratingKey && car) {
                                      const pendingKey = `${car.id}:${row.ratingKey}`
                                      const isSaving = savingRatingKey === pendingKey
                                      const nextValue = typeof cell.numericValue === "number" ? cell.numericValue : null

                                      return (
                                        <td key={`${row.key}-${car.id}`} style={deepCompareColumnStyle} className={cn(DATA_CELL_CLASS, "w-0")}>
                                          <div
                                            className={cn(
                                              "space-y-1.5 rounded-[12px] border px-2.5 py-2 transition-opacity sm:space-y-2 sm:rounded-[14px] sm:px-3 sm:py-2.5",
                                              highlight
                                                ? "border-[hsl(var(--magenta))]/35 bg-[hsl(var(--magenta))]/[0.08]"
                                                : "border-white/10 bg-white/[0.02]",
                                              isSaving && "opacity-60"
                                            )}
                                          >
                                            <StarRating value={nextValue} onChange={(value) => void handleRatingChange(car.id, row.ratingKey!, value)} size="xs" />
                                            <div className="flex items-center justify-between text-[11px]">
                                              <span className="hidden text-white/40 sm:inline">{isSaving ? "Saving" : "Rating"}</span>
                                              <span className="font-medium text-white/72">{cell.label}</span>
                                            </div>
                                          </div>
                                        </td>
                                      )
                                    }

                                    return (
                                      <td key={`${row.key}-${index}`} style={deepCompareColumnStyle} className={cn(DATA_CELL_CLASS, "w-0")}>
                                        <div
                                          className={cn(
                                            "inline-flex min-h-9 items-center rounded-full border px-2.5 py-1.5 text-[13px] font-medium sm:min-h-10 sm:px-3 sm:py-2 sm:text-sm",
                                            highlight
                                              ? "border-[hsl(var(--magenta))]/35 bg-[hsl(var(--magenta))]/[0.08] text-white"
                                              : getCellToneClass(cell.tone)
                                          )}
                                        >
                                          {cell.label}
                                        </div>
                                      </td>
                                    )
                                  })}
                                </tr>
                              ))}
                            </Fragment>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                  </>
                )}
              </CardContent>
            </Card>

            {focusCars.length > 0 && focusCars.length < 2 ? (
              <div className="text-xs text-white/42">Add one more car for side-by-side comparison.</div>
            ) : null}
            {activeList && listError ? <div className="text-xs text-white/42">List load error: {listError}</div> : null}
          </>
        )}
      </div>
    </main>
  )
}
