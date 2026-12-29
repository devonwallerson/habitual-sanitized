"use client"

import { useEffect, useMemo, useState } from "react"
import useSWR from "swr"
import type { MetroRelationType } from "@/app/actions/places"
import { getPlaceEditPayload, setMetroLinks, updatePlaceAtlas } from "@/app/actions/places"
import { useAuth } from "@/components/auth-provider"
import PlaceBadges from "@/components/places/place-badges"
import PlaceCover from "@/components/places/place-cover"
import PlaceEditSection from "@/components/places/place-edit-section"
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
import { cn } from "@/lib/utils"
import { ATLAS_EYEBROW, ATLAS_PAGE_BACKGROUND, ATLAS_PANEL, ATLAS_PANEL_MUTED, formatPlaceTypeLabel } from "@/lib/place-atlas"
import { EMPTY_PLACE_AI_VALUES, PLACE_AI_SCORE_FIELDS } from "@/lib/place-ai"
import { CITY_TYPE_OPTIONS, POI_SUBTYPE_OPTIONS, type CityType, type PoiSubtype, type ResidencyStatus } from "@/lib/places"

type PlaceEditPageProps = {
  placeId: string
}

type MetroDraft = {
  id: string
  principal_city_id: string
  relation_type: MetroRelationType
}

type DraftState = {
  name: string
  slug: string
  summary: string
  coverImageUrl: string
  parentId: string | null
  residencyStatus: ResidencyStatus | null
  isHome: boolean
  isOvernight: boolean
  isFrequent: boolean
  isDestination: boolean
  isVacation: boolean
  notes: string
  livabilityGrade: string | null
  cityType: CityType | null
  poiSubtype: PoiSubtype | null
  airportCode: string
  vacationScore: string
  ratingAesthetics: string
  ratingWalkability: string
  ratingCarFeasibility: string
  ratingSafety: string
  ratingTransit: string
  ratingVibes: string
  ratingLikeability: string
  ratingAffordability: string
  ratingWeather: string
}

const FIELD_CLASS = "h-11 rounded-[18px] border-white/10 bg-black/35 text-white placeholder:text-white/32"
const TEXTAREA_CLASS = "min-h-[132px] rounded-[18px] border-white/10 bg-black/35 text-white placeholder:text-white/32"

const STATUS_TOGGLES: Array<{
  key: keyof Pick<DraftState, "isHome" | "isFrequent" | "isOvernight" | "isDestination" | "isVacation">
  label: string
  description: string
}> = [
  { key: "isHome", label: "Home", description: "Core base layer" },
  { key: "isFrequent", label: "Frequent", description: "Regularly revisited" },
  { key: "isOvernight", label: "Overnight", description: "Stay-over place" },
  { key: "isDestination", label: "Destination", description: "Intentional trip target" },
  { key: "isVacation", label: "Vacation", description: "Escape-coded place" },
]

const toStringValue = (value: number | null | undefined) => (typeof value === "number" ? String(value) : "")
const toNullableNumber = (value: string) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

const normalizeSlug = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

const computeDraftPersonalScore = (draft: DraftState | null) => {
  if (!draft) return null
  const ratings = PLACE_AI_SCORE_FIELDS.map((field) => toNullableNumber(draft[field.key])).filter((value): value is number => value !== null)
  if (ratings.length === 0) return null
  const average = ratings.reduce((sum, value) => sum + value, 0) / ratings.length
  return Math.round((average / 5) * 100)
}

function ToggleCard({
  active,
  label,
  description,
  onClick,
}: {
  active: boolean
  label: string
  description: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-[20px] border px-4 py-4 text-left transition",
        active ? "border-white/20 bg-white/[0.08] text-white" : "border-white/10 bg-white/[0.03] text-white/68 hover:bg-white/[0.05]"
      )}
    >
      <div className="text-sm font-medium">{label}</div>
      <div className="mt-1 text-xs leading-5 text-white/46">{description}</div>
    </button>
  )
}

export default function PlaceEditPage({ placeId }: PlaceEditPageProps) {
  const { user, loading: isAuthLoading } = useAuth()
  const { data, error, isLoading, mutate } = useSWR(
    !isAuthLoading && user ? ["place-edit-payload", placeId] : null,
    () => getPlaceEditPayload(placeId),
    { revalidateOnFocus: false, dedupingInterval: 60000 }
  )

  const [draft, setDraft] = useState<DraftState | null>(null)
  const [metroDrafts, setMetroDrafts] = useState<MetroDraft[]>([])
  const [status, setStatus] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!data?.place) return
    setDraft({
      name: data.place.name,
      slug: data.place.slug ?? "",
      summary: data.place.summary ?? "",
      coverImageUrl: data.place.cover_image_url ?? "",
      parentId: data.place.parent_id ?? null,
      residencyStatus: data.place.residency_status ?? null,
      isHome: Boolean(data.place.is_home),
      isOvernight: Boolean(data.place.is_overnight),
      isFrequent: Boolean(data.place.is_frequent),
      isDestination: Boolean(data.place.is_destination),
      isVacation: Boolean(data.place.is_vacation),
      notes: data.place.notes ?? "",
      livabilityGrade: data.place.livability_grade ?? null,
      cityType: data.place.city_type ?? null,
      poiSubtype: data.place.poi_subtype ?? null,
      airportCode: data.place.airport_code ?? "",
      vacationScore: toStringValue(data.place.vacation_score),
      ratingAesthetics: toStringValue(data.place.rating_aesthetics),
      ratingWalkability: toStringValue(data.place.rating_walkability),
      ratingCarFeasibility: toStringValue(data.place.rating_car_feasibility),
      ratingSafety: toStringValue(data.place.rating_safety),
      ratingTransit: toStringValue(data.place.rating_transit),
      ratingVibes: toStringValue(data.place.rating_vibes),
      ratingLikeability: toStringValue(data.place.rating_likeability),
      ratingAffordability: toStringValue(data.place.rating_affordability),
      ratingWeather: toStringValue(data.place.rating_weather),
    })
    setMetroDrafts(
      (data.metro_links ?? []).map((link) => ({
        id: link.id,
        principal_city_id: link.principal_city_id,
        relation_type: link.relation_type,
      }))
    )
  }, [data])

  const updateDraft = <K extends keyof DraftState>(key: K, value: DraftState[K]) => {
    setDraft((current) => (current ? { ...current, [key]: value } : current))
  }

  const applyScorePatch = (patch: Partial<typeof EMPTY_PLACE_AI_VALUES>) => {
    setDraft((current) => {
      if (!current) return current
      return {
        ...current,
        livabilityGrade: patch.livabilityGrade !== undefined ? patch.livabilityGrade : current.livabilityGrade,
        ratingAesthetics: patch.ratingAesthetics !== undefined ? toStringValue(patch.ratingAesthetics) : current.ratingAesthetics,
        ratingWalkability: patch.ratingWalkability !== undefined ? toStringValue(patch.ratingWalkability) : current.ratingWalkability,
        ratingCarFeasibility:
          patch.ratingCarFeasibility !== undefined ? toStringValue(patch.ratingCarFeasibility) : current.ratingCarFeasibility,
        ratingSafety: patch.ratingSafety !== undefined ? toStringValue(patch.ratingSafety) : current.ratingSafety,
        ratingTransit: patch.ratingTransit !== undefined ? toStringValue(patch.ratingTransit) : current.ratingTransit,
        ratingVibes: patch.ratingVibes !== undefined ? toStringValue(patch.ratingVibes) : current.ratingVibes,
        ratingLikeability: patch.ratingLikeability !== undefined ? toStringValue(patch.ratingLikeability) : current.ratingLikeability,
        ratingAffordability:
          patch.ratingAffordability !== undefined ? toStringValue(patch.ratingAffordability) : current.ratingAffordability,
        ratingWeather: patch.ratingWeather !== undefined ? toStringValue(patch.ratingWeather) : current.ratingWeather,
      }
    })
  }

  const addMetroDraft = () => {
    setMetroDrafts((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        principal_city_id: "",
        relation_type: "suburb",
      },
    ])
  }

  const updateMetroDraft = (id: string, patch: Partial<MetroDraft>) => {
    setMetroDrafts((current) => current.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)))
  }

  const removeMetroDraft = (id: string) => {
    setMetroDrafts((current) => current.filter((entry) => entry.id !== id))
  }

  const draftPersonalScore = useMemo(() => computeDraftPersonalScore(draft), [draft])
  const aiCurrentValues = useMemo(
    () =>
      draft
        ? {
            livabilityGrade: draft.livabilityGrade,
            ratingAesthetics: toNullableNumber(draft.ratingAesthetics),
            ratingWalkability: toNullableNumber(draft.ratingWalkability),
            ratingCarFeasibility: toNullableNumber(draft.ratingCarFeasibility),
            ratingSafety: toNullableNumber(draft.ratingSafety),
            ratingTransit: toNullableNumber(draft.ratingTransit),
            ratingVibes: toNullableNumber(draft.ratingVibes),
            ratingLikeability: toNullableNumber(draft.ratingLikeability),
            ratingAffordability: toNullableNumber(draft.ratingAffordability),
            ratingWeather: toNullableNumber(draft.ratingWeather),
          }
        : EMPTY_PLACE_AI_VALUES,
    [draft]
  )
  const parentLabel = useMemo(() => {
    if (!draft?.parentId) return "No parent"
    return data?.parent_options?.find((option) => option.id === draft.parentId)?.name ?? "Linked parent"
  }, [data?.parent_options, draft?.parentId])

  const handleSave = async () => {
    if (!draft || !data?.place) return
    setIsSaving(true)
    setStatus(null)
    try {
      const result = await updatePlaceAtlas({
        id: data.place.id,
        name: draft.name,
        slug: draft.slug || null,
        summary: draft.summary || null,
        coverImageUrl: draft.coverImageUrl || null,
        parentId: draft.parentId,
        residencyStatus: draft.residencyStatus,
        isHome: draft.isHome,
        isOvernight: draft.isOvernight,
        isFrequent: draft.isFrequent,
        isDestination: draft.isDestination,
        isVacation: draft.isVacation,
        notes: draft.notes || null,
        livabilityGrade: draft.livabilityGrade,
        cityType: draft.cityType,
        poiSubtype: draft.poiSubtype,
        airportCode: draft.airportCode || null,
        vacationScore: toNullableNumber(draft.vacationScore),
        ratingAesthetics: toNullableNumber(draft.ratingAesthetics),
        ratingWalkability: toNullableNumber(draft.ratingWalkability),
        ratingCarFeasibility: toNullableNumber(draft.ratingCarFeasibility),
        ratingSafety: toNullableNumber(draft.ratingSafety),
        ratingTransit: toNullableNumber(draft.ratingTransit),
        ratingVibes: toNullableNumber(draft.ratingVibes),
        ratingLikeability: toNullableNumber(draft.ratingLikeability),
        ratingAffordability: toNullableNumber(draft.ratingAffordability),
        ratingWeather: toNullableNumber(draft.ratingWeather),
      })

      if (["city", "borough", "county"].includes(data.place.place_type)) {
        await setMetroLinks(
          data.place.id,
          metroDrafts
            .filter((entry) => entry.principal_city_id)
            .map((entry) => ({
              principalId: entry.principal_city_id,
              relationType: entry.relation_type,
            }))
        )
      }

      await mutate()
      setStatus(result.optionalFieldsSaved === false ? "Saved. Run the Places atlas SQL pack to activate summary, cover, and slug persistence." : "Place saved.")
    } catch (saveError) {
      console.error("Failed to save place:", saveError)
      setStatus("Failed to save place.")
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <AppShell backgroundClassName={ATLAS_PAGE_BACKGROUND} containerClassName="relative z-10 space-y-6">
      <PageHeader title={data?.place.name ?? "Edit place"} subtitle="Settings" backHref={`/places/${placeId}`} />

      {isLoading ? <div className="rounded-[24px] border border-white/10 bg-black/40 p-4 text-sm text-white/48">Loading editor...</div> : null}
      {error ? <div className="rounded-[24px] border border-rose-400/20 bg-rose-500/10 p-4 text-sm text-rose-100">Failed to load editor.</div> : null}

      {!draft || !data?.place ? null : (
        <>
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.18fr)_360px]">
            <div className="space-y-6">
              <PlaceEditSection title="Identity">
                <div className="grid gap-4 lg:grid-cols-[minmax(0,1.08fr)_320px]">
                  <div className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label>Name</Label>
                        <Input value={draft.name} onChange={(event) => updateDraft("name", event.target.value)} className={FIELD_CLASS} />
                      </div>
                      <div className="space-y-2">
                        <Label>Slug</Label>
                        <Input
                          value={draft.slug}
                          onChange={(event) => updateDraft("slug", normalizeSlug(event.target.value))}
                          placeholder="brooklyn-heights"
                          className={FIELD_CLASS}
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>Summary</Label>
                      <Textarea
                        value={draft.summary}
                        onChange={(event) => updateDraft("summary", event.target.value)}
                        placeholder="A short editorial read on what makes this place worth understanding."
                        className={TEXTAREA_CLASS}
                      />
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label>Cover image URL</Label>
                      <Input
                        value={draft.coverImageUrl}
                        onChange={(event) => updateDraft("coverImageUrl", event.target.value)}
                        placeholder="https://..."
                        className={FIELD_CLASS}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Parent</Label>
                      <Select value={draft.parentId ?? "none"} onValueChange={(value) => updateDraft("parentId", value === "none" ? null : value)}>
                        <SelectTrigger className={FIELD_CLASS}>
                          <SelectValue placeholder="No parent" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">No parent</SelectItem>
                          {(data.parent_options ?? []).map((option) => (
                            <SelectItem key={option.id} value={option.id}>
                              {option.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <div className="text-xs text-white/42">{parentLabel}</div>
                    </div>
                  </div>
                </div>
              </PlaceEditSection>

              <PlaceEditSection title="Atlas behavior">
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {STATUS_TOGGLES.map((toggle) => (
                    <ToggleCard
                      key={toggle.key}
                      active={draft[toggle.key]}
                      label={toggle.label}
                      description={toggle.description}
                      onClick={() => updateDraft(toggle.key, !draft[toggle.key])}
                    />
                  ))}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Residency</Label>
                    <Select
                      value={draft.residencyStatus ?? "none"}
                      onValueChange={(value) => updateDraft("residencyStatus", value === "none" ? null : (value as ResidencyStatus))}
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
              </PlaceEditSection>

              <PlaceEditSection title="Scores">
                <div className="grid gap-4 xl:grid-cols-[220px_minmax(0,1fr)]">
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label>Vacation score</Label>
                      <Input value={draft.vacationScore} onChange={(event) => updateDraft("vacationScore", event.target.value)} placeholder="0-10" className={FIELD_CLASS} />
                    </div>
                    <div className={ATLAS_PANEL_MUTED + " p-4"}>
                      <div className="text-[10px] uppercase tracking-[0.24em] text-white/40">Live Personal estimate</div>
                      <div className="mt-2 text-3xl font-semibold text-white">{draftPersonalScore ?? "NA"}</div>
                    </div>
                  </div>

                  <PlaceScoreEditor
                    draft={{
                      name: draft.name,
                      placeType: data.place.place_type,
                      parentId: draft.parentId,
                      cityType: draft.cityType,
                      poiSubtype: draft.poiSubtype,
                      summary: draft.summary,
                      notes: draft.notes,
                    }}
                    values={aiCurrentValues}
                    onChange={applyScorePatch}
                  />
                </div>
              </PlaceEditSection>

              <PlaceEditSection title="Rendering details">
                <div className="grid gap-4 sm:grid-cols-2">
                  {(data.place.place_type === "city" || data.place.place_type === "borough") ? (
                    <div className="space-y-2">
                      <Label>City type</Label>
                      <Select value={draft.cityType ?? "none"} onValueChange={(value) => updateDraft("cityType", value === "none" ? null : (value as CityType))}>
                        <SelectTrigger className={FIELD_CLASS}>
                          <SelectValue placeholder="No city type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">No city type</SelectItem>
                          {CITY_TYPE_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}

                  {data.place.place_type === "poi" ? (
                    <div className="space-y-2">
                      <Label>POI subtype</Label>
                      <Select
                        value={draft.poiSubtype ?? "none"}
                        onValueChange={(value) => updateDraft("poiSubtype", value === "none" ? null : (value as PoiSubtype))}
                      >
                        <SelectTrigger className={FIELD_CLASS}>
                          <SelectValue placeholder="No subtype" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">No subtype</SelectItem>
                          {POI_SUBTYPE_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}

                  {data.place.place_type === "poi" && draft.poiSubtype === "airport" ? (
                    <div className="space-y-2">
                      <Label>Airport code</Label>
                      <Input
                        value={draft.airportCode}
                        onChange={(event) => updateDraft("airportCode", event.target.value.toUpperCase())}
                        placeholder="JFK"
                        className={FIELD_CLASS}
                      />
                    </div>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label>Notes</Label>
                  <Textarea
                    value={draft.notes}
                    onChange={(event) => updateDraft("notes", event.target.value)}
                    placeholder="Write the longer lived-experience note here."
                    className={TEXTAREA_CLASS}
                  />
                </div>
              </PlaceEditSection>

              {["city", "borough", "county"].includes(data.place.place_type) ? (
                <PlaceEditSection title="Metro">
                  <div className="space-y-3">
                    {metroDrafts.length === 0 ? (
                      <div className="rounded-[20px] border border-dashed border-white/10 px-4 py-5 text-sm text-white/46">
                        No metro links yet. Add the principal-city relationships that make this place legible inside the atlas network.
                      </div>
                    ) : null}
                    {metroDrafts.map((entry) => (
                      <div key={entry.id} className="grid gap-3 rounded-[22px] border border-white/10 bg-white/[0.03] p-4 lg:grid-cols-[minmax(0,1fr)_180px_auto]">
                        <Select
                          value={entry.principal_city_id || "none"}
                          onValueChange={(value) => updateMetroDraft(entry.id, { principal_city_id: value === "none" ? "" : value })}
                        >
                          <SelectTrigger className={FIELD_CLASS}>
                            <SelectValue placeholder="Select principal city" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">No principal city</SelectItem>
                            {(data.principal_options ?? []).map((option) => (
                              <SelectItem key={option.id} value={option.id}>
                                {option.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Select value={entry.relation_type} onValueChange={(value) => updateMetroDraft(entry.id, { relation_type: value as MetroRelationType })}>
                          <SelectTrigger className={FIELD_CLASS}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="suburb">Suburb</SelectItem>
                            <SelectItem value="satellite">Satellite</SelectItem>
                          </SelectContent>
                        </Select>
                        <Button type="button" variant="ghost" className="border border-white/10 bg-black/30 text-white hover:bg-white/10" onClick={() => removeMetroDraft(entry.id)}>
                          Remove
                        </Button>
                      </div>
                    ))}
                    <Button type="button" variant="ghost" className="border border-white/10 bg-black/35 text-white hover:bg-white/10" onClick={addMetroDraft}>
                      Add metro link
                    </Button>
                  </div>
                </PlaceEditSection>
              ) : null}
            </div>

            <div className="self-start space-y-6 xl:sticky xl:top-6">
              <section className={ATLAS_PANEL}>
                <div className="space-y-4 p-4 sm:p-5">
                  <div className={ATLAS_EYEBROW}>Live preview</div>
                  <PlaceCover
                    title={draft.name || "Untitled place"}
                    subtitle={draft.summary || parentLabel}
                    imageUrl={draft.coverImageUrl || null}
                    className="h-56"
                    placeType={data.place.place_type}
                  />
                  <div className="space-y-2">
                    <div className="text-[11px] uppercase tracking-[0.26em] text-white/42">{formatPlaceTypeLabel(data.place.place_type)}</div>
                    <div className="text-2xl font-semibold tracking-tight text-white">{draft.name || "Untitled place"}</div>
                    <div className="text-sm leading-6 text-white/62">
                      {draft.summary || "Give this place a strong summary so the atlas entry reads like a real page, not a raw record."}
                    </div>
                  </div>
                  <PlaceBadges
                    place={{
                      is_home: draft.isHome,
                      residency_status: draft.residencyStatus,
                      is_frequent: draft.isFrequent,
                      is_overnight: draft.isOvernight,
                      is_destination: draft.isDestination,
                      is_vacation: draft.isVacation,
                      poi_subtype: draft.poiSubtype,
                    }}
                  />
                  <PlaceScorePair
                    place={{
                      personal_score: draftPersonalScore,
                      livability_grade: draft.livabilityGrade,
                      vacation_score: toNullableNumber(draft.vacationScore),
                    }}
                  />
                </div>
              </section>
            </div>
          </div>

          <StickyActionBar>
            <div className="flex items-center justify-between gap-3">
              <div className="text-sm text-muted-foreground">{status ?? "Save changes to keep this atlas entry current."}</div>
              <Button onClick={handleSave} disabled={isSaving || !draft.name.trim()}>
                {isSaving ? "Saving..." : "Save place"}
              </Button>
            </div>
          </StickyActionBar>
        </>
      )}
    </AppShell>
  )
}
