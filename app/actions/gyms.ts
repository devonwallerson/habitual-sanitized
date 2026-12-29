"use server"

import { createClient } from "@/lib/supabase-server"
import type { PlaceRow } from "@/app/actions/places"
import type { AmenityKey, GymAmenities } from "@/lib/gym-profile"

export type { AmenityKey, GymAmenities } from "@/lib/gym-profile"

export interface GymRow {
  id: string
  name: string
  brand: string | null
  place_id: string | null
  amenities: GymAmenities | null
}

const PLACE_SELECT =
  "id, name, place_type, parent_id, poi_subtype, airport_code, residency_status, is_home, is_overnight, is_frequent, is_destination, notes, livability_grade, rating_aesthetics, rating_walkability, rating_car_feasibility, rating_safety, rating_transit, rating_vibes, rating_likeability, rating_affordability, rating_weather, is_vacation, vacation_score, city_type"

const normalizeForMatch = (value: string | null | undefined) =>
  (value ?? "").trim().toLowerCase().replace(/\s+/g, " ")

const findExactGymMatch = (rows: GymRow[], name: string, brand: string | null) => {
  const normalizedName = normalizeForMatch(name)
  const normalizedBrand = normalizeForMatch(brand)
  return (
    rows.find(
      (row) =>
        normalizeForMatch(row.name) === normalizedName &&
        normalizeForMatch(row.brand) === normalizedBrand
    ) ?? null
  )
}

const findExactPlaceMatch = (rows: PlaceRow[], name: string) => {
  const normalizedName = normalizeForMatch(name)
  return rows.find((row) => normalizeForMatch(row.name) === normalizedName) ?? null
}

export type UpsertGymWithPlaceInput = {
  gymName: string
  brand?: string | null
  parentPlaceId?: string | null
  existingPoiId?: string | null
  createPoi?: {
    name: string
    parentId: string
    notes?: string | null
    livabilityGrade?: string | null
  }
  amenities?: GymAmenities | null
}

export type UpsertGymWithPlaceResult = {
  gym: GymRow
  place: PlaceRow | null
  reused: {
    gym: boolean
    place: boolean
  }
}

export async function getGyms(): Promise<GymRow[]> {
  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { data, error } = await supabase
    .from("gyms")
    .select("id, name, brand, place_id, amenities")
    .eq("user_id", user.id)
    .order("name", { ascending: true })

  if (error) {
    throw error
  }

  return (data as GymRow[]) || []
}

export async function getGymById(id: string): Promise<GymRow | null> {
  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { data, error } = await supabase
    .from("gyms")
    .select("id, name, brand, place_id, amenities")
    .eq("user_id", user.id)
    .eq("id", id)
    .single()

  if (error && error.code !== "PGRST116") {
    throw error
  }

  return (data as GymRow) ?? null
}

export async function getGymsByIds(ids: string[]): Promise<GymRow[]> {
  if (!ids || ids.length === 0) return []
  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { data, error } = await supabase
    .from("gyms")
    .select("id, name, brand, place_id, amenities")
    .eq("user_id", user.id)
    .in("id", ids)

  if (error) {
    throw error
  }

  return (data as GymRow[]) || []
}

export async function createGym(input: {
  name: string
  brand?: string
  placeId?: string | null
  amenities?: GymAmenities | null
}): Promise<GymRow> {
  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { data, error } = await supabase
    .from("gyms")
    .insert({
      user_id: user.id,
      name: input.name.trim(),
      brand: input.brand?.trim() || null,
      place_id: input.placeId ?? null,
      amenities: input.amenities ?? null,
    })
    .select("id, name, brand, place_id, amenities")
    .single()

  if (error) {
    throw error
  }

  return data as GymRow
}

export async function updateGym(input: {
  id: string
  name: string
  brand?: string | null
  placeId?: string | null
  amenities?: GymAmenities | null
}) {
  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { error } = await supabase
    .from("gyms")
    .update({
      name: input.name.trim(),
      brand: input.brand?.trim() || null,
      place_id: input.placeId ?? null,
      amenities: input.amenities ?? null,
    })
    .eq("user_id", user.id)
    .eq("id", input.id)

  if (error) {
    throw error
  }

  return { success: true }
}

export async function upsertGymWithPlace(
  input: UpsertGymWithPlaceInput
): Promise<UpsertGymWithPlaceResult> {
  const supabase = await createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const gymName = input.gymName.trim()
  if (!gymName) {
    throw new Error("Gym name is required")
  }
  const brand = input.brand?.trim() || null

  let reusedPlace = false
  let reusedGym = false
  let place: PlaceRow | null = null

  const preferredParentId = input.createPoi?.parentId ?? input.parentPlaceId ?? null
  const preferredPoiName = input.createPoi?.name?.trim() || gymName

  if (input.existingPoiId) {
    const { data: existingPoi, error: existingPoiError } = await supabase
      .from("places")
      .select(PLACE_SELECT)
      .eq("user_id", user.id)
      .eq("id", input.existingPoiId)
      .maybeSingle()

    if (existingPoiError) {
      throw existingPoiError
    }
    if (existingPoi) {
      place = existingPoi as PlaceRow
      reusedPlace = true
    }
  }

  if (!place && preferredParentId) {
    const { data: siblingPois, error: siblingPoisError } = await supabase
      .from("places")
      .select(PLACE_SELECT)
      .eq("user_id", user.id)
      .eq("place_type", "poi")
      .eq("poi_subtype", "gym")
      .eq("parent_id", preferredParentId)

    if (siblingPoisError) {
      throw siblingPoisError
    }

    const exactPlace = findExactPlaceMatch((siblingPois as PlaceRow[]) ?? [], preferredPoiName)
    if (exactPlace) {
      place = exactPlace
      reusedPlace = true
    } else {
      const { data: createdPoi, error: createPoiError } = await supabase
        .from("places")
        .insert({
          user_id: user.id,
          name: preferredPoiName,
          place_type: "poi",
          parent_id: preferredParentId,
          poi_subtype: "gym",
          notes: input.createPoi?.notes ?? null,
          livability_grade: input.createPoi?.livabilityGrade ?? null,
        })
        .select(PLACE_SELECT)
        .single()

      if (createPoiError) {
        throw createPoiError
      }

      place = createdPoi as PlaceRow
    }
  }

  const gymLookup = supabase
    .from("gyms")
    .select("id, name, brand, place_id, amenities")
    .eq("user_id", user.id)

  if (place?.id) {
    gymLookup.eq("place_id", place.id)
  } else {
    gymLookup.is("place_id", null)
  }

  const { data: gymCandidates, error: gymCandidatesError } = await gymLookup
  if (gymCandidatesError) {
    throw gymCandidatesError
  }

  const exactGym = findExactGymMatch((gymCandidates as GymRow[]) ?? [], gymName, brand)
  if (exactGym) {
    reusedGym = true
    return {
      gym: exactGym,
      place,
      reused: {
        gym: reusedGym,
        place: reusedPlace,
      },
    }
  }

  const { data: createdGym, error: createGymError } = await supabase
    .from("gyms")
    .insert({
      user_id: user.id,
      name: gymName,
      brand,
      place_id: place?.id ?? null,
      amenities: input.amenities ?? null,
    })
    .select("id, name, brand, place_id, amenities")
    .single()

  if (createGymError) {
    throw createGymError
  }

  return {
    gym: createdGym as GymRow,
    place,
    reused: {
      gym: reusedGym,
      place: reusedPlace,
    },
  }
}
