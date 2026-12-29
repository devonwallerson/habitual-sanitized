"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import useSWR from "swr"
import { createPlace, getPlaces, type PlaceRow } from "@/app/actions/places"
import { useAuth } from "@/components/auth-provider"
import PlaceBadges from "@/components/places/place-badges"
import PlaceCover from "@/components/places/place-cover"
import PlaceScoreEditor from "@/components/places/place-score-editor"
import PlaceScorePair from "@/components/places/place-score-pair"
import { AppShell } from "@/components/ui/app-shell"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PageHeader } from "@/components/ui/page-header"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { StickyActionBar } from "@/components/ui/sticky-action-bar"
import { Textarea } from "@/components/ui/textarea"
import { ATLAS_PAGE_BACKGROUND, formatPlaceTypeLabel } from "@/lib/place-atlas"
import { EMPTY_PLACE_AI_VALUES, PLACE_AI_SCORE_FIELDS, type PlaceAiCurrentValues } from "@/lib/place-ai"
import {
  CITY_TYPE_OPTIONS,
  PLACE_PARENT_RULES,
  POI_SUBTYPE_OPTIONS,
  isValidParentType,
  type CityType,
  type PlaceType,
  type PoiSubtype,
  type ResidencyStatus,
} from "@/lib/places"
import { cn } from "@/lib/utils"

const FIELD_CLASS = "h-10 rounded-xl border-white/10 bg-black/35 text-white placeholder:text-white/32"
const TEXTAREA_CLASS = "min-h-[112px] rounded-xl border-white/10 bg-black/35 text-white placeholder:text-white/32"
const SHELL_SURFACE = "overflow-hidden rounded-[22px] border border-white/8 bg-black/30 backdrop-blur-sm"

type CreateFlags = {
  residencyStatus: ResidencyStatus | null
  isOvernight: boolean
  isFrequent: boolean
  isDestination: boolean
  isVacation: boolean
}

const FLAG_OPTIONS: Array<{ key: keyof Omit<CreateFlags, "residencyStatus">; label: string }> = [
  { key: "isFrequent", label: "Frequent" },
  { key: "isOvernight", label: "Overnight" },
  { key: "isDestination", label: "Destination" },
  { key: "isVacation", label: "Vacation" },
]

const computePersonalScore = (values: PlaceAiCurrentValues) => {
  const ratings = PLACE_AI_SCORE_FIELDS.map((field) => values[field.key]).filter((value): value is number => typeof value === "number")
  if (ratings.length === 0) return null
  const average = ratings.reduce((sum, value) => sum + value, 0) / ratings.length
  return Math.round((average / 5) * 100)
}

const getParentLabel = (place: PlaceRow | null) => {
  if (!place) return "Top-level atlas entry"
  return `${place.name} · ${formatPlaceTypeLabel(place.place_type)}`
}

function FlagChip({
  active,
  label,
  onClick,
}: {
  active: boolean
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1.5 text-[11px] uppercase tracking-[0.22em] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-black",
        active ? "border-white/18 bg-white/[0.09] text-white" : "border-white/10 bg-white/[0.03] text-white/52 hover:bg-white/[0.06] hover:text-white"
      )}
      aria-pressed={active}
    >
      {label}
    </button>
  )
}

export default function PlaceNewPage() {
  const router = useRouter()
  const { user, loading: isAuthLoading } = useAuth()

  const { data: places = [], error, isLoading } = useSWR<PlaceRow[]>(
    !isAuthLoading && user ? "places-create-parent-options" : null,
    () => getPlaces(),
    { revalidateOnFocus: false, dedupingInterval: 60000 }
  )

  const [placeType, setPlaceType] = useState<PlaceType>("city")
  const [name, setName] = useState("")
  const [parentId, setParentId] = useState<string | null>(null)
  const [summary, setSummary] = useState("")
  const [cityType, setCityType] = useState<CityType | null>(null)
  const [poiSubtype, setPoiSubtype] = useState<PoiSubtype | null>(null)
  const [airportCode, setAirportCode] = useState("")
  const [notes, setNotes] = useState("")
  const [flags, setFlags] = useState<CreateFlags>({
    residencyStatus: null,
    isOvernight: false,
    isFrequent: false,
    isDestination: false,
    isVacation: false,
  })
  const [scores, setScores] = useState<PlaceAiCurrentValues>(EMPTY_PLACE_AI_VALUES)
  const [status, setStatus] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const validParentOptions = useMemo(
    () => places.filter((place) => isValidParentType(placeType, place.place_type)),
    [placeType, places]
  )

  const parent = useMemo(() => places.find((place) => place.id === parentId) ?? null, [parentId, places])
  const personalScore = useMemo(() => computePersonalScore(scores), [scores])

  const requiresParent = PLACE_PARENT_RULES[placeType].length > 0
  const createDisabled =
    isSaving ||
    !name.trim() ||
    (requiresParent && !parentId) ||
    (placeType === "poi" && !poiSubtype) ||
    (placeType === "poi" && poiSubtype === "airport" && !airportCode.trim())

  const previewSummary =
    summary.trim() ||
    (requiresParent && !parent
      ? `Needs a ${PLACE_PARENT_RULES[placeType].join(" / ")} parent.`
      : parent
        ? `Lives under ${parent.name} in the atlas hierarchy.`
        : "Top-level atlas entry.")

  const handleSave = async () => {
    if (createDisabled) return
    setIsSaving(true)
    setStatus(null)

    try {
      const created = await createPlace({
        name,
        placeType,
        parentId,
        summary: summary.trim() || null,
        poiSubtype: placeType === "poi" ? poiSubtype : null,
        airportCode: placeType === "poi" && poiSubtype === "airport" ? airportCode.trim().toUpperCase() : null,
        residencyStatus: flags.residencyStatus,
        isOvernight: flags.isOvernight,
        isFrequent: flags.isFrequent,
        isDestination: flags.isDestination,
        isVacation: flags.isVacation,
        notes: notes.trim() || null,
        livabilityGrade: scores.livabilityGrade,
        ratingAesthetics: scores.ratingAesthetics,
        ratingWalkability: scores.ratingWalkability,
        ratingCarFeasibility: scores.ratingCarFeasibility,
        ratingSafety: scores.ratingSafety,
        ratingTransit: scores.ratingTransit,
        ratingVibes: scores.ratingVibes,
        ratingLikeability: scores.ratingLikeability,
        ratingAffordability: scores.ratingAffordability,
        ratingWeather: scores.ratingWeather,
        cityType: placeType === "city" || placeType === "borough" ? cityType : null,
      })

      router.push(`/places/${created.id}`)
    } catch (saveError) {
      console.error("Failed to create place:", saveError)
      setStatus("Failed to create place.")
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <AppShell backgroundClassName={ATLAS_PAGE_BACKGROUND} containerClassName="relative z-10 space-y-5">
      <PageHeader title="New place" subtitle="Atlas entry" backHref="/places" />

      {isLoading ? <div className="rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm text-white/48">Loading place options...</div> : null}
      {error ? <div className="rounded-xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">Failed to load place options.</div> : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className={SHELL_SURFACE}>
          <div className="px-4 py-4 sm:px-5">
            <div className="flex flex-wrap gap-2">
              {(["country", "state", "county", "city", "borough", "neighborhood", "poi"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => {
                    setPlaceType(option)
                    setParentId((current) => {
                      const nextParent = places.find((place) => place.id === current) ?? null
                      return nextParent && isValidParentType(option, nextParent.place_type) ? current : null
                    })
                    if (option !== "city" && option !== "borough") setCityType(null)
                    if (option !== "poi") {
                      setPoiSubtype(null)
                      setAirportCode("")
                      setNotes("")
                    }
                  }}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-[11px] uppercase tracking-[0.22em] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-black",
                    placeType === option
                      ? "border-white/18 bg-white/[0.09] text-white"
                      : "border-white/10 bg-white/[0.03] text-white/52 hover:bg-white/[0.06] hover:text-white"
                  )}
                  aria-pressed={placeType === option}
                >
                  {formatPlaceTypeLabel(option)}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-white/8 px-4 py-4 sm:px-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="place-name">Name</Label>
                <Input
                  id="place-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="University Heights"
                  className={FIELD_CLASS}
                />
              </div>

              <div className="space-y-2">
                <Label>{requiresParent ? "Parent" : "Parent (optional)"}</Label>
                <Select value={parentId ?? "none"} onValueChange={(value) => setParentId(value === "none" ? null : value)}>
                  <SelectTrigger className={FIELD_CLASS}>
                    <SelectValue placeholder={requiresParent ? "Select parent" : "None"} />
                  </SelectTrigger>
                  <SelectContent>
                    {!requiresParent ? <SelectItem value="none">None</SelectItem> : null}
                    {validParentOptions.map((option) => (
                      <SelectItem key={option.id} value={option.id}>
                        {getParentLabel(option)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {requiresParent && validParentOptions.length === 0 ? (
                  <div className="text-xs text-white/42">Add a {PLACE_PARENT_RULES[placeType].join(" / ")} first.</div>
                ) : null}
              </div>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {(placeType === "city" || placeType === "borough") ? (
                <div className="space-y-2">
                  <Label>City type</Label>
                  <Select value={cityType ?? "none"} onValueChange={(value) => setCityType(value === "none" ? null : (value as CityType))}>
                    <SelectTrigger className={FIELD_CLASS}>
                      <SelectValue placeholder="No city type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      {CITY_TYPE_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}

              {placeType === "poi" ? (
                <div className="space-y-2">
                  <Label>POI type</Label>
                  <Select value={poiSubtype ?? "none"} onValueChange={(value) => setPoiSubtype(value === "none" ? null : (value as PoiSubtype))}>
                    <SelectTrigger className={FIELD_CLASS}>
                      <SelectValue placeholder="Select type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Select type</SelectItem>
                      {POI_SUBTYPE_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}

              <div className="space-y-2">
                <Label>Residency</Label>
                <Select
                  value={flags.residencyStatus ?? "none"}
                  onValueChange={(value) => setFlags((current) => ({ ...current, residencyStatus: value === "none" ? null : (value as ResidencyStatus) }))}
                >
                  <SelectTrigger className={FIELD_CLASS}>
                    <SelectValue placeholder="None" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    <SelectItem value="current">Current</SelectItem>
                    <SelectItem value="previous">Previous</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <Label>Summary</Label>
              <Textarea
                value={summary}
                onChange={(event) => setSummary(event.target.value)}
                placeholder="A short editorial read on why this place matters."
                className={TEXTAREA_CLASS}
              />
            </div>
          </div>

          <div className="border-t border-white/8 px-4 py-4 sm:px-5">
            <PlaceScoreEditor
              draft={{
                name,
                placeType,
                parentId,
                cityType,
                poiSubtype,
                summary,
                notes,
              }}
              values={scores}
              onChange={(patch) => setScores((current) => ({ ...current, ...patch }))}
              livabilityLabel={placeType === "poi" ? "Utility" : "Livability"}
              gridClassName="xl:grid-cols-2"
            />
          </div>

          {placeType === "poi" ? (
            <div className="border-t border-white/8 px-4 py-4 sm:px-5">
              <div className="grid gap-4 md:grid-cols-2">
                {poiSubtype === "airport" ? (
                  <div className="space-y-2">
                    <Label>Airport code</Label>
                    <Input
                      value={airportCode}
                      onChange={(event) => setAirportCode(event.target.value.toUpperCase())}
                      placeholder="JFK"
                      maxLength={4}
                      className={FIELD_CLASS}
                    />
                  </div>
                ) : null}

                <div className="space-y-2 md:col-span-2">
                  <Label>Notes</Label>
                  <Textarea
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Anything small but useful about the POI."
                    className={TEXTAREA_CLASS}
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {FLAG_OPTIONS.map((option) => (
                  <FlagChip
                    key={option.key}
                    active={flags[option.key]}
                    label={option.label}
                    onClick={() => setFlags((current) => ({ ...current, [option.key]: !current[option.key] }))}
                  />
                ))}
              </div>
            </div>
          ) : null}
        </section>

        <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
          <section className={SHELL_SURFACE}>
            <div className="space-y-4 p-4">
              <PlaceCover
                title={name.trim() || "Untitled place"}
                subtitle={getParentLabel(parent)}
                imageUrl={null}
                className="h-44"
                placeType={placeType}
              />
              <div className="space-y-2">
                <div className="text-[11px] uppercase tracking-[0.24em] text-white/36">{formatPlaceTypeLabel(placeType)}</div>
                <div className="text-2xl font-semibold tracking-tight text-white">{name.trim() || "Untitled place"}</div>
                <p className="text-sm leading-6 text-white/60">{previewSummary}</p>
              </div>
              <PlaceBadges
                place={{
                  is_home: false,
                  residency_status: flags.residencyStatus,
                  is_frequent: flags.isFrequent,
                  is_overnight: flags.isOvernight,
                  is_destination: flags.isDestination,
                  is_vacation: flags.isVacation,
                  poi_subtype: poiSubtype,
                }}
              />
              <PlaceScorePair
                place={{
                  personal_score: personalScore,
                  livability_grade: scores.livabilityGrade,
                  vacation_score: null,
                }}
                compact
              />
            </div>
          </section>
        </aside>
      </div>

      <StickyActionBar>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm text-white/52">{status ?? "Create the atlas entry and refine it after save."}</div>
          <Button onClick={handleSave} disabled={createDisabled}>
            {isSaving ? "Creating..." : "Create place"}
          </Button>
        </div>
      </StickyActionBar>
    </AppShell>
  )
}
