"use server"

import { createClient } from "@/lib/supabase-server"
import type { CarDiaryEntry, CarFeatureTag, DatePrecision, OwnerRatings } from "@/lib/car-diary"

export interface CarDiaryEntryRow {
  id: string
  car_id: string
  vehicle_year: number
  vehicle_name: string | null
  owned_flag: boolean
  primary_daily_driver: boolean
  is_current: boolean
  start_date: string
  start_precision: DatePrecision
  end_date: string | null
  end_precision: DatePrecision | null
  context_tags: string[] | null
  feature_tags: string[] | null
  owner_rating_comfort: number | null
  owner_rating_long_drive_fatigue: number | null
  owner_rating_usability: number | null
  owner_rating_fun: number | null
  owner_rating_preference: number | null
  owner_notes: string | null
  driving_feel_notes: string | null
  created_at: string
  updated_at: string
}

export interface CarFeatureTagRow {
  id: string
  name: string
}

const mapEntryRow = (row: CarDiaryEntryRow): CarDiaryEntry => ({
  id: row.id,
  carId: row.car_id,
  vehicleYear: row.vehicle_year,
  vehicleName: row.vehicle_name ?? undefined,
  ownedFlag: row.owned_flag,
  primaryDailyDriver: row.primary_daily_driver,
  isCurrent: row.is_current,
  startDate: row.start_date,
  startPrecision: row.start_precision,
  endDate: row.end_date,
  endPrecision: row.end_precision,
  contextTags: row.context_tags ?? [],
  featureTags: row.feature_tags ?? [],
  ownerRatings: {
    comfort: row.owner_rating_comfort ?? undefined,
    longDriveFatigue: row.owner_rating_long_drive_fatigue ?? undefined,
    usability: row.owner_rating_usability ?? undefined,
    fun: row.owner_rating_fun ?? undefined,
    preference: row.owner_rating_preference ?? undefined,
  },
  ownerNotes: row.owner_notes ?? undefined,
  drivingFeelNotes: row.driving_feel_notes ?? undefined,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const mapTagRow = (row: CarFeatureTagRow): CarFeatureTag => ({
  id: row.id,
  name: row.name,
})

const normalizeTags = (tags: string[]) =>
  Array.from(new Set(tags.map((tag) => tag.trim()).filter(Boolean)))

const buildOwnerRatings = (ratings: OwnerRatings) => ({
  owner_rating_comfort: ratings.comfort ?? null,
  owner_rating_long_drive_fatigue: ratings.longDriveFatigue ?? null,
  owner_rating_usability: ratings.usability ?? null,
  owner_rating_fun: ratings.fun ?? null,
  owner_rating_preference: ratings.preference ?? null,
})

const buildEntryPayload = (entry: CarDiaryEntry) => ({
  car_id: entry.carId,
  vehicle_year: entry.vehicleYear,
  vehicle_name: entry.vehicleName?.trim() || null,
  owned_flag: entry.ownedFlag,
  primary_daily_driver: entry.primaryDailyDriver,
  is_current: entry.isCurrent,
  start_date: entry.startDate,
  start_precision: entry.startPrecision,
  end_date: entry.isCurrent ? null : entry.endDate ?? null,
  end_precision: entry.isCurrent ? null : entry.endPrecision ?? null,
  context_tags: normalizeTags(entry.contextTags),
  feature_tags: normalizeTags(entry.featureTags),
  ...buildOwnerRatings(entry.ownerRatings),
  owner_notes: entry.ownerNotes?.trim() || null,
  driving_feel_notes: entry.drivingFeelNotes?.trim() || null,
})

async function requireUser() {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) {
    throw new Error("Not authenticated")
  }
  return { supabase, user }
}

async function upsertFeatureTags(userId: string, tags: string[]) {
  const { supabase } = await requireUser()
  const names = normalizeTags(tags)
  if (names.length === 0) return
  const payload = names.map((name) => ({ user_id: userId, name }))
  const { error } = await supabase.from("car_feature_tags").upsert(payload, { onConflict: "user_id,name" })
  if (error) {
    throw error
  }
}

export async function getCarFeatureTags(): Promise<CarFeatureTag[]> {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("car_feature_tags")
    .select("id, name")
    .eq("user_id", user.id)
    .order("name", { ascending: true })

  if (error) {
    throw error
  }

  return ((data as CarFeatureTagRow[]) || []).map(mapTagRow)
}

export async function getCarDiaryEntries(): Promise<CarDiaryEntry[]> {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("car_diary_entries")
    .select(
      "id, car_id, vehicle_year, vehicle_name, owned_flag, primary_daily_driver, is_current, start_date, start_precision, end_date, end_precision, context_tags, feature_tags, owner_rating_comfort, owner_rating_long_drive_fatigue, owner_rating_usability, owner_rating_fun, owner_rating_preference, owner_notes, driving_feel_notes, created_at, updated_at"
    )
    .eq("user_id", user.id)
    .order("start_date", { ascending: false })

  if (error) {
    throw error
  }

  return ((data as CarDiaryEntryRow[]) || []).map(mapEntryRow)
}

export async function getCarDiaryEntryById(id: string): Promise<CarDiaryEntry | null> {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("car_diary_entries")
    .select(
      "id, car_id, vehicle_year, vehicle_name, owned_flag, primary_daily_driver, is_current, start_date, start_precision, end_date, end_precision, context_tags, feature_tags, owner_rating_comfort, owner_rating_long_drive_fatigue, owner_rating_usability, owner_rating_fun, owner_rating_preference, owner_notes, driving_feel_notes, created_at, updated_at"
    )
    .eq("user_id", user.id)
    .eq("id", id)
    .single()

  if (error && error.code !== "PGRST116") {
    throw error
  }

  return data ? mapEntryRow(data as CarDiaryEntryRow) : null
}

export async function createCarDiaryEntry(input: CarDiaryEntry): Promise<CarDiaryEntry> {
  const { supabase, user } = await requireUser()
  await upsertFeatureTags(user.id, input.featureTags)
  const payload = buildEntryPayload(input)
  const { data, error } = await supabase
    .from("car_diary_entries")
    .insert({ ...payload, user_id: user.id })
    .select(
      "id, car_id, vehicle_year, vehicle_name, owned_flag, primary_daily_driver, is_current, start_date, start_precision, end_date, end_precision, context_tags, feature_tags, owner_rating_comfort, owner_rating_long_drive_fatigue, owner_rating_usability, owner_rating_fun, owner_rating_preference, owner_notes, driving_feel_notes, created_at, updated_at"
    )
    .single()

  if (error) {
    throw error
  }

  return mapEntryRow(data as CarDiaryEntryRow)
}

export async function updateCarDiaryEntry(input: CarDiaryEntry): Promise<CarDiaryEntry> {
  const { supabase, user } = await requireUser()
  await upsertFeatureTags(user.id, input.featureTags)
  const payload = buildEntryPayload(input)
  const { data, error } = await supabase
    .from("car_diary_entries")
    .update(payload)
    .eq("user_id", user.id)
    .eq("id", input.id)
    .select(
      "id, car_id, vehicle_year, vehicle_name, owned_flag, primary_daily_driver, is_current, start_date, start_precision, end_date, end_precision, context_tags, feature_tags, owner_rating_comfort, owner_rating_long_drive_fatigue, owner_rating_usability, owner_rating_fun, owner_rating_preference, owner_notes, driving_feel_notes, created_at, updated_at"
    )
    .single()

  if (error) {
    throw error
  }

  return mapEntryRow(data as CarDiaryEntryRow)
}

export async function deleteCarDiaryEntry(id: string) {
  const { supabase, user } = await requireUser()
  const { error } = await supabase
    .from("car_diary_entries")
    .delete()
    .eq("user_id", user.id)
    .eq("id", id)

  if (error) {
    throw error
  }

  return { success: true }
}
