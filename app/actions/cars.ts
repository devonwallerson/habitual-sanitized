"use server"

import { createClient } from "@/lib/supabase-server"
import type { Car, CarBrand } from "@/lib/cars-mock"
import { CAR_SELECT_COLUMNS, mapCarRow, type CarRow } from "@/lib/car-records"

export interface CarBrandRow {
  id: string
  name: string
  logo_url: string | null
  notes: string | null
}

const mapBrandRow = (row: CarBrandRow): CarBrand => ({
  id: row.id,
  name: row.name,
  logoUrl: row.logo_url ?? undefined,
})

const validateCarInput = (car: Car) => {
  if (!car.brandId.trim()) {
    throw new Error("Brand is required.")
  }
  if (!car.model.trim()) {
    throw new Error("Model is required.")
  }
  if (!Number.isInteger(car.modelYearStart) || car.modelYearStart < 1950 || car.modelYearStart > 2100) {
    throw new Error("Model year is invalid.")
  }
  if (!car.isCurrent && car.modelYearEnd != null) {
    if (!Number.isInteger(car.modelYearEnd) || car.modelYearEnd < car.modelYearStart || car.modelYearEnd > 2100) {
      throw new Error("Year end is invalid.")
    }
  }
}

const buildCarPayload = (car: Car) => ({
  brand_id: car.brandId,
  model: car.model.trim(),
  trim: car.trim.trim(),
  model_year_start: car.modelYearStart,
  model_year_end: car.isCurrent ? null : car.modelYearEnd ?? null,
  is_current: car.isCurrent,
  generation: car.generation?.trim() || null,
  body_style: car.bodyStyle,
  size_class: car.sizeClass,
  luxury_flag: car.luxuryFlag,
  premium_flag: car.premiumFlag,
  sporty_flag: car.sportyFlag,
  refresh_flag: car.refreshFlag,
  powertrain: car.powertrain,
  drivetrain: car.drivetrain,
  turbocharged_flag: car.turbocharged ?? false,
  supercharged_flag: car.supercharged ?? false,
  engine_displacement: typeof car.engineDisplacement === "number" ? car.engineDisplacement : null,
  engine_cylinders: typeof car.engineCylinders === "number" ? car.engineCylinders : null,
  engine_horsepower: typeof car.horsepower === "number" ? car.horsepower : null,
  engine_torque: typeof car.torque === "number" ? car.torque : null,
  zero_to_sixty: typeof car.zeroToSixty === "number" ? car.zeroToSixty : null,
  mpg_city: typeof car.mpgCity === "number" ? car.mpgCity : null,
  mpg_highway: typeof car.mpgHighway === "number" ? car.mpgHighway : null,
  mpg_combined: typeof car.mpgCombined === "number" ? car.mpgCombined : null,
  value_under_40k_under_40k_miles: car.valueUnder40kUnder40kMiles,
  photo_url: car.photoUrl?.trim() || null,
  notes: car.notes?.trim() || null,
  rating_reliability: car.ratings.reliability ?? null,
  rating_looks_presence: car.ratings.looksPresence ?? null,
  rating_performance: car.ratings.performance ?? null,
  rating_fuel_economy: car.ratings.fuelEconomy ?? null,
  rating_interior_tech: car.ratings.interiorTech ?? null,
  rating_driving_dynamics: car.ratings.drivingDynamics ?? null,
  rating_city_adaptability: car.ratings.cityAdaptability ?? null,
  rating_practicality: car.ratings.practicality ?? null,
  livability_grade: car.livabilityGrade ?? null,
  favorite_flag: car.favoriteFlag ?? false,
})

async function requireUser() {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) {
    throw new Error("Not authenticated")
  }
  return { supabase, user }
}

export async function getCarBrands(): Promise<CarBrand[]> {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("car_brands")
    .select("id, name, logo_url, notes")
    .eq("user_id", user.id)
    .order("name", { ascending: true })

  if (error) {
    throw error
  }

  return ((data as CarBrandRow[]) || []).map(mapBrandRow)
}

export async function createCarBrand(input: { name: string; logoUrl?: string | null; notes?: string | null }) {
  const { supabase, user } = await requireUser()
  const normalizedName = input.name.trim()
  if (!normalizedName) {
    throw new Error("Brand name is required.")
  }
  const { data, error } = await supabase
    .from("car_brands")
    .insert({
      user_id: user.id,
      name: normalizedName,
      logo_url: input.logoUrl?.trim() || null,
      notes: input.notes?.trim() || null,
    })
    .select("id, name, logo_url, notes")
    .single()

  if (error) {
    if (error.code === "23505") {
      const { data: existing, error: existingError } = await supabase
        .from("car_brands")
        .select("id, name, logo_url, notes")
        .eq("user_id", user.id)
        .eq("name", normalizedName)
        .maybeSingle()
      if (!existingError && existing) {
        return mapBrandRow(existing as CarBrandRow)
      }
    }
    throw error
  }

  return mapBrandRow(data as CarBrandRow)
}

export async function updateCarBrand(input: { id: string; name: string; logoUrl?: string | null; notes?: string | null }) {
  const { supabase, user } = await requireUser()
  const normalizedName = input.name.trim()
  if (!normalizedName) {
    throw new Error("Brand name is required.")
  }
  const { error } = await supabase
    .from("car_brands")
    .update({
      name: normalizedName,
      logo_url: input.logoUrl?.trim() || null,
      notes: input.notes?.trim() || null,
    })
    .eq("user_id", user.id)
    .eq("id", input.id)

  if (error) {
    throw error
  }

  return { success: true }
}

export async function deleteCarBrand(id: string) {
  const { supabase, user } = await requireUser()
  const { error } = await supabase
    .from("car_brands")
    .delete()
    .eq("user_id", user.id)
    .eq("id", id)

  if (error) {
    throw error
  }

  return { success: true }
}

export async function getCars(): Promise<Car[]> {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("cars")
    .select(CAR_SELECT_COLUMNS)
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })

  if (error) {
    throw error
  }

  return ((data as CarRow[]) || []).map(mapCarRow)
}

export async function getCarById(id: string): Promise<Car | null> {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("cars")
    .select(CAR_SELECT_COLUMNS)
    .eq("user_id", user.id)
    .eq("id", id)
    .single()

  if (error && error.code !== "PGRST116") {
    throw error
  }

  return data ? mapCarRow(data as CarRow) : null
}

export async function createCar(input: Car): Promise<Car> {
  const { supabase, user } = await requireUser()
  validateCarInput(input)
  const payload = buildCarPayload(input)
  const { data, error } = await supabase
    .from("cars")
    .insert({ ...payload, user_id: user.id })
    .select(CAR_SELECT_COLUMNS)
    .single()

  if (error) {
    throw error
  }

  return mapCarRow(data as CarRow)
}

export async function updateCar(input: Car): Promise<Car> {
  const { supabase, user } = await requireUser()
  validateCarInput(input)
  const payload = buildCarPayload(input)
  const { data, error } = await supabase
    .from("cars")
    .update(payload)
    .eq("user_id", user.id)
    .eq("id", input.id)
    .select(CAR_SELECT_COLUMNS)
    .single()

  if (error) {
    throw error
  }

  return mapCarRow(data as CarRow)
}

export async function deleteCar(id: string) {
  const { supabase, user } = await requireUser()
  const { error } = await supabase
    .from("cars")
    .delete()
    .eq("user_id", user.id)
    .eq("id", id)

  if (error) {
    throw error
  }

  return { success: true }
}
