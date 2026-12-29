"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { ChevronLeft, Pin, Plus, Trash2 } from "lucide-react"
import { addCarToList, deleteCarList, deleteCarListItem, updateCarList } from "@/app/actions/car-lists"
import { CarListCover, CarListTypeChooser, getCarListTypeLabel, getCarListTypeToneClass } from "@/components/cars/car-list-ui"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { APP_BRAND } from "@/lib/brand"
import type { CarListType } from "@/lib/car-lists"
import { writeCarsDetailBackContext } from "@/lib/cars-navigation"
import {
  CARS_CONTROL_SURFACE_CLASS,
  CARS_INPUT_SURFACE_CLASS,
  CARS_PAGE_BACKGROUND_CLASS,
  CARS_PANEL_BACKGROUND_CLASS,
  CARS_PANEL_BACKGROUND_SOFT_CLASS,
  CARS_PANEL_BACKGROUND_STRONG_CLASS,
} from "@/lib/cars-ui"
import {
  formatDrivetrain,
  formatHorsepower,
  formatMpg,
  formatPowertrain,
  formatSegmentFromCar,
  getBrandById,
  getPersonalAverage,
  getPersonalScore,
  getPersonalTone,
  getDrivetrainTone,
  getHorsepowerTone,
  getLivabilityTone,
  getMpgTone,
  getPowertrainTone,
  getYearRangeLabel,
  getZeroToSixtyTone,
} from "@/lib/cars-mock"
import { useCarListsData } from "@/lib/use-car-lists-data"
import { useCarsData } from "@/lib/use-cars-data"
import { cn } from "@/lib/utils"

export default function CarListDetailPage() {
  const params = useParams()
  const router = useRouter()
  const listId = typeof params.listId === "string" ? params.listId : ""
  const { lists, isLoading, error, refresh } = useCarListsData()
  const { cars, brands } = useCarsData()

  const list = useMemo(() => lists.find((entry) => entry.id === listId) ?? null, [listId, lists])

  const [draftName, setDraftName] = useState("")
  const [draftNotes, setDraftNotes] = useState("")
  const [draftType, setDraftType] = useState<CarListType>("general")
  const [draftPinned, setDraftPinned] = useState(false)
  const [selectedBrandId, setSelectedBrandId] = useState("")
  const [selectedCarId, setSelectedCarId] = useState("")
  const [actionError, setActionError] = useState<string | null>(null)
  const [isSavingMeta, setIsSavingMeta] = useState(false)
  const [isAddingCar, setIsAddingCar] = useState(false)

  useEffect(() => {
    if (!list) return
    setDraftName(list.name)
    setDraftNotes(list.notes ?? "")
    setDraftType(list.listType)
    setDraftPinned(list.pinnedFlag)
  }, [list])

  const listCarIds = useMemo(() => new Set(list?.items.map((item) => item.carId) ?? []), [list?.items])

  const availableCars = useMemo(() => {
    return [...cars]
      .filter((car) => !listCarIds.has(car.id))
      .sort((left, right) => {
        const leftLabel = [getBrandById(left.brandId, brands)?.name, left.model, left.trim].filter(Boolean).join(" ")
        const rightLabel = [getBrandById(right.brandId, brands)?.name, right.model, right.trim].filter(Boolean).join(" ")
        return leftLabel.localeCompare(rightLabel)
      })
  }, [brands, cars, listCarIds])

  const availableBrands = useMemo(() => {
    const counts = new Map<string, number>()
    availableCars.forEach((car) => {
      counts.set(car.brandId, (counts.get(car.brandId) ?? 0) + 1)
    })

    return [...counts.entries()]
      .map(([brandId, count]) => ({
        brandId,
        count,
        name: getBrandById(brandId, brands)?.name ?? "Unknown",
      }))
      .sort((left, right) => left.name.localeCompare(right.name))
  }, [availableCars, brands])

  const filteredCars = useMemo(() => {
    if (!selectedBrandId) return []
    return availableCars.filter((car) => car.brandId === selectedBrandId)
  }, [availableCars, selectedBrandId])

  const heroCars = list?.items.map((item) => item.car) ?? []
  const heroLeadCar = heroCars[0] ?? null
  const heroLeadBrand = heroLeadCar ? getBrandById(heroLeadCar.brandId, brands) : null
  const heroLeadPersonal = heroLeadCar ? getPersonalScore(heroLeadCar.ratings) : null
  const heroLeadPersonalTone = heroLeadCar ? getPersonalTone(getPersonalAverage(heroLeadCar.ratings)) : "text-white"

  useEffect(() => {
    if (!selectedBrandId && availableBrands[0]?.brandId) {
      setSelectedBrandId(availableBrands[0].brandId)
      return
    }
    if (selectedBrandId && !availableBrands.some((brand) => brand.brandId === selectedBrandId)) {
      setSelectedBrandId(availableBrands[0]?.brandId ?? "")
    }
  }, [availableBrands, selectedBrandId])

  useEffect(() => {
    if (!selectedBrandId) {
      if (selectedCarId) setSelectedCarId("")
      return
    }
    if (!selectedCarId && filteredCars[0]?.id) {
      setSelectedCarId(filteredCars[0].id)
      return
    }
    if (selectedCarId && !filteredCars.some((car) => car.id === selectedCarId)) {
      setSelectedCarId(filteredCars[0]?.id ?? "")
    }
  }, [filteredCars, selectedBrandId, selectedCarId])

  const handleSaveMeta = async () => {
    if (!list) return
    const name = draftName.trim()
    if (!name) {
      setActionError("List name is required.")
      return
    }
    setActionError(null)
    setIsSavingMeta(true)
    try {
      await updateCarList({
        id: list.id,
        name,
        notes: draftNotes,
        listType: draftType,
        pinnedFlag: draftPinned,
        sortOrder: list.sortOrder,
      })
      await refresh()
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to save list"
      setActionError(message)
    } finally {
      setIsSavingMeta(false)
    }
  }

  const handleAddCar = async () => {
    if (!list || !selectedCarId) return
    setActionError(null)
    setIsAddingCar(true)
    try {
      await addCarToList({ listId: list.id, carId: selectedCarId })
      await refresh()
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to add car"
      setActionError(message)
    } finally {
      setIsAddingCar(false)
    }
  }

  const handleRemoveItem = async (itemId: string) => {
    setActionError(null)
    try {
      await deleteCarListItem(itemId)
      await refresh()
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to remove car"
      setActionError(message)
    }
  }

  const handleDeleteList = async () => {
    if (!list) return
    const confirmed = window.confirm(`Delete ${list.name}?`)
    if (!confirmed) return
    setActionError(null)
    try {
      await deleteCarList(list.id)
      router.push("/cars/lists")
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to delete list"
      setActionError(message)
    }
  }

  if (!list && isLoading) {
    return (
      <main className={cn("min-h-[100svh] overscroll-none", CARS_PAGE_BACKGROUND_CLASS)}>
        <div className="container mx-auto px-4 py-6 sm:px-6 sm:py-8">
          <div className="text-sm text-muted-foreground">Loading list...</div>
        </div>
      </main>
    )
  }

  if (!list) {
    return (
      <main className={cn("min-h-[100svh] overscroll-none", CARS_PAGE_BACKGROUND_CLASS)}>
        <div className="container mx-auto space-y-4 px-4 py-6 sm:px-6 sm:py-8">
          <Button variant="ghost" size="sm" asChild className={cn("border", CARS_CONTROL_SURFACE_CLASS)}>
            <Link href="/cars/lists">Back to lists</Link>
          </Button>
          <div className="text-sm text-muted-foreground">{error ? `Data load error: ${error}` : "List not found."}</div>
        </div>
      </main>
    )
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
            <Link href="/cars/lists">
              <ChevronLeft className="h-5 w-5 drop-shadow-[0_0_6px_hsl(var(--magenta))] transition-transform duration-200 group-hover:-translate-x-0.5" />
            </Link>
          </Button>
          <div className="text-center">
            <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{APP_BRAND.name}</div>
            <h1 className="truncate text-xl font-semibold sm:text-2xl">{list.name}</h1>
          </div>
          {list.items.length > 0 ? (
            <Button asChild variant="ghost" size="sm" className={cn("border", CARS_CONTROL_SURFACE_CLASS)}>
              <Link href={`/cars/compare?listId=${list.id}`}>Compare</Link>
            </Button>
          ) : (
            <Button variant="ghost" size="sm" className={cn("border", CARS_CONTROL_SURFACE_CLASS)} disabled>
              Compare
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Link href="/cars" className="rounded-full border border-white/10 px-3 py-1 font-medium text-muted-foreground hover:text-foreground">
            Encyclopedia
          </Link>
          <Link href="/cars/diary" className="rounded-full border border-white/10 px-3 py-1 font-medium text-muted-foreground hover:text-foreground">
            Diary
          </Link>
          <Link href="/cars/lists" className="rounded-full border border-[hsl(var(--magenta))] bg-white/5 px-3 py-1 font-medium text-[hsl(var(--magenta))]">
            Lists
          </Link>
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(340px,0.85fr)]">
          <Card className={cn(CARS_PANEL_BACKGROUND_STRONG_CLASS)}>
            <CardContent className="space-y-4 p-4 sm:p-6">
              <CarListCover
                cars={heroCars}
                title={list.name}
                className="aspect-[16/10]"
                overlay={
                  <div className="flex h-full flex-col justify-between p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className={cn("rounded-full border px-3 py-1 text-[11px] uppercase tracking-[0.22em]", getCarListTypeToneClass(list.listType))}>
                        {getCarListTypeLabel(list.listType)}
                      </div>
                      {draftPinned ? (
                        <div className="rounded-full border border-[hsl(var(--magenta))]/35 bg-[hsl(var(--magenta))]/10 px-3 py-1 text-[11px] uppercase tracking-[0.22em] text-[hsl(var(--magenta))]">
                          Pinned
                        </div>
                      ) : null}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                      <div className="min-w-0">
                        <div className="truncate text-2xl font-semibold text-white sm:text-3xl">{list.name}</div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <div className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-[11px] uppercase tracking-[0.22em] text-white/62">
                            {list.items.length} cars
                          </div>
                          {heroLeadBrand ? (
                            <div className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-[11px] uppercase tracking-[0.22em] text-white/62">
                              {heroLeadBrand.name}
                            </div>
                          ) : null}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className={cn("rounded-[16px] border px-3 py-2.5 text-center", CARS_PANEL_BACKGROUND_CLASS)}>
                          <div className="text-[9px] uppercase tracking-[0.22em] text-white/40">Personal</div>
                          <div className={cn("mt-1 text-lg font-semibold", heroLeadPersonalTone)}>{heroLeadPersonal ?? "—"}</div>
                        </div>
                        <div className={cn("rounded-[16px] border px-3 py-2.5 text-center", CARS_PANEL_BACKGROUND_CLASS)}>
                          <div className="text-[9px] uppercase tracking-[0.22em] text-white/40">Compare</div>
                          <div className="mt-1 text-lg font-semibold text-white">{list.items.length}</div>
                        </div>
                      </div>
                    </div>
                  </div>
                }
              />
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
              <CardContent className="space-y-4 p-4 sm:p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Meta</div>
                    <div className="text-lg font-semibold">List</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDraftPinned((value) => !value)}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] uppercase tracking-[0.22em] transition",
                      draftPinned
                        ? "border-[hsl(var(--magenta))] bg-white/5 text-[hsl(var(--magenta))]"
                        : "border-white/10 text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Pin className="h-3.5 w-3.5" />
                    {draftPinned ? "Pinned" : "Pin"}
                  </button>
                </div>

                <Input
                  value={draftName}
                  onChange={(event) => setDraftName(event.target.value)}
                  placeholder="List name"
                  className={cn("h-11 rounded-[16px] px-4 text-base", CARS_INPUT_SURFACE_CLASS)}
                />

                <CarListTypeChooser value={draftType} onChange={setDraftType} />

                <Textarea
                  value={draftNotes}
                  onChange={(event) => setDraftNotes(event.target.value)}
                  placeholder="Notes"
                  className={cn("min-h-[118px] rounded-[18px] px-4 py-3", CARS_INPUT_SURFACE_CLASS)}
                />

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    onClick={() => void handleSaveMeta()}
                    disabled={isSavingMeta}
                    className="rounded-[16px] bg-[hsl(var(--magenta))] text-black hover:bg-[hsl(var(--magenta))]/90"
                  >
                    {isSavingMeta ? "Saving" : "Save"}
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => void handleDeleteList()} className={cn("rounded-[16px] border", CARS_CONTROL_SURFACE_CLASS)}>
                    <Trash2 className="mr-1.5 h-4 w-4 text-rose-200" />
                    Delete
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
              <CardContent className="space-y-4 p-4 sm:p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Add</div>
                    <div className="text-lg font-semibold">Cars</div>
                  </div>
                  <div className="text-xs text-muted-foreground">{availableCars.length} available</div>
                </div>
                <div className="grid gap-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Select value={selectedBrandId} onValueChange={setSelectedBrandId} disabled={availableBrands.length === 0}>
                      <SelectTrigger className={cn("h-11 rounded-[16px] px-4", CARS_INPUT_SURFACE_CLASS)}>
                        <SelectValue placeholder="Choose make" />
                      </SelectTrigger>
                      <SelectContent>
                        {availableBrands.map((brand) => (
                          <SelectItem key={brand.brandId} value={brand.brandId}>
                            {brand.name} ({brand.count})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Select value={selectedCarId} onValueChange={setSelectedCarId} disabled={filteredCars.length === 0}>
                      <SelectTrigger className={cn("h-11 rounded-[16px] px-4", CARS_INPUT_SURFACE_CLASS)}>
                        <SelectValue placeholder="Choose model" />
                      </SelectTrigger>
                      <SelectContent>
                        {filteredCars.map((car) => {
                          const parts = [car.model, car.trim, getYearRangeLabel(car)].filter(Boolean)
                          return (
                            <SelectItem key={car.id} value={car.id}>
                              {parts.join(" · ")}
                            </SelectItem>
                          )
                        })}
                      </SelectContent>
                    </Select>
                  </div>

                  <Button
                    type="button"
                    onClick={() => void handleAddCar()}
                    disabled={!selectedCarId || isAddingCar || filteredCars.length === 0}
                    className="h-11 rounded-[16px] bg-[hsl(var(--magenta))] text-black hover:bg-[hsl(var(--magenta))]/90"
                  >
                    <Plus className="mr-1.5 h-4 w-4" />
                    {isAddingCar ? "Adding" : "Add"}
                  </Button>
                </div>
                {availableCars.length === 0 ? (
                  <div className="rounded-[18px] border border-dashed border-white/10 px-3 py-4 text-sm text-muted-foreground">
                    All cars are already in this list.
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </div>

        {actionError ? (
          <div className="rounded-2xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
            {actionError}
          </div>
        ) : null}

        <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
          <CardContent className="space-y-4 p-4 sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">List</div>
                <div className="text-lg font-semibold">Cars</div>
              </div>
              <div className="text-xs text-muted-foreground">{list.items.length} total</div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              {list.items.map((item) => {
                const brand = getBrandById(item.car.brandId, brands)
                const personalAverage = getPersonalAverage(item.car.ratings)
                const personalScore = getPersonalScore(item.car.ratings)
                const personalTone = getPersonalTone(personalAverage)
                const livabilityTone = getLivabilityTone(item.car.livabilityGrade)
                return (
                  <div key={item.id} className={cn("overflow-hidden rounded-3xl border", CARS_PANEL_BACKGROUND_SOFT_CLASS)}>
                    <div className="grid gap-4 p-4 sm:grid-cols-[168px_minmax(0,1fr)]">
                      <div className="relative aspect-[16/9] overflow-hidden rounded-2xl border border-white/10 bg-black/70">
                        {item.car.photoUrl ? (
                          <img src={item.car.photoUrl} alt={`${brand?.name ?? "Car"} ${item.car.model}`} className="h-full w-full object-cover" loading="lazy" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[10px] uppercase tracking-[0.28em] text-muted-foreground">
                            Photo
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                      </div>
                      <div className="min-w-0 space-y-3">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-foreground">
                              {[getYearRangeLabel(item.car), brand?.name, item.car.model, item.car.trim].filter(Boolean).join(" ")}
                            </div>
                            <div className="text-xs text-muted-foreground">{formatSegmentFromCar(item.car)}</div>
                          </div>
                          <div className="grid shrink-0 grid-cols-2 gap-2 sm:self-start">
                            <div className={cn("rounded-xl border px-2 py-2 text-center", CARS_PANEL_BACKGROUND_CLASS)}>
                              <div className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Personal</div>
                              <div className={cn("text-sm font-semibold", personalTone)}>{personalScore ?? "—"}</div>
                            </div>
                            <div className={cn("rounded-xl border px-2 py-2 text-center", CARS_PANEL_BACKGROUND_CLASS)}>
                              <div className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Livability</div>
                              <div className={cn("text-sm font-semibold", livabilityTone)}>{item.car.livabilityGrade ?? "—"}</div>
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className={cn("rounded-full border px-2 py-0.5", getPowertrainTone(item.car.powertrain))}>
                            {formatPowertrain(item.car.powertrain)}
                          </span>
                          <span className={cn("rounded-full border px-2 py-0.5", getDrivetrainTone(item.car.drivetrain))}>
                            {formatDrivetrain(item.car.drivetrain)}
                          </span>
                          <span className={cn("rounded-full border px-2 py-0.5", getZeroToSixtyTone(item.car.zeroToSixty))}>
                            {typeof item.car.zeroToSixty === "number" ? `${item.car.zeroToSixty}s` : "NA"}
                          </span>
                          <span className={cn("rounded-full border px-2 py-0.5", getMpgTone(item.car.mpgCombined))}>
                            {formatMpg(item.car.mpgCombined)}
                          </span>
                          <span className={cn("rounded-full border px-2 py-0.5", getHorsepowerTone(item.car.horsepower))}>
                            {formatHorsepower(item.car.horsepower) ?? "NA"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button asChild variant="ghost" size="sm" className={cn("border", CARS_CONTROL_SURFACE_CLASS)}>
                            <Link
                              href={`/cars/${item.car.id}`}
                              onClick={() => writeCarsDetailBackContext({ type: "list", listId: list.id })}
                            >
                              Open
                            </Link>
                          </Button>
                          <Button type="button" variant="ghost" size="sm" onClick={() => void handleRemoveItem(item.id)} className={cn("border", CARS_CONTROL_SURFACE_CLASS)}>
                            Remove
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}

              {list.items.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/10 p-4 text-sm text-muted-foreground">
                  No cars in this list yet.
                </div>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
