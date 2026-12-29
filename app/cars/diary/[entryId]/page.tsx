"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { ChevronLeft, Pencil, Save, Trash2, X } from "lucide-react"
import { StarRating } from "@/components/star-rating"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  CARS_CONTROL_SURFACE_CLASS,
  CARS_INPUT_SURFACE_CLASS,
  CARS_PAGE_BACKGROUND_CLASS,
  CARS_PANEL_BACKGROUND_CLASS,
  CARS_PANEL_BACKGROUND_SOFT_CLASS,
} from "@/lib/cars-ui"
import { cn } from "@/lib/utils"
import { useCarsData } from "@/lib/use-cars-data"
import { useCarDiaryData } from "@/lib/use-car-diary-data"
import { APP_BRAND } from "@/lib/brand"
import {
  CONTEXT_TAGS,
  formatDiaryDate,
  getOwnerAverage,
  getOwnerScore,
  type CarDiaryEntry,
  type DatePrecision,
  type OwnerRatings,
} from "@/lib/car-diary"
import { getBrandById, getPersonalTone } from "@/lib/cars-mock"
import {
  createCarDiaryEntry,
  deleteCarDiaryEntry,
  updateCarDiaryEntry,
} from "@/app/actions/car-diary"

const OWNER_RATING_ROWS = [
  { key: "comfort", label: "Comfort" },
  { key: "longDriveFatigue", label: "Long-drive fatigue" },
  { key: "usability", label: "Usability" },
  { key: "fun", label: "Fun" },
  { key: "preference", label: "Preference" },
] as const

const DATE_PRECISION_OPTIONS: { value: DatePrecision; label: string }[] = [
  { value: "day", label: "Day" },
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
]

const toInputValue = (value: string | null | undefined, precision: DatePrecision) => {
  if (!value) return ""
  if (precision === "month") return value.slice(0, 7)
  if (precision === "year") return value.slice(0, 4)
  return value
}

const fromInputValue = (value: string, precision: DatePrecision) => {
  if (!value) return ""
  if (precision === "month") return `${value}-01`
  if (precision === "year") return `${value}-01-01`
  return value
}

export default function CarDiaryEntryPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const router = useRouter()
  const entryId = typeof params.entryId === "string" ? params.entryId : ""
  const isNew = entryId === "new"
  const preselectCarId = searchParams.get("carId")
  const { cars, brands } = useCarsData()
  const { entries, featureTags, refresh, isLoading: isDiaryLoading } = useCarDiaryData()
  const entry = useMemo(
    () => (isNew ? null : entries.find((item) => item.id === entryId) ?? null),
    [entries, entryId, isNew]
  )
  const [draft, setDraft] = useState<CarDiaryEntry | null>(entry)
  const [isEditing, setIsEditing] = useState(isNew)
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [featureQuery, setFeatureQuery] = useState("")

  useEffect(() => {
    if (entry) {
      setDraft(entry)
      setIsEditing(false)
    }
  }, [entry])

  useEffect(() => {
    if (!isNew) return
    const today = new Date().toISOString().slice(0, 10)
    const currentYear = new Date().getFullYear()
    const fallbackCarId = cars[0]?.id ?? ""
    const carId = preselectCarId && cars.some((car) => car.id === preselectCarId) ? preselectCarId : fallbackCarId
    setDraft({
      id: "new",
      carId,
      vehicleYear: currentYear,
      vehicleName: "",
      ownedFlag: false,
      primaryDailyDriver: false,
      isCurrent: true,
      startDate: today,
      startPrecision: "day",
      endDate: null,
      endPrecision: "day",
      contextTags: [],
      featureTags: [],
      ownerRatings: {},
      ownerNotes: "",
      drivingFeelNotes: "",
    })
    setIsEditing(true)
  }, [isNew, cars, preselectCarId])

  if (!draft) {
    return (
      <main className={cn("min-h-[100svh] overscroll-none", CARS_PAGE_BACKGROUND_CLASS)}>
        <div className="container mx-auto px-4 sm:px-6 py-10">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" asChild className="h-10 w-10 rounded-full border border-white/10">
              <Link href="/cars/diary">
                <ChevronLeft className="h-5 w-5" />
              </Link>
            </Button>
            <div>
              <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{APP_BRAND.name}</div>
              <h1 className="text-xl font-semibold">
                {isNew ? "New diary entry" : isDiaryLoading ? "Loading entry..." : "Entry not found"}
              </h1>
            </div>
          </div>
        </div>
      </main>
    )
  }

  const car = cars.find((item) => item.id === draft.carId) ?? null
  const brand = car ? getBrandById(car.brandId, brands) : null
  const ownerAverage = car ? getOwnerAverage(car.ratings, draft.ownerRatings) : null
  const ownerScore = car ? getOwnerScore(car.ratings, draft.ownerRatings) : null
  const ownerTone = getPersonalTone(ownerAverage)

  const updateDraft = <K extends keyof CarDiaryEntry>(key: K, value: CarDiaryEntry[K]) => {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev))
  }

  const updateOwnerRating = (key: keyof OwnerRatings, value: number | null) => {
    setDraft((prev) => {
      if (!prev) return prev
      const nextValue = value === null ? undefined : value
      return { ...prev, ownerRatings: { ...prev.ownerRatings, [key]: nextValue } }
    })
  }

  const toggleContextTag = (tag: string) => {
    setDraft((prev) => {
      if (!prev) return prev
      const next = prev.contextTags.includes(tag)
        ? prev.contextTags.filter((item) => item !== tag)
        : [...prev.contextTags, tag]
      return { ...prev, contextTags: next }
    })
  }

  const handlePrimaryDailyDriver = (checked: boolean) => {
    updateDraft("primaryDailyDriver", checked)
    if (checked && !draft.contextTags.includes("daily_driver")) {
      updateDraft("contextTags", [...draft.contextTags, "daily_driver"])
    }
  }

  const addFeatureTag = (name: string) => {
    const trimmed = name.trim()
    if (!trimmed) return
    updateDraft("featureTags", Array.from(new Set([...draft.featureTags, trimmed])))
    setFeatureQuery("")
  }

  const removeFeatureTag = (name: string) => {
    updateDraft("featureTags", draft.featureTags.filter((tag) => tag !== name))
  }

  const suggestions = featureTags
    .map((tag) => tag.name)
    .filter((name) => !draft.featureTags.includes(name))
    .filter((name) => name.toLowerCase().includes(featureQuery.trim().toLowerCase()))
    .slice(0, 6)

  const handleSave = async () => {
    setSaveError(null)
    if (!draft.carId) {
      setSaveError("Select a car.")
      return
    }
    if (!draft.startDate) {
      setSaveError("Start date is required.")
      return
    }
    if (!draft.isCurrent && !draft.endDate) {
      setSaveError("End date is required unless this is current.")
      return
    }

    setIsSaving(true)
    try {
      if (isNew) {
        const created = await createCarDiaryEntry(draft)
        await refresh()
        router.push(`/cars/diary/${created.id}`)
        return
      }
      await updateCarDiaryEntry(draft)
      await refresh()
      setIsEditing(false)
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to save entry"
      setSaveError(message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async () => {
    if (isNew) return
    const confirmDelete = window.confirm("Delete this diary entry?")
    if (!confirmDelete) return
    setIsSaving(true)
    try {
      await deleteCarDiaryEntry(draft.id)
      await refresh()
      router.push("/cars/diary")
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to delete entry"
      setSaveError(message)
      setIsSaving(false)
    }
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
            <Link href="/cars/diary">
              <ChevronLeft className="h-5 w-5 drop-shadow-[0_0_6px_hsl(var(--magenta))] transition-transform duration-200 group-hover:-translate-x-0.5" />
            </Link>
          </Button>
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{APP_BRAND.name}</div>
            <h1 className="text-xl sm:text-2xl font-semibold">
              {isNew ? "New diary entry" : `${brand?.name ?? ""} ${car?.model ?? ""}`.trim()}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            {!isEditing ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsEditing(true)}
                className={cn("border", CARS_CONTROL_SURFACE_CLASS)}
              >
                <Pencil className="h-4 w-4 mr-2" />
                Edit
              </Button>
            ) : (
              <>
                <Button variant="ghost" size="sm" onClick={() => setIsEditing(false)} className={cn("border", CARS_CONTROL_SURFACE_CLASS)}>
                  <X className="h-4 w-4 mr-2" />
                  Cancel
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleSave}
                  disabled={isSaving}
                  className={cn("border", CARS_CONTROL_SURFACE_CLASS)}
                >
                  <Save className="h-4 w-4 mr-2" />
                  {isSaving ? "Saving..." : isNew ? "Create" : "Save"}
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Link
            href="/cars"
            className="rounded-full border border-white/10 px-3 py-1 font-medium text-muted-foreground hover:text-foreground"
          >
            Encyclopedia
          </Link>
          <Link
            href="/cars/diary"
            className="rounded-full border border-[hsl(var(--magenta))] bg-white/5 px-3 py-1 font-medium text-[hsl(var(--magenta))]"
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

        {saveError && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm text-red-200">
            {saveError}
          </div>
        )}

        <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
          <CardContent className="p-4 sm:p-6 space-y-4">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="relative h-36 w-full flex-none overflow-hidden rounded-2xl border border-white/10 bg-black/80 md:h-32 md:w-60">
                {car?.photoUrl ? (
                  <img src={car.photoUrl} alt={`${brand?.name ?? "Car"} ${car?.model}`} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Photo</div>
                )}
              </div>
              <div className="flex-1 space-y-3">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Car</Label>
                    <Select
                      value={draft.carId || "placeholder"}
                      onValueChange={(value) => updateDraft("carId", value)}
                      disabled={!isEditing}
                    >
                      <SelectTrigger className={cn("h-9", CARS_INPUT_SURFACE_CLASS)}>
                        <SelectValue placeholder="Select car" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="placeholder" disabled>
                          Select car
                        </SelectItem>
                        {cars.map((option) => {
                          const optionBrand = getBrandById(option.brandId, brands)
                          return (
                            <SelectItem key={option.id} value={option.id}>
                              {[optionBrand?.name, option.model, option.trim].filter(Boolean).join(" ")}
                            </SelectItem>
                          )
                        })}
                      </SelectContent>
                    </Select>
                    {cars.length === 0 && (
                      <div className="text-xs text-muted-foreground">
                        Add cars to the encyclopedia first.
                      </div>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>Vehicle year</Label>
                    <Input
                      type="number"
                      value={draft.vehicleYear}
                      onChange={(event) => updateDraft("vehicleYear", Number(event.target.value))}
                      className={cn("h-9", CARS_INPUT_SURFACE_CLASS)}
                      disabled={!isEditing}
                    />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label>Vehicle name (nickname)</Label>
                    <Input
                      value={draft.vehicleName ?? ""}
                      onChange={(event) => updateDraft("vehicleName", event.target.value)}
                      className={cn("h-9", CARS_INPUT_SURFACE_CLASS)}
                      disabled={!isEditing}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={draft.ownedFlag}
                      onChange={(event) => updateDraft("ownedFlag", event.target.checked)}
                      disabled={!isEditing}
                    />
                    Owned
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={draft.primaryDailyDriver}
                      onChange={(event) => handlePrimaryDailyDriver(event.target.checked)}
                      disabled={!isEditing}
                    />
                    Primary daily driver
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={draft.isCurrent}
                      onChange={(event) => updateDraft("isCurrent", event.target.checked)}
                      disabled={!isEditing}
                    />
                    Current
                  </label>
                </div>
              </div>
              <div className={cn("rounded-2xl border p-4 text-center md:w-48", CARS_PANEL_BACKGROUND_SOFT_CLASS)}>
                <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Owner score</div>
                <div className={cn("text-2xl font-semibold", ownerTone)}>{ownerScore ?? "NA"}</div>
                <div className="text-xs text-muted-foreground">
                  Updated {formatDiaryDate(draft.startDate, draft.startPrecision)}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
          <CardContent className="p-4 sm:p-6 space-y-4">
            <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Owner ratings</div>
            <div className="space-y-3">
              {OWNER_RATING_ROWS.map((row) => {
                const value = draft.ownerRatings[row.key]
                return (
                  <div key={row.key} className="flex items-center justify-between gap-3">
                    <div className="text-sm text-foreground">{row.label}</div>
                    <div className="flex items-center gap-3">
                      <StarRating
                        value={typeof value === "number" ? value : null}
                        onChange={isEditing ? (next) => updateOwnerRating(row.key, next) : undefined}
                        readOnly={!isEditing}
                        size="sm"
                      />
                      <div className="w-10 text-right text-xs text-muted-foreground">{value ?? "NA"}</div>
                    </div>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>

        <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
          <CardContent className="p-4 sm:p-6 space-y-4">
            <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Timeline</div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Start date</Label>
                <div className="flex items-center gap-2">
                  <Select
                    value={draft.startPrecision}
                    onValueChange={(value) => updateDraft("startPrecision", value as DatePrecision)}
                    disabled={!isEditing}
                  >
                    <SelectTrigger className={cn("h-9 w-24", CARS_INPUT_SURFACE_CLASS)}>
                      <SelectValue placeholder="Precision" />
                    </SelectTrigger>
                    <SelectContent>
                      {DATE_PRECISION_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    type={draft.startPrecision === "day" ? "date" : draft.startPrecision === "month" ? "month" : "number"}
                    value={toInputValue(draft.startDate, draft.startPrecision)}
                    onChange={(event) => updateDraft("startDate", fromInputValue(event.target.value, draft.startPrecision))}
                    className={cn("h-9", CARS_INPUT_SURFACE_CLASS)}
                    disabled={!isEditing}
                  />
                </div>
              </div>
              {!draft.isCurrent && (
                <div className="space-y-2">
                  <Label>End date</Label>
                  <div className="flex items-center gap-2">
                    <Select
                      value={draft.endPrecision ?? "day"}
                      onValueChange={(value) => updateDraft("endPrecision", value as DatePrecision)}
                      disabled={!isEditing}
                    >
                      <SelectTrigger className={cn("h-9 w-24", CARS_INPUT_SURFACE_CLASS)}>
                        <SelectValue placeholder="Precision" />
                      </SelectTrigger>
                      <SelectContent>
                        {DATE_PRECISION_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input
                      type={draft.endPrecision === "day" ? "date" : draft.endPrecision === "month" ? "month" : "number"}
                      value={toInputValue(draft.endDate ?? "", draft.endPrecision ?? "day")}
                      onChange={(event) => updateDraft("endDate", fromInputValue(event.target.value, draft.endPrecision ?? "day"))}
                      className={cn("h-9", CARS_INPUT_SURFACE_CLASS)}
                      disabled={!isEditing}
                    />
                  </div>
                </div>
              )}
            </div>
            <div className="text-xs text-muted-foreground">
              Range: {formatDiaryDate(draft.startDate, draft.startPrecision)}{" "}
              {draft.isCurrent ? "- Present" : draft.endDate ? `- ${formatDiaryDate(draft.endDate, draft.endPrecision ?? "day")}` : ""}
            </div>
          </CardContent>
        </Card>

        <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
          <CardContent className="p-4 sm:p-6 space-y-4">
            <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Context tags</div>
            <div className="flex flex-wrap gap-2">
              {CONTEXT_TAGS.map((tag) => {
                const isActive = draft.contextTags.includes(tag.id)
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => toggleContextTag(tag.id)}
                    disabled={!isEditing}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                      isActive
                        ? "border-[hsl(var(--magenta))] text-[hsl(var(--magenta))] bg-white/5"
                        : "border-white/10 text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {tag.label}
                  </button>
                )
              })}
            </div>
          </CardContent>
        </Card>

        <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
          <CardContent className="p-4 sm:p-6 space-y-4">
            <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Feature tags</div>
            <div className="flex flex-wrap gap-2">
              {draft.featureTags.map((tag) => (
                <span key={tag} className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1 text-xs text-muted-foreground">
                  {tag}
                  {isEditing && (
                    <button type="button" onClick={() => removeFeatureTag(tag)} className="text-xs text-muted-foreground hover:text-foreground">
                      x
                    </button>
                  )}
                </span>
              ))}
              {draft.featureTags.length === 0 && (
                <span className="text-xs text-muted-foreground">No features selected.</span>
              )}
            </div>
            {isEditing && (
              <div className="space-y-2">
                <Label>Add features</Label>
                <Input
                  value={featureQuery}
                  onChange={(event) => setFeatureQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault()
                      addFeatureTag(featureQuery)
                    }
                  }}
                  placeholder="Search or add a feature..."
                  className={cn("h-9", CARS_INPUT_SURFACE_CLASS)}
                />
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => addFeatureTag(tag)}
                      className="rounded-full border border-white/10 px-3 py-1 text-xs text-muted-foreground hover:text-foreground"
                    >
                      {tag}
                    </button>
                  ))}
                  {featureQuery.trim() && suggestions.length === 0 && (
                    <button
                      type="button"
                      onClick={() => addFeatureTag(featureQuery)}
                      className="rounded-full border border-white/10 px-3 py-1 text-xs text-muted-foreground hover:text-foreground"
                    >
                      Add &quot;{featureQuery.trim()}&quot;
                    </button>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className={cn(CARS_PANEL_BACKGROUND_CLASS)}>
          <CardContent className="p-4 sm:p-6 space-y-3">
            <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Notes</div>
            <div className="space-y-2">
              <Label>Ownership notes</Label>
              <Textarea
                value={draft.ownerNotes ?? ""}
                onChange={(event) => updateDraft("ownerNotes", event.target.value)}
                placeholder="Add ownership context, quirks, or maintenance notes."
                className={cn("min-h-[120px]", CARS_INPUT_SURFACE_CLASS)}
                disabled={!isEditing}
              />
            </div>
            <div className="space-y-2">
              <Label>Driving feel notes</Label>
              <Textarea
                value={draft.drivingFeelNotes ?? ""}
                onChange={(event) => updateDraft("drivingFeelNotes", event.target.value)}
                placeholder="Steering feel, ride quality, and driving impressions."
                className={cn("min-h-[120px]", CARS_INPUT_SURFACE_CLASS)}
                disabled={!isEditing}
              />
            </div>
          </CardContent>
        </Card>

        {!isNew && (
          <Button
            variant="ghost"
            size="sm"
            onClick={handleDelete}
            disabled={isSaving}
            className="w-full border border-red-500/40 bg-red-500/10 text-red-200 hover:bg-red-500/20"
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Delete entry
          </Button>
        )}
      </div>
    </main>
  )
}
