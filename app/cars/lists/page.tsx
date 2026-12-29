"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ChevronLeft, Pin, Plus, Trash2 } from "lucide-react"
import { createCarList, deleteCarList } from "@/app/actions/car-lists"
import { CarListCover, CarListTypeChooser, getCarListTypeLabel, getCarListTypeToneClass } from "@/components/cars/car-list-ui"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { APP_BRAND } from "@/lib/brand"
import type { CarListType } from "@/lib/car-lists"
import {
  CARS_CONTROL_SURFACE_CLASS,
  CARS_INPUT_SURFACE_CLASS,
  CARS_PAGE_BACKGROUND_CLASS,
  CARS_PANEL_BACKGROUND_CLASS,
  CARS_PANEL_BACKGROUND_SOFT_CLASS,
  CARS_PANEL_BACKGROUND_STRONG_CLASS,
} from "@/lib/cars-ui"
import { formatSegmentFromCar, getBrandById, getPersonalAverage, getPersonalScore, getPersonalTone, getLivabilityTone, getYearRangeLabel } from "@/lib/cars-mock"
import { useCarListsData } from "@/lib/use-car-lists-data"
import { useCarsData } from "@/lib/use-cars-data"
import { cn } from "@/lib/utils"

export default function CarListsPage() {
  const router = useRouter()
  const { lists, isLoading, error, refresh } = useCarListsData()
  const { brands } = useCarsData()
  const [draftName, setDraftName] = useState("")
  const [draftType, setDraftType] = useState<CarListType>("general")
  const [draftPinned, setDraftPinned] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const sortedLists = useMemo(() => {
    return [...lists].sort((left, right) => {
      if (left.pinnedFlag !== right.pinnedFlag) return left.pinnedFlag ? -1 : 1
      if (left.sortOrder !== right.sortOrder) return left.sortOrder - right.sortOrder
      return left.name.localeCompare(right.name)
    })
  }, [lists])

  const pinnedCount = useMemo(() => sortedLists.filter((list) => list.pinnedFlag).length, [sortedLists])
  const hotCount = useMemo(() => sortedLists.filter((list) => list.listType === "hot").length, [sortedLists])
  const compareCount = useMemo(
    () => sortedLists.filter((list) => list.listType === "comparison").length,
    [sortedLists]
  )
  const spotlightLists = sortedLists.slice(0, 3)

  const handleCreate = async () => {
    const name = draftName.trim()
    if (!name) {
      setActionError("List name is required.")
      return
    }
    setActionError(null)
    setIsSaving(true)
    try {
      const created = await createCarList({
        name,
        listType: draftType,
        pinnedFlag: draftPinned,
      })
      setDraftName("")
      setDraftType("general")
      setDraftPinned(false)
      await refresh()
      router.push(`/cars/lists/${created.id}`)
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to create list"
      setActionError(message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async (id: string, name: string) => {
    const confirmed = window.confirm(`Delete ${name}?`)
    if (!confirmed) return
    setActionError(null)
    try {
      await deleteCarList(id)
      await refresh()
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to delete list"
      setActionError(message)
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
            <Link href="/cars">
              <ChevronLeft className="h-5 w-5 drop-shadow-[0_0_6px_hsl(var(--magenta))] transition-transform duration-200 group-hover:-translate-x-0.5" />
            </Link>
          </Button>
          <div className="text-center">
            <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{APP_BRAND.name}</div>
            <h1 className="text-xl font-semibold sm:text-2xl">Lists</h1>
          </div>
          <div className="w-10" />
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
            <CardContent className="space-y-5 p-4 sm:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Collection desk</div>
                  <div className="text-xl font-semibold">Lists</div>
                </div>
                <div className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-[11px] uppercase tracking-[0.22em] text-white/60">
                  {sortedLists.length} total
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className={cn("rounded-[22px] border p-4", CARS_PANEL_BACKGROUND_SOFT_CLASS)}>
                  <div className="text-[10px] uppercase tracking-[0.24em] text-muted-foreground">Pinned</div>
                  <div className="mt-2 text-3xl font-semibold text-white">{pinnedCount}</div>
                </div>
                <div className={cn("rounded-[22px] border p-4", CARS_PANEL_BACKGROUND_SOFT_CLASS)}>
                  <div className="text-[10px] uppercase tracking-[0.24em] text-muted-foreground">Hot</div>
                  <div className="mt-2 text-3xl font-semibold text-amber-200">{hotCount}</div>
                </div>
                <div className={cn("rounded-[22px] border p-4", CARS_PANEL_BACKGROUND_SOFT_CLASS)}>
                  <div className="text-[10px] uppercase tracking-[0.24em] text-muted-foreground">Compare</div>
                  <div className="mt-2 text-3xl font-semibold text-[hsl(var(--magenta))]">{compareCount}</div>
                </div>
              </div>

              {spotlightLists.length > 0 ? (
                <div className="grid gap-3 md:grid-cols-3">
                  {spotlightLists.map((list) => (
                    <Link
                      key={list.id}
                      href={`/cars/lists/${list.id}`}
                      className={cn("overflow-hidden rounded-[24px] border transition hover:border-white/20", CARS_PANEL_BACKGROUND_SOFT_CLASS)}
                    >
                      <CarListCover
                        cars={list.items.map((item) => item.car)}
                        title={list.name}
                        className="aspect-[16/10] rounded-none border-0"
                        overlay={
                          <div className="flex h-full flex-col justify-end gap-2 p-4 sm:flex-row sm:items-end sm:justify-between">
                            <div className="min-w-0">
                              <div className="truncate text-base font-semibold text-white">{list.name}</div>
                              <div className="text-[10px] uppercase tracking-[0.22em] text-white/58">{list.items.length} cars</div>
                            </div>
                            <div className={cn("rounded-full border px-2.5 py-1 text-[10px] uppercase tracking-[0.22em]", getCarListTypeToneClass(list.listType))}>
                              {getCarListTypeLabel(list.listType)}
                            </div>
                          </div>
                        }
                      />
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="rounded-[24px] border border-dashed border-white/10 bg-white/[0.03] px-4 py-10 text-center text-sm text-muted-foreground">
                  No lists yet.
                </div>
              )}
            </CardContent>
          </Card>

          <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
            <CardContent className="space-y-5 p-4 sm:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">New list</div>
                  <div className="text-xl font-semibold">Create</div>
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

              <div className="grid gap-2 sm:grid-cols-3">
                {[
                  { name: "Cross-shop", type: "comparison" as CarListType },
                  { name: "Hot list", type: "hot" as CarListType },
                  { name: "Daily drivers", type: "general" as CarListType },
                ].map((template) => (
                  <button
                    key={template.name}
                    type="button"
                    onClick={() => {
                      setDraftType(template.type)
                      if (!draftName.trim()) setDraftName(template.name)
                    }}
                    className={cn(
                      "rounded-[18px] border px-3 py-3 text-left transition",
                      CARS_PANEL_BACKGROUND_SOFT_CLASS,
                      "hover:border-white/20"
                    )}
                  >
                    <div className="text-sm font-semibold text-white">{template.name}</div>
                    <div className={cn("mt-2 inline-flex rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-[0.22em]", getCarListTypeToneClass(template.type))}>
                      {getCarListTypeLabel(template.type)}
                    </div>
                  </button>
                ))}
              </div>

              <Button
                type="button"
                onClick={() => void handleCreate()}
                disabled={isSaving}
                className="h-11 w-full rounded-[16px] bg-[hsl(var(--magenta))] text-black hover:bg-[hsl(var(--magenta))]/90"
              >
                <Plus className="mr-1.5 h-4 w-4" />
                {isSaving ? "Saving" : "Create list"}
              </Button>

              {actionError ? (
                <div className="rounded-xl border border-rose-400/20 bg-rose-500/10 px-3 py-2 text-sm text-rose-100">
                  {actionError}
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
          <CardContent className="space-y-4 p-4 sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Registry</div>
                <div className="text-lg font-semibold">Saved lists</div>
              </div>
              <div className="text-xs text-muted-foreground">
                {isLoading ? "Loading..." : `${sortedLists.length} lists`}
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {sortedLists.map((list) => {
                const heroCar = list.items[0]?.car
                const heroBrand = heroCar ? getBrandById(heroCar.brandId, brands) : null
                const heroPersonalScore = heroCar ? getPersonalScore(heroCar.ratings) : null
                const heroPersonalTone = heroCar ? getPersonalTone(getPersonalAverage(heroCar.ratings)) : "text-white"
                return (
                  <div key={list.id} className={cn("overflow-hidden rounded-[28px] border", CARS_PANEL_BACKGROUND_SOFT_CLASS)}>
                    <CarListCover
                      cars={list.items.map((item) => item.car)}
                      title={list.name}
                      className="aspect-[16/10] rounded-none border-0"
                      overlay={
                        <div className="flex h-full flex-col justify-between p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className={cn("rounded-full border px-2.5 py-1 text-[10px] uppercase tracking-[0.22em]", getCarListTypeToneClass(list.listType))}>
                              {getCarListTypeLabel(list.listType)}
                            </div>
                            {list.pinnedFlag ? (
                              <div className="rounded-full border border-[hsl(var(--magenta))]/35 bg-[hsl(var(--magenta))]/10 px-2.5 py-1 text-[10px] uppercase tracking-[0.22em] text-[hsl(var(--magenta))]">
                                Pinned
                              </div>
                            ) : null}
                          </div>
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                            <div className="min-w-0">
                              <div className="truncate text-lg font-semibold text-white">{list.name}</div>
                              <div className="text-[10px] uppercase tracking-[0.22em] text-white/58">{list.items.length} cars</div>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div className={cn("rounded-[14px] border px-2.5 py-2 text-center", CARS_PANEL_BACKGROUND_CLASS)}>
                                <div className="text-[9px] uppercase tracking-[0.22em] text-white/42">Personal</div>
                                <div className={cn("text-sm font-semibold", heroPersonalTone)}>{heroPersonalScore ?? "—"}</div>
                              </div>
                              <div className={cn("rounded-[14px] border px-2.5 py-2 text-center", CARS_PANEL_BACKGROUND_CLASS)}>
                                <div className="text-[9px] uppercase tracking-[0.22em] text-white/42">Top</div>
                                <div className="text-sm font-semibold text-white">{heroCar ? getYearRangeLabel(heroCar) : "—"}</div>
                              </div>
                            </div>
                          </div>
                        </div>
                      }
                    />
                    <div className="space-y-4 p-4">
                      <div className="grid grid-cols-3 gap-2">
                        <div className={cn("rounded-[16px] border px-3 py-2", CARS_PANEL_BACKGROUND_CLASS)}>
                          <div className="text-[9px] uppercase tracking-[0.22em] text-white/42">Cars</div>
                          <div className="mt-1 text-base font-semibold text-white">{list.items.length}</div>
                        </div>
                        <div className={cn("rounded-[16px] border px-3 py-2", CARS_PANEL_BACKGROUND_CLASS)}>
                          <div className="text-[9px] uppercase tracking-[0.22em] text-white/42">Type</div>
                          <div className="mt-1 text-base font-semibold text-white">{getCarListTypeLabel(list.listType)}</div>
                        </div>
                        <div className={cn("rounded-[16px] border px-3 py-2", CARS_PANEL_BACKGROUND_CLASS)}>
                          <div className="text-[9px] uppercase tracking-[0.22em] text-white/42">Lead</div>
                          <div className="mt-1 text-base font-semibold text-white">{heroBrand?.name ?? "—"}</div>
                        </div>
                      </div>

                      {heroCar ? (
                        <div className="space-y-2.5">
                          <div className="text-sm font-semibold text-foreground">
                            {[heroBrand?.name, heroCar.model, heroCar.trim].filter(Boolean).join(" ")}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {[formatSegmentFromCar(heroCar), getYearRangeLabel(heroCar)].join(" · ")}
                          </div>
                          <div className="flex flex-wrap gap-2 text-[11px]">
                            <span className={cn("rounded-full border px-2 py-0.5", typeof heroPersonalScore === "number" ? "border-emerald-300/30 bg-emerald-300/10 text-emerald-200" : "border-white/10 bg-white/5 text-muted-foreground")}>
                              Personal {heroPersonalScore ?? "NA"}
                            </span>
                            <span className={cn("rounded-full border border-white/10 bg-white/5 px-2 py-0.5", getLivabilityTone(heroCar.livabilityGrade))}>
                              {heroCar.livabilityGrade ?? "NA"}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-[18px] border border-dashed border-white/10 px-3 py-4 text-sm text-muted-foreground">
                          No cars yet.
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <Button asChild variant="ghost" size="sm" className={cn("flex-1 border", CARS_CONTROL_SURFACE_CLASS)}>
                          <Link href={`/cars/lists/${list.id}`}>Open</Link>
                        </Button>
                        {list.items.length > 0 ? (
                          <Button asChild variant="ghost" size="sm" className={cn("flex-1 border", CARS_CONTROL_SURFACE_CLASS)}>
                            <Link href={`/cars/compare?listId=${list.id}`}>Compare</Link>
                          </Button>
                        ) : (
                          <Button variant="ghost" size="sm" className={cn("flex-1 border", CARS_CONTROL_SURFACE_CLASS)} disabled>
                            Compare
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => void handleDelete(list.id, list.name)}
                          className={cn("border", CARS_CONTROL_SURFACE_CLASS)}
                          aria-label={`Delete ${list.name}`}
                        >
                          <Trash2 className="h-4 w-4 text-rose-200" />
                        </Button>
                      </div>
                      {list.items.length > 1 ? (
                        <div className="flex items-center gap-2">
                          {list.items.slice(0, 3).map((item) => (
                            <div key={item.id} className="h-10 w-10 overflow-hidden rounded-full border border-white/10 bg-black/70">
                              {item.car.photoUrl ? (
                                <img src={item.car.photoUrl} alt={item.car.model} className="h-full w-full object-cover" loading="lazy" />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-[10px] uppercase tracking-[0.12em] text-white/40">
                                  {item.car.model.slice(0, 1)}
                                </div>
                              )}
                            </div>
                          ))}
                          {list.items.length > 3 ? (
                            <div className="rounded-full border border-white/10 bg-white/[0.06] px-3 py-2 text-[11px] text-muted-foreground">
                              +{list.items.length - 3}
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                )
              })}

              {!isLoading && sortedLists.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/10 p-4 text-sm text-muted-foreground">
                  No lists yet.
                </div>
              ) : null}
            </div>

            {error ? <div className="text-sm text-muted-foreground">Data load error: {error}</div> : null}
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
