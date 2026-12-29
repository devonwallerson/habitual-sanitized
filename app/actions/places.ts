"use server"

import { createClient } from "@/lib/supabase-server"
import { computeGymScore, type GymAmenities } from "@/lib/gym-profile"
import { isValidParentType, type CityType, type PlaceType, type PoiSubtype, type ResidencyStatus } from "@/lib/places"

const PLACE_SELECT =
  "id, name, place_type, parent_id, poi_subtype, airport_code, residency_status, is_home, is_overnight, is_frequent, is_destination, notes, livability_grade, rating_aesthetics, rating_walkability, rating_car_feasibility, rating_safety, rating_transit, rating_vibes, rating_likeability, rating_affordability, rating_weather, is_vacation, vacation_score, city_type, summary, cover_image_url, slug"

const PERSONAL_RATING_KEYS = [
  "rating_aesthetics",
  "rating_walkability",
  "rating_car_feasibility",
  "rating_safety",
  "rating_transit",
  "rating_vibes",
  "rating_likeability",
  "rating_affordability",
  "rating_weather",
] as const

type PlaceRatingKey = (typeof PERSONAL_RATING_KEYS)[number]

type PlaceAncestorRow = {
  ancestor_id: string
  descendant_id: string
}

type DailyEntryLocationUsageRow = {
  entry_id: string
  place_id: string
}

type DailyEntryDateRow = {
  id: string
  date: string
}

type GymDetailRow = {
  id: string
  name: string
  brand: string | null
  place_id: string | null
  amenities: GymAmenities | null
}

type GymWorkoutUsageRow = {
  date: string
  program_day: string
}

const isMissingRelationOrColumn = (error: unknown) => {
  if (!error || typeof error !== "object") return false
  const code = "code" in error ? String((error as { code?: unknown }).code ?? "") : ""
  return code === "42P01" || code === "42703" || code === "PGRST205"
}

const normalizeOptionalString = (value: unknown) => (typeof value === "string" ? value : null)

export interface PlaceRow {
  id: string
  name: string
  place_type: PlaceType
  parent_id: string | null
  poi_subtype?: PoiSubtype | null
  airport_code?: string | null
  residency_status?: ResidencyStatus | null
  is_home?: boolean | null
  is_overnight?: boolean | null
  is_frequent?: boolean | null
  is_destination?: boolean | null
  notes?: string | null
  livability_grade?: string | null
  rating_aesthetics?: number | null
  rating_walkability?: number | null
  rating_car_feasibility?: number | null
  rating_safety?: number | null
  rating_transit?: number | null
  rating_vibes?: number | null
  rating_likeability?: number | null
  rating_affordability?: number | null
  rating_weather?: number | null
  is_vacation?: boolean | null
  vacation_score?: number | null
  city_type?: CityType | null
  summary?: string | null
  cover_image_url?: string | null
  slug?: string | null
}

export interface PlaceUsageRow extends PlaceRow {
  tag_count: number
  gym_count: number
}

export interface AirportRow {
  id: string
  name: string
  airport_code: string | null
  parent_id: string | null
}

export type MetroRelationType = "suburb" | "satellite"

export interface MetroLinkRow {
  id: string
  city_id: string
  principal_city_id: string
  relation_type: MetroRelationType
}

export interface PlaceLineageNode {
  id: string
  name: string
  place_type: PlaceType
}

export interface PlaceAtlasUsageSummary {
  direct_tag_count: number
  total_tag_count: number
  direct_day_count: number
  total_day_count: number
  gym_count: number
  first_seen: string | null
  last_seen: string | null
}

export interface PlaceAtlasItem extends PlaceRow {
  lineage: PlaceLineageNode[]
  lineage_label: string
  personal_score: number | null
  usage: PlaceAtlasUsageSummary
}

export interface PlaceAtlasMetroSummary {
  source_place: PlaceAtlasItem
  principal_city: PlaceAtlasItem | null
  linked_places: Array<{
    place: PlaceAtlasItem
    relation_type: MetroRelationType
  }>
}

export interface PlaceAtlasBootstrapData {
  places: PlaceAtlasItem[]
  spotlight: PlaceAtlasItem | null
  recent_places: PlaceAtlasItem[]
  current_places: PlaceAtlasItem[]
  top_metros: Array<{
    principal_city_id: string
    principal_city_name: string
    linked_places: number
    total_tag_count: number
    day_count: number
  }>
  score_debt: PlaceAtlasItem[]
}

export interface PlaceGymProfile {
  id: string
  name: string
  brand: string | null
  amenities: GymAmenities | null
  score: number | null
  workout_visit_count: number
  workout_day_count: number
  first_workout_date: string | null
  last_workout_date: string | null
  top_program_days: Array<{
    day_key: string
    visits: number
  }>
}

export interface PlaceAtlasDetailData {
  place: PlaceAtlasItem
  parent: PlaceAtlasItem | null
  children: PlaceAtlasItem[]
  siblings: PlaceAtlasItem[]
  neighborhood_rankings: PlaceAtlasItem[]
  top_pois: PlaceAtlasItem[]
  gym_profile: PlaceGymProfile | null
  metro: PlaceAtlasMetroSummary | null
  related_places: PlaceAtlasItem[]
}

export interface PlaceEditPayload {
  place: PlaceAtlasItem
  parent_options: PlaceRow[]
  metro_links: MetroLinkRow[]
  principal_options: PlaceRow[]
}

const normalizePlaceRow = (row: Record<string, unknown>): PlaceRow => ({
  id: String(row.id),
  name: String(row.name ?? ""),
  place_type: row.place_type as PlaceType,
  parent_id: (row.parent_id as string | null) ?? null,
  poi_subtype: (row.poi_subtype as PoiSubtype | null) ?? null,
  airport_code: normalizeOptionalString(row.airport_code),
  residency_status: (row.residency_status as ResidencyStatus | null) ?? null,
  is_home: (row.is_home as boolean | null) ?? null,
  is_overnight: (row.is_overnight as boolean | null) ?? null,
  is_frequent: (row.is_frequent as boolean | null) ?? null,
  is_destination: (row.is_destination as boolean | null) ?? null,
  notes: normalizeOptionalString(row.notes),
  livability_grade: normalizeOptionalString(row.livability_grade),
  rating_aesthetics: (row.rating_aesthetics as number | null) ?? null,
  rating_walkability: (row.rating_walkability as number | null) ?? null,
  rating_car_feasibility: (row.rating_car_feasibility as number | null) ?? null,
  rating_safety: (row.rating_safety as number | null) ?? null,
  rating_transit: (row.rating_transit as number | null) ?? null,
  rating_vibes: (row.rating_vibes as number | null) ?? null,
  rating_likeability: (row.rating_likeability as number | null) ?? null,
  rating_affordability: (row.rating_affordability as number | null) ?? null,
  rating_weather: (row.rating_weather as number | null) ?? null,
  is_vacation: (row.is_vacation as boolean | null) ?? null,
  vacation_score: (row.vacation_score as number | null) ?? null,
  city_type: (row.city_type as CityType | null) ?? null,
  summary: normalizeOptionalString(row.summary),
  cover_image_url: normalizeOptionalString(row.cover_image_url),
  slug: normalizeOptionalString(row.slug),
})

const computePersonalScore = (place: PlaceRow) => {
  const ratings = PERSONAL_RATING_KEYS.map((key) => place[key as PlaceRatingKey]).filter(
    (value): value is number => typeof value === "number"
  )

  if (ratings.length === 0) return null
  const average = ratings.reduce((sum, value) => sum + value, 0) / ratings.length
  return Math.round((average / 5) * 100)
}

const getLivabilityNumeric = (grade: string | null | undefined) => {
  switch (grade) {
    case "A+":
      return 100
    case "A":
      return 96
    case "A-":
      return 92
    case "B+":
      return 88
    case "B":
      return 84
    case "B-":
      return 80
    case "C+":
      return 74
    case "C":
      return 70
    case "C-":
      return 66
    case "D+":
      return 60
    case "D":
      return 55
    case "F":
      return 40
    default:
      return null
  }
}

const getAtlasRankScore = (item: PlaceAtlasItem) => {
  const livability = getLivabilityNumeric(item.livability_grade)
  const usageSignal = item.usage.total_tag_count > 0 ? Math.min(22, Math.log2(item.usage.total_tag_count + 1) * 5.25) : 0
  const likeabilitySignal = typeof item.rating_likeability === "number" ? item.rating_likeability * 2 : 0
  const transitSignal = typeof item.rating_transit === "number" ? item.rating_transit * 1.2 : 0

  return (livability ?? 0) * 0.5 + (item.personal_score ?? 0) * 0.38 + usageSignal + likeabilitySignal + transitSignal
}

const buildLineage = (place: PlaceRow, placeMap: Map<string, PlaceRow>) => {
  const lineage: PlaceLineageNode[] = []
  let cursor: PlaceRow | undefined = place
  const visited = new Set<string>()
  while (cursor && !visited.has(cursor.id)) {
    lineage.unshift({
      id: cursor.id,
      name: cursor.name,
      place_type: cursor.place_type,
    })
    visited.add(cursor.id)
    cursor = cursor.parent_id ? placeMap.get(cursor.parent_id) : undefined
  }
  return lineage
}

const sortAtlasItems = (items: PlaceAtlasItem[]) =>
  [...items].sort((a, b) => {
    const rankDelta = getAtlasRankScore(b) - getAtlasRankScore(a)
    if (rankDelta !== 0) return rankDelta
    const livabilityDelta = (getLivabilityNumeric(b.livability_grade) ?? -1) - (getLivabilityNumeric(a.livability_grade) ?? -1)
    if (livabilityDelta !== 0) return livabilityDelta
    const scoreA = a.personal_score ?? -1
    const scoreB = b.personal_score ?? -1
    const scoreDelta = scoreB - scoreA
    if (scoreDelta !== 0) return scoreDelta
    const tagDelta = b.usage.total_tag_count - a.usage.total_tag_count
    if (tagDelta !== 0) return tagDelta
    return a.name.localeCompare(b.name)
  })

const createEmptyUsage = (): PlaceAtlasUsageSummary => ({
  direct_tag_count: 0,
  total_tag_count: 0,
  direct_day_count: 0,
  total_day_count: 0,
  gym_count: 0,
  first_seen: null,
  last_seen: null,
})

const compareDatesDesc = (left: string | null, right: string | null) => {
  if (!left) return 1
  if (!right) return -1
  return right.localeCompare(left)
}

const uniqById = <T extends { id: string }>(items: T[]) => {
  const seen = new Set<string>()
  return items.filter((item) => {
    if (seen.has(item.id)) return false
    seen.add(item.id)
    return true
  })
}

async function getAuthenticatedUser() {
  const supabase = await createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  return { supabase, user }
}

async function fetchAtlasRows(userId: string) {
  const supabase = await createClient()

  const { data: placesData, error: placesError } = await supabase
    .from("places")
    .select("*")
    .eq("user_id", userId)
    .order("name", { ascending: true })

  if (placesError) {
    throw placesError
  }

  const places = ((placesData as Record<string, unknown>[]) ?? []).map(normalizePlaceRow)
  const placeIds = places.map((place) => place.id)

  const [tagsResult, gymsResult, ancestorsResult, metroLinksResult] = await Promise.all([
    placeIds.length > 0
      ? supabase.from("daily_entry_locations").select("entry_id, place_id").in("place_id", placeIds)
      : Promise.resolve({ data: [] as DailyEntryLocationUsageRow[], error: null }),
    placeIds.length > 0
      ? supabase.from("gyms").select("place_id").eq("user_id", userId).in("place_id", placeIds)
      : Promise.resolve({ data: [] as Array<{ place_id: string | null }>, error: null }),
    placeIds.length > 0
      ? supabase.from("place_ancestors").select("ancestor_id, descendant_id").in("descendant_id", placeIds)
      : Promise.resolve({ data: [] as PlaceAncestorRow[], error: null }),
    supabase
      .from("place_metro_links")
      .select("id, city_id, principal_city_id, relation_type")
      .eq("user_id", userId)
      .order("created_at", { ascending: true }),
  ])

  if (tagsResult.error) throw tagsResult.error
  if (gymsResult.error) throw gymsResult.error
  if (ancestorsResult.error && !isMissingRelationOrColumn(ancestorsResult.error)) {
    throw ancestorsResult.error
  }
  if (metroLinksResult.error && !isMissingRelationOrColumn(metroLinksResult.error)) {
    throw metroLinksResult.error
  }

  const locationRows = (tagsResult.data as DailyEntryLocationUsageRow[]) ?? []
  const entryIds = Array.from(new Set(locationRows.map((row) => row.entry_id)))

  const { data: entryDatesData, error: entryDatesError } =
    entryIds.length > 0
      ? await supabase.from("daily_entries").select("id, date").in("id", entryIds)
      : { data: [] as DailyEntryDateRow[], error: null }

  if (entryDatesError) {
    throw entryDatesError
  }

  return {
    places,
    locationRows,
    entryDates: (entryDatesData as DailyEntryDateRow[]) ?? [],
    gymRows: ((gymsResult.data as Array<{ place_id: string | null }>) ?? []).filter(
      (row): row is { place_id: string } => Boolean(row.place_id)
    ),
    ancestorRows: ((ancestorsResult.data as PlaceAncestorRow[]) ?? []),
    metroLinks: ((metroLinksResult.data as MetroLinkRow[]) ?? []).filter(
      (row) => row.city_id !== row.principal_city_id
    ),
  }
}

async function getGymProfileForPlace(params: {
  supabase: Awaited<ReturnType<typeof createClient>>
  userId: string
  placeId: string
}): Promise<PlaceGymProfile | null> {
  const { supabase, userId, placeId } = params

  const { data: gymRows, error: gymError } = await supabase
    .from("gyms")
    .select("id, name, brand, place_id, amenities")
    .eq("user_id", userId)
    .eq("place_id", placeId)
    .order("name", { ascending: true })
    .limit(1)

  if (gymError && !isMissingRelationOrColumn(gymError)) {
    throw gymError
  }

  const gym = ((gymRows as GymDetailRow[] | null) ?? [])[0]
  if (!gym) return null

  const { data: workoutRows, error: workoutError } = await supabase
    .from("workout_entries")
    .select("date, program_day")
    .eq("user_id", userId)
    .eq("gym_id", gym.id)
    .order("date", { ascending: true })

  if (workoutError && !isMissingRelationOrColumn(workoutError)) {
    throw workoutError
  }

  const visits = (workoutRows as GymWorkoutUsageRow[] | null) ?? []
  const uniqueDays = new Set(visits.map((visit) => visit.date))
  const dayCounts = visits.reduce<Map<string, number>>((map, visit) => {
    map.set(visit.program_day, (map.get(visit.program_day) ?? 0) + 1)
    return map
  }, new Map<string, number>())

  const topProgramDays = Array.from(dayCounts.entries())
    .sort((left, right) => {
      const countDelta = right[1] - left[1]
      if (countDelta !== 0) return countDelta
      return left[0].localeCompare(right[0])
    })
    .slice(0, 4)
    .map(([day_key, visits]) => ({ day_key, visits }))

  return {
    id: gym.id,
    name: gym.name,
    brand: gym.brand ?? null,
    amenities: gym.amenities ?? null,
    score: computeGymScore(gym.amenities ?? null),
    workout_visit_count: visits.length,
    workout_day_count: uniqueDays.size,
    first_workout_date: visits[0]?.date ?? null,
    last_workout_date: visits[visits.length - 1]?.date ?? null,
    top_program_days: topProgramDays,
  }
}

function buildAtlasItems(params: {
  places: PlaceRow[]
  locationRows: DailyEntryLocationUsageRow[]
  entryDates: DailyEntryDateRow[]
  gymRows: Array<{ place_id: string }>
  ancestorRows: PlaceAncestorRow[]
}) {
  const { places, locationRows, entryDates, gymRows, ancestorRows } = params
  const placeMap = new Map(places.map((place) => [place.id, place]))
  const childrenByParent = new Map<string, PlaceRow[]>()

  places.forEach((place) => {
    const key = place.parent_id ?? "__root__"
    if (!childrenByParent.has(key)) {
      childrenByParent.set(key, [])
    }
    childrenByParent.get(key)?.push(place)
  })

  childrenByParent.forEach((items) => items.sort((a, b) => a.name.localeCompare(b.name)))

  const ancestorsByDescendant = new Map<string, Set<string>>()
  places.forEach((place) => {
    ancestorsByDescendant.set(place.id, new Set([place.id]))
  })
  ancestorRows.forEach((row) => {
    if (!ancestorsByDescendant.has(row.descendant_id)) {
      ancestorsByDescendant.set(row.descendant_id, new Set([row.descendant_id]))
    }
    ancestorsByDescendant.get(row.descendant_id)?.add(row.ancestor_id)
  })

  const entryDateById = new Map(entryDates.map((row) => [row.id, row.date]))
  const usageByPlace = new Map<string, PlaceAtlasUsageSummary>()
  const directDatesByPlace = new Map<string, Set<string>>()
  const totalDatesByPlace = new Map<string, Set<string>>()

  const ensureUsage = (placeId: string) => {
    if (!usageByPlace.has(placeId)) {
      usageByPlace.set(placeId, createEmptyUsage())
    }
    return usageByPlace.get(placeId)!
  }

  const ensureDateSet = (collection: Map<string, Set<string>>, placeId: string) => {
    if (!collection.has(placeId)) {
      collection.set(placeId, new Set<string>())
    }
    return collection.get(placeId)!
  }

  locationRows.forEach((row) => {
    const date = entryDateById.get(row.entry_id) ?? null
    const targetIds = Array.from(ancestorsByDescendant.get(row.place_id) ?? new Set([row.place_id]))

    const directUsage = ensureUsage(row.place_id)
    directUsage.direct_tag_count += 1
    if (date) {
      ensureDateSet(directDatesByPlace, row.place_id).add(date)
      if (!directUsage.first_seen || date < directUsage.first_seen) {
        directUsage.first_seen = date
      }
      if (!directUsage.last_seen || date > directUsage.last_seen) {
        directUsage.last_seen = date
      }
    }

    targetIds.forEach((targetId) => {
      const usage = ensureUsage(targetId)
      usage.total_tag_count += 1
      if (date) {
        ensureDateSet(totalDatesByPlace, targetId).add(date)
        if (!usage.first_seen || date < usage.first_seen) {
          usage.first_seen = date
        }
        if (!usage.last_seen || date > usage.last_seen) {
          usage.last_seen = date
        }
      }
    })
  })

  usageByPlace.forEach((usage, placeId) => {
    usage.direct_day_count = directDatesByPlace.get(placeId)?.size ?? 0
    usage.total_day_count = totalDatesByPlace.get(placeId)?.size ?? 0
  })

  gymRows.forEach((row) => {
    const targetIds = Array.from(ancestorsByDescendant.get(row.place_id) ?? new Set([row.place_id]))
    targetIds.forEach((targetId) => {
      const usage = ensureUsage(targetId)
      usage.gym_count += 1
    })
  })

  const items = places.map((place) => {
    const usage = usageByPlace.get(place.id) ?? createEmptyUsage()
    const lineage = buildLineage(place, placeMap)
    return {
      ...place,
      lineage,
      lineage_label: lineage.map((entry) => entry.name).join(" / "),
      personal_score: computePersonalScore(place),
      usage,
    } satisfies PlaceAtlasItem
  })

  const itemById = new Map(items.map((item) => [item.id, item]))
  return { items, itemById, childrenByParent }
}

const buildTopMetros = (items: PlaceAtlasItem[], metroLinks: MetroLinkRow[]) => {
  const itemById = new Map(items.map((item) => [item.id, item]))
  const statsByPrincipal = new Map<
    string,
    {
      principal_city_id: string
      principal_city_name: string
      linked_places: Set<string>
      total_tag_count: number
      day_count: number
    }
  >()

  metroLinks.forEach((link) => {
    const principal = itemById.get(link.principal_city_id)
    if (!principal) return
    if (!statsByPrincipal.has(link.principal_city_id)) {
      statsByPrincipal.set(link.principal_city_id, {
        principal_city_id: link.principal_city_id,
        principal_city_name: principal.name,
        linked_places: new Set<string>(),
        total_tag_count: principal.usage.total_tag_count,
        day_count: principal.usage.total_day_count,
      })
    }
    const stats = statsByPrincipal.get(link.principal_city_id)!
    stats.linked_places.add(link.city_id)
    const linkedPlace = itemById.get(link.city_id)
    if (linkedPlace) {
      stats.total_tag_count += linkedPlace.usage.total_tag_count
    }
  })

  return Array.from(statsByPrincipal.values())
    .map((entry) => ({
      principal_city_id: entry.principal_city_id,
      principal_city_name: entry.principal_city_name,
      linked_places: entry.linked_places.size,
      total_tag_count: entry.total_tag_count,
      day_count: entry.day_count,
    }))
    .sort((a, b) => {
      const visitDelta = b.day_count - a.day_count
      if (visitDelta !== 0) return visitDelta
      return a.principal_city_name.localeCompare(b.principal_city_name)
    })
    .slice(0, 6)
}

const buildMetroSummary = (params: {
  place: PlaceAtlasItem
  lineage: PlaceLineageNode[]
  itemById: Map<string, PlaceAtlasItem>
  metroLinks: MetroLinkRow[]
}) => {
  const { place, lineage, itemById, metroLinks } = params
  const metroLinksByCity = new Map<string, MetroLinkRow[]>()
  metroLinks.forEach((link) => {
    if (!metroLinksByCity.has(link.city_id)) {
      metroLinksByCity.set(link.city_id, [])
    }
    metroLinksByCity.get(link.city_id)?.push(link)
  })

  const chainIds = lineage.map((entry) => entry.id).reverse()

  for (const id of chainIds) {
    const outgoingLinks = metroLinksByCity.get(id) ?? []
    if (outgoingLinks.length === 0) continue
    const source = itemById.get(id)
    if (!source) continue
    const principalCity = itemById.get(outgoingLinks[0].principal_city_id) ?? null
    const linkedPlaces = principalCity
      ? metroLinks
          .filter((link) => link.principal_city_id === principalCity.id && link.city_id !== source.id)
          .map((link) => {
            const linkedPlace = itemById.get(link.city_id)
            if (!linkedPlace) return null
            return {
              place: linkedPlace,
              relation_type: link.relation_type,
            }
          })
          .filter((entry): entry is { place: PlaceAtlasItem; relation_type: MetroRelationType } => Boolean(entry))
      : []

    return {
      source_place: source,
      principal_city: principalCity,
      linked_places: linkedPlaces,
    } satisfies PlaceAtlasMetroSummary
  }

  const principalSelf = metroLinks.some((link) => link.principal_city_id === place.id)
  if (principalSelf) {
    return {
      source_place: place,
      principal_city: place,
      linked_places: metroLinks
        .filter((link) => link.principal_city_id === place.id)
        .map((link) => {
          const linkedPlace = itemById.get(link.city_id)
          if (!linkedPlace) return null
          return {
            place: linkedPlace,
            relation_type: link.relation_type,
          }
        })
        .filter((entry): entry is { place: PlaceAtlasItem; relation_type: MetroRelationType } => Boolean(entry)),
    }
  }

  return null
}

export async function getPlaceById(placeId: string): Promise<PlaceRow | null> {
  const { supabase, user } = await getAuthenticatedUser()

  const { data, error } = await supabase
    .from("places")
    .select(PLACE_SELECT)
    .eq("user_id", user.id)
    .eq("id", placeId)
    .single()

  if (error && error.code !== "PGRST116") {
    throw error
  }

  return data ? normalizePlaceRow(data as Record<string, unknown>) : null
}

export async function getPlacesByIds(placeIds: string[]): Promise<PlaceRow[]> {
  if (!placeIds || placeIds.length === 0) return []
  const { supabase, user } = await getAuthenticatedUser()

  const { data, error } = await supabase
    .from("places")
    .select(PLACE_SELECT)
    .eq("user_id", user.id)
    .in("id", placeIds)

  if (error) {
    throw error
  }

  return ((data as Record<string, unknown>[]) ?? []).map(normalizePlaceRow)
}

export async function getPlacesWithAncestorsByIds(placeIds: string[]): Promise<PlaceRow[]> {
  const normalizedIds = Array.from(
    new Set(
      (placeIds ?? []).filter((placeId): placeId is string => typeof placeId === "string" && placeId.length > 0)
    )
  )
  if (normalizedIds.length === 0) return []

  const { supabase, user } = await getAuthenticatedUser()
  const { data: ancestorData, error: ancestorError } = await supabase
    .from("place_ancestors")
    .select("ancestor_id, descendant_id")
    .in("descendant_id", normalizedIds)

  if (ancestorError && !isMissingRelationOrColumn(ancestorError)) {
    throw ancestorError
  }

  const idsToLoad = new Set(normalizedIds)
  ;((ancestorData as PlaceAncestorRow[]) ?? []).forEach((row) => {
    if (row.ancestor_id) {
      idsToLoad.add(row.ancestor_id)
    }
  })

  const { data, error } = await supabase
    .from("places")
    .select(PLACE_SELECT)
    .eq("user_id", user.id)
    .in("id", Array.from(idsToLoad))

  if (error) {
    throw error
  }

  return uniqById(((data as Record<string, unknown>[]) ?? []).map(normalizePlaceRow))
}

export async function getMetroLinks(cityId: string): Promise<MetroLinkRow[]> {
  const { supabase, user } = await getAuthenticatedUser()

  const { data, error } = await supabase
    .from("place_metro_links")
    .select("id, city_id, principal_city_id, relation_type")
    .eq("user_id", user.id)
    .eq("city_id", cityId)
    .order("created_at", { ascending: true })

  if (error) {
    throw error
  }

  return (data as MetroLinkRow[]) || []
}

export async function getAllMetroLinks(): Promise<MetroLinkRow[]> {
  const { supabase, user } = await getAuthenticatedUser()

  const { data, error } = await supabase
    .from("place_metro_links")
    .select("id, city_id, principal_city_id, relation_type")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })

  if (error) {
    throw error
  }

  return ((data as MetroLinkRow[]) || []).filter((row) => row.city_id !== row.principal_city_id)
}

export async function setMetroLinks(
  cityId: string,
  links: { principalId: string; relationType: MetroRelationType }[]
) {
  const { supabase, user } = await getAuthenticatedUser()

  const { error: deleteError } = await supabase
    .from("place_metro_links")
    .delete()
    .eq("user_id", user.id)
    .eq("city_id", cityId)

  if (deleteError) {
    throw deleteError
  }

  const filteredLinks = links.filter((link) => link.principalId && link.principalId !== cityId)
  if (filteredLinks.length === 0) return { success: true }

  const { error: insertError } = await supabase
    .from("place_metro_links")
    .insert(
      filteredLinks.map((link) => ({
        user_id: user.id,
        city_id: cityId,
        principal_city_id: link.principalId,
        relation_type: link.relationType,
      }))
    )

  if (insertError) {
    throw insertError
  }

  return { success: true }
}

export async function getPlaces(): Promise<PlaceRow[]> {
  const { supabase, user } = await getAuthenticatedUser()

  const { data, error } = await supabase
    .from("places")
    .select(PLACE_SELECT)
    .eq("user_id", user.id)
    .order("name", { ascending: true })

  if (error) {
    throw error
  }

  return ((data as Record<string, unknown>[]) ?? []).map(normalizePlaceRow)
}

export async function getPlacesAtlasBootstrap(): Promise<PlaceAtlasBootstrapData> {
  const { user } = await getAuthenticatedUser()
  const { places, locationRows, entryDates, gymRows, ancestorRows, metroLinks } = await fetchAtlasRows(user.id)
  const { items } = buildAtlasItems({ places, locationRows, entryDates, gymRows, ancestorRows })

  const sortedByUsage = sortAtlasItems(items)
  const currentPlaces = items
    .filter((item) => item.is_home || item.residency_status === "current")
    .sort((a, b) => {
      const homeDelta = Number(Boolean(b.is_home)) - Number(Boolean(a.is_home))
      if (homeDelta !== 0) return homeDelta
      return b.usage.total_tag_count - a.usage.total_tag_count
    })

  const recentPlaces = [...items]
    .filter((item) => item.usage.last_seen)
    .sort((a, b) => compareDatesDesc(a.usage.last_seen, b.usage.last_seen))
    .slice(0, 8)

  const scoreDebt = [...items]
    .filter((item) => item.usage.total_tag_count > 0 && (!item.livability_grade || item.personal_score === null))
    .sort((a, b) => b.usage.total_tag_count - a.usage.total_tag_count)
    .slice(0, 8)

  const spotlight =
    sortedByUsage.find((item) => item.personal_score !== null && item.place_type !== "poi") ??
    recentPlaces[0] ??
    currentPlaces[0] ??
    items[0] ??
    null

  return {
    places: items,
    spotlight,
    recent_places: recentPlaces,
    current_places: currentPlaces.slice(0, 8),
    top_metros: buildTopMetros(items, metroLinks),
    score_debt: scoreDebt,
  }
}

export async function getPlaceAtlasDetail(placeId: string): Promise<PlaceAtlasDetailData | null> {
  const { user, supabase } = await getAuthenticatedUser()
  const { places, locationRows, entryDates, gymRows, ancestorRows, metroLinks } = await fetchAtlasRows(user.id)
  const { items, itemById, childrenByParent } = buildAtlasItems({ places, locationRows, entryDates, gymRows, ancestorRows })

  const place = itemById.get(placeId)
  if (!place) return null

  const parent = place.parent_id ? itemById.get(place.parent_id) ?? null : null
  const children = (childrenByParent.get(place.id) ?? [])
    .map((child) => itemById.get(child.id))
    .filter((entry): entry is PlaceAtlasItem => Boolean(entry))

  const siblings = parent
    ? (childrenByParent.get(parent.id) ?? [])
        .map((child) => itemById.get(child.id))
        .filter((entry): entry is PlaceAtlasItem => entry != null)
        .filter((entry) => entry.id !== place.id)
    : []

  const descendants = items.filter((item) => item.lineage.some((node) => node.id === place.id) && item.id !== place.id)

  const neighborhoodRankings = sortAtlasItems(
    descendants.filter((item) => item.place_type === "neighborhood" || item.place_type === "borough")
  ).slice(0, 8)

  const topPois = sortAtlasItems(descendants.filter((item) => item.place_type === "poi")).slice(0, 8)
  const gymProfile =
    place.place_type === "poi" && place.poi_subtype === "gym"
      ? await getGymProfileForPlace({ supabase, userId: user.id, placeId: place.id })
      : null

  const metro = buildMetroSummary({
    place,
    lineage: place.lineage,
    itemById,
    metroLinks,
  })

  const relatedPlaces = uniqById(
    [parent, ...siblings.slice(0, 3), ...children.slice(0, 4), ...(metro?.linked_places.map((entry) => entry.place) ?? [])].filter(
      (entry): entry is PlaceAtlasItem => entry != null
    )
  )
    .filter((entry) => entry.id !== place.id)
    .slice(0, 8)

  return {
    place,
    parent,
    children: sortAtlasItems(children),
    siblings: sortAtlasItems(siblings),
    neighborhood_rankings: neighborhoodRankings,
    top_pois: topPois,
    gym_profile: gymProfile,
    metro,
    related_places: relatedPlaces,
  }
}

export async function getPlaceEditPayload(placeId: string): Promise<PlaceEditPayload | null> {
  const detail = await getPlaceAtlasDetail(placeId)
  if (!detail) return null

  const [allPlaces, metroLinks] = await Promise.all([
    getPlaces(),
    ["city", "borough", "county"].includes(detail.place.place_type) ? getMetroLinks(placeId) : Promise.resolve([]),
  ])

  const parentOptions = allPlaces.filter(
    (candidate) => candidate.id !== placeId && isValidParentType(detail.place.place_type, candidate.place_type)
  )

  const principalOptions = allPlaces.filter(
    (candidate) =>
      candidate.id !== placeId && (candidate.place_type === "city" || candidate.place_type === "borough")
  )

  return {
    place: detail.place,
    parent_options: parentOptions,
    metro_links: metroLinks,
    principal_options: principalOptions,
  }
}

export async function createPlace(input: {
  name: string
  placeType: PlaceType
  parentId?: string | null
  summary?: string | null
  poiSubtype?: PoiSubtype | null
  airportCode?: string | null
  residencyStatus?: ResidencyStatus | null
  isOvernight?: boolean
  isFrequent?: boolean
  isDestination?: boolean
  notes?: string | null
  livabilityGrade?: string | null
  ratingAesthetics?: number | null
  ratingWalkability?: number | null
  ratingCarFeasibility?: number | null
  ratingSafety?: number | null
  ratingTransit?: number | null
  ratingVibes?: number | null
  ratingLikeability?: number | null
  ratingAffordability?: number | null
  ratingWeather?: number | null
  isVacation?: boolean | null
  vacationScore?: number | null
  cityType?: CityType | null
}): Promise<PlaceRow> {
  const { supabase, user } = await getAuthenticatedUser()

  const basePayload = {
    user_id: user.id,
    name: input.name.trim(),
    place_type: input.placeType,
    parent_id: input.parentId ?? null,
    poi_subtype: input.poiSubtype ?? null,
    airport_code: input.airportCode ?? null,
    residency_status: input.residencyStatus ?? null,
    is_overnight: input.isOvernight ?? false,
    is_frequent: input.isFrequent ?? false,
    is_destination: input.isDestination ?? false,
    notes: input.notes ?? null,
    livability_grade: input.livabilityGrade ?? null,
    rating_aesthetics: input.ratingAesthetics ?? null,
    rating_walkability: input.ratingWalkability ?? null,
    rating_car_feasibility: input.ratingCarFeasibility ?? null,
    rating_safety: input.ratingSafety ?? null,
    rating_transit: input.ratingTransit ?? null,
    rating_vibes: input.ratingVibes ?? null,
    rating_likeability: input.ratingLikeability ?? null,
    rating_affordability: input.ratingAffordability ?? null,
    rating_weather: input.ratingWeather ?? null,
    is_vacation: input.isVacation ?? false,
    vacation_score: input.vacationScore ?? null,
    city_type: input.cityType ?? null,
  }

  const extendedPayload = {
    ...basePayload,
    summary: input.summary ?? null,
  }

  let data: Record<string, unknown> | null = null
  const primaryAttempt = await supabase.from("places").insert(extendedPayload).select("*").single()
  if (primaryAttempt.error && isMissingRelationOrColumn(primaryAttempt.error)) {
    const fallbackAttempt = await supabase.from("places").insert(basePayload).select("*").single()
    if (fallbackAttempt.error) {
      throw fallbackAttempt.error
    }
    data = fallbackAttempt.data as Record<string, unknown>
  } else if (primaryAttempt.error) {
    throw primaryAttempt.error
  } else {
    data = primaryAttempt.data as Record<string, unknown>
  }

  return normalizePlaceRow(data)
}

export async function updatePlace(input: {
  id: string
  name: string
  parentId: string | null
  poiSubtype?: PoiSubtype | null
  airportCode?: string | null
  residencyStatus?: ResidencyStatus | null
  isOvernight?: boolean
  isFrequent?: boolean
  isDestination?: boolean
  notes?: string | null
  livabilityGrade?: string | null
  ratingAesthetics?: number | null
  ratingWalkability?: number | null
  ratingCarFeasibility?: number | null
  ratingSafety?: number | null
  ratingTransit?: number | null
  ratingVibes?: number | null
  ratingLikeability?: number | null
  ratingAffordability?: number | null
  ratingWeather?: number | null
  isVacation?: boolean | null
  vacationScore?: number | null
  cityType?: CityType | null
}) {
  const { supabase, user } = await getAuthenticatedUser()

  const { error } = await supabase
    .from("places")
    .update({
      name: input.name.trim(),
      parent_id: input.parentId,
      poi_subtype: input.poiSubtype ?? null,
      airport_code: input.airportCode ?? null,
      residency_status: input.residencyStatus ?? null,
      is_overnight: input.isOvernight ?? false,
      is_frequent: input.isFrequent ?? false,
      is_destination: input.isDestination ?? false,
      notes: input.notes ?? null,
      livability_grade: input.livabilityGrade ?? null,
      rating_aesthetics: input.ratingAesthetics ?? null,
      rating_walkability: input.ratingWalkability ?? null,
      rating_car_feasibility: input.ratingCarFeasibility ?? null,
      rating_safety: input.ratingSafety ?? null,
      rating_transit: input.ratingTransit ?? null,
      rating_vibes: input.ratingVibes ?? null,
      rating_likeability: input.ratingLikeability ?? null,
      rating_affordability: input.ratingAffordability ?? null,
      rating_weather: input.ratingWeather ?? null,
      is_vacation: input.isVacation ?? false,
      vacation_score: input.vacationScore ?? null,
      city_type: input.cityType ?? null,
    })
    .eq("id", input.id)
    .eq("user_id", user.id)

  if (error) {
    throw error
  }

  return { success: true }
}

export async function updatePlaceAtlas(input: {
  id: string
  name: string
  parentId: string | null
  slug?: string | null
  summary?: string | null
  coverImageUrl?: string | null
  poiSubtype?: PoiSubtype | null
  airportCode?: string | null
  residencyStatus?: ResidencyStatus | null
  isHome?: boolean
  isOvernight?: boolean
  isFrequent?: boolean
  isDestination?: boolean
  notes?: string | null
  livabilityGrade?: string | null
  ratingAesthetics?: number | null
  ratingWalkability?: number | null
  ratingCarFeasibility?: number | null
  ratingSafety?: number | null
  ratingTransit?: number | null
  ratingVibes?: number | null
  ratingLikeability?: number | null
  ratingAffordability?: number | null
  ratingWeather?: number | null
  isVacation?: boolean | null
  vacationScore?: number | null
  cityType?: CityType | null
}) {
  const { supabase, user } = await getAuthenticatedUser()

  const basePayload = {
    name: input.name.trim(),
    parent_id: input.parentId,
    poi_subtype: input.poiSubtype ?? null,
    airport_code: input.airportCode ?? null,
    residency_status: input.residencyStatus ?? null,
    is_home: input.isHome ?? false,
    is_overnight: input.isOvernight ?? false,
    is_frequent: input.isFrequent ?? false,
    is_destination: input.isDestination ?? false,
    notes: input.notes ?? null,
    livability_grade: input.livabilityGrade ?? null,
    rating_aesthetics: input.ratingAesthetics ?? null,
    rating_walkability: input.ratingWalkability ?? null,
    rating_car_feasibility: input.ratingCarFeasibility ?? null,
    rating_safety: input.ratingSafety ?? null,
    rating_transit: input.ratingTransit ?? null,
    rating_vibes: input.ratingVibes ?? null,
    rating_likeability: input.ratingLikeability ?? null,
    rating_affordability: input.ratingAffordability ?? null,
    rating_weather: input.ratingWeather ?? null,
    is_vacation: input.isVacation ?? false,
    vacation_score: input.vacationScore ?? null,
    city_type: input.cityType ?? null,
  }

  const extendedPayload = {
    ...basePayload,
    slug: input.slug ?? null,
    summary: input.summary ?? null,
    cover_image_url: input.coverImageUrl ?? null,
  }

  const primaryAttempt = await supabase
    .from("places")
    .update(extendedPayload)
    .eq("id", input.id)
    .eq("user_id", user.id)

  if (primaryAttempt.error && isMissingRelationOrColumn(primaryAttempt.error)) {
    const fallbackAttempt = await supabase
      .from("places")
      .update(basePayload)
      .eq("id", input.id)
      .eq("user_id", user.id)

    if (fallbackAttempt.error) {
      throw fallbackAttempt.error
    }

    return {
      success: true,
      optionalFieldsSaved: false,
    }
  }

  if (primaryAttempt.error) {
    throw primaryAttempt.error
  }

  return {
    success: true,
    optionalFieldsSaved: true,
  }
}

export async function deletePlace(placeId: string) {
  const { supabase, user } = await getAuthenticatedUser()

  const { count, error: countError } = await supabase
    .from("places")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("parent_id", placeId)

  if (countError) {
    throw countError
  }

  if ((count ?? 0) > 0) {
    throw new Error("Place has children")
  }

  const { error } = await supabase.from("places").delete().eq("user_id", user.id).eq("id", placeId)

  if (error) {
    throw error
  }

  return { success: true }
}

export async function getPlacesWithUsage(): Promise<PlaceUsageRow[]> {
  const { user } = await getAuthenticatedUser()
  const { places, locationRows, entryDates, gymRows, ancestorRows } = await fetchAtlasRows(user.id)
  const { items } = buildAtlasItems({ places, locationRows, entryDates, gymRows, ancestorRows })

  return items.map((item) => ({
    ...item,
    tag_count: item.usage.total_tag_count,
    gym_count: item.usage.gym_count,
  }))
}

export async function getAirports(): Promise<AirportRow[]> {
  const { supabase, user } = await getAuthenticatedUser()

  const { data, error } = await supabase
    .from("places")
    .select("id, name, airport_code, parent_id")
    .eq("user_id", user.id)
    .eq("place_type", "poi")
    .eq("poi_subtype", "airport")
    .order("name", { ascending: true })

  if (error) {
    throw error
  }

  return (data as AirportRow[]) || []
}

export async function getDispensaries(): Promise<{ id: string; name: string; parent_id: string | null }[]> {
  const { supabase, user } = await getAuthenticatedUser()

  const { data, error } = await supabase
    .from("places")
    .select("id, name, parent_id")
    .eq("user_id", user.id)
    .eq("place_type", "poi")
    .eq("poi_subtype", "dispensary")
    .order("name", { ascending: true })

  if (error) {
    throw error
  }

  return (data as { id: string; name: string; parent_id: string | null }[]) || []
}
