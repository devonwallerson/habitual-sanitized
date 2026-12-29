import type { Car, CarRatings } from "@/lib/cars-mock"

export interface CarRow {
  id: string
  brand_id: string
  model: string
  trim: string
  model_year_start: number
  model_year_end: number | null
  is_current: boolean
  generation: string | null
  body_style: string
  size_class: string
  luxury_flag: boolean
  premium_flag: boolean
  sporty_flag: boolean
  refresh_flag: boolean
  powertrain: string
  drivetrain: string
  turbocharged_flag: boolean
  supercharged_flag: boolean
  engine_displacement: number | null
  engine_cylinders: number | null
  engine_horsepower: number | null
  engine_torque: number | null
  zero_to_sixty: number | null
  mpg_city: number | null
  mpg_highway: number | null
  mpg_combined: number | null
  value_under_40k_under_40k_miles: boolean
  photo_url: string | null
  notes: string | null
  rating_reliability: number | null
  rating_looks_presence: number | null
  rating_performance: number | null
  rating_fuel_economy: number | null
  rating_interior_tech: number | null
  rating_driving_dynamics: number | null
  rating_city_adaptability: number | null
  rating_practicality: number | null
  livability_grade: string | null
  favorite_flag: boolean
}

export const CAR_SELECT_COLUMNS =
  "id, brand_id, model, trim, model_year_start, model_year_end, is_current, generation, body_style, size_class, luxury_flag, premium_flag, sporty_flag, refresh_flag, powertrain, drivetrain, turbocharged_flag, supercharged_flag, engine_displacement, engine_cylinders, engine_horsepower, engine_torque, zero_to_sixty, mpg_city, mpg_highway, mpg_combined, value_under_40k_under_40k_miles, photo_url, notes, rating_reliability, rating_looks_presence, rating_performance, rating_fuel_economy, rating_interior_tech, rating_driving_dynamics, rating_city_adaptability, rating_practicality, livability_grade, favorite_flag"

const mapRatings = (row: CarRow): CarRatings => ({
  reliability: row.rating_reliability ?? undefined,
  looksPresence: row.rating_looks_presence ?? undefined,
  performance: row.rating_performance ?? undefined,
  fuelEconomy: row.rating_fuel_economy ?? undefined,
  interiorTech: row.rating_interior_tech ?? undefined,
  drivingDynamics: row.rating_driving_dynamics ?? undefined,
  cityAdaptability: row.rating_city_adaptability ?? undefined,
  practicality: row.rating_practicality ?? undefined,
})

export const mapCarRow = (row: CarRow): Car => ({
  id: row.id,
  brandId: row.brand_id,
  model: row.model,
  trim: row.trim,
  modelYearStart: row.model_year_start,
  modelYearEnd: row.model_year_end,
  isCurrent: row.is_current,
  generation: row.generation ?? undefined,
  bodyStyle: row.body_style as Car["bodyStyle"],
  sizeClass: row.size_class as Car["sizeClass"],
  luxuryFlag: row.luxury_flag,
  premiumFlag: row.premium_flag,
  sportyFlag: row.sporty_flag,
  refreshFlag: row.refresh_flag,
  powertrain: row.powertrain as Car["powertrain"],
  drivetrain: row.drivetrain as Car["drivetrain"],
  turbocharged: row.turbocharged_flag ?? false,
  supercharged: row.supercharged_flag ?? false,
  engineDisplacement: row.engine_displacement ?? undefined,
  engineCylinders: row.engine_cylinders ?? undefined,
  horsepower: row.engine_horsepower ?? undefined,
  torque: row.engine_torque ?? undefined,
  zeroToSixty: row.zero_to_sixty ?? undefined,
  mpgCity: row.mpg_city ?? undefined,
  mpgHighway: row.mpg_highway ?? undefined,
  mpgCombined: row.mpg_combined ?? undefined,
  valueUnder40kUnder40kMiles: row.value_under_40k_under_40k_miles,
  photoUrl: row.photo_url ?? undefined,
  notes: row.notes ?? undefined,
  ratings: mapRatings(row),
  livabilityGrade: row.livability_grade as Car["livabilityGrade"] | undefined,
  favoriteFlag: row.favorite_flag ?? false,
})
