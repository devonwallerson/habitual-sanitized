export type CarTier = "Base" | "Premium" | "Luxury"
export type CarBodyStyle = "suv" | "sedan" | "coupe" | "hatchback" | "wagon" | "truck" | "convertible"
export type CarSizeClass = "subcompact" | "compact" | "midsize" | "full_size"
export type CarPowertrain = "gas" | "hybrid" | "phev" | "ev"
export type CarDrivetrain = "fwd" | "awd" | "rwd" | "4wd"
export type LivabilityGrade =
  | "A+"
  | "A"
  | "A-"
  | "B+"
  | "B"
  | "B-"
  | "C+"
  | "C"
  | "C-"
  | "D+"
  | "D"
  | "D-"
  | "F"

export type CarRatings = {
  reliability?: number
  looksPresence?: number
  performance?: number
  fuelEconomy?: number
  interiorTech?: number
  drivingDynamics?: number
  cityAdaptability?: number
  practicality?: number
}

export type CarBrand = {
  id: string
  name: string
  logoUrl?: string
}

export type Car = {
  id: string
  brandId: string
  model: string
  trim: string
  modelYearStart: number
  modelYearEnd?: number | null
  isCurrent: boolean
  generation?: string
  bodyStyle: CarBodyStyle
  sizeClass: CarSizeClass
  luxuryFlag: boolean
  premiumFlag: boolean
  sportyFlag: boolean
  refreshFlag: boolean
  powertrain: CarPowertrain
  drivetrain: CarDrivetrain
  turbocharged?: boolean
  supercharged?: boolean
  engineDisplacement?: number
  engineCylinders?: number
  horsepower?: number
  torque?: number
  zeroToSixty?: number
  mpgCity?: number
  mpgHighway?: number
  mpgCombined?: number
  valueUnder40kUnder40kMiles: boolean
  photoUrl?: string
  notes?: string
  ratings: CarRatings
  livabilityGrade?: LivabilityGrade
  favoriteFlag?: boolean
}

export type CarSegment = {
  id: string
  tier: CarTier
  sizeClass: CarSizeClass
  bodyStyle: CarBodyStyle
  count: number
}

export const CAR_BRANDS: CarBrand[] = [
  { id: "bmw", name: "BMW", logoUrl: "https://logo.clearbit.com/bmw.com" },
  { id: "audi", name: "Audi", logoUrl: "https://logo.clearbit.com/audi.com" },
  { id: "mercedes", name: "Mercedes-Benz", logoUrl: "https://logo.clearbit.com/mercedes-benz.com" },
  { id: "lexus", name: "Lexus", logoUrl: "https://logo.clearbit.com/lexus.com" },
  { id: "porsche", name: "Porsche", logoUrl: "https://logo.clearbit.com/porsche.com" },
  { id: "tesla", name: "Tesla", logoUrl: "https://logo.clearbit.com/tesla.com" },
  { id: "honda", name: "Honda", logoUrl: "https://logo.clearbit.com/honda.com" },
  { id: "toyota", name: "Toyota", logoUrl: "https://logo.clearbit.com/toyota.com" },
  { id: "mazda", name: "Mazda", logoUrl: "https://logo.clearbit.com/mazda.com" },
  { id: "hyundai", name: "Hyundai", logoUrl: "https://logo.clearbit.com/hyundai.com" },
  { id: "ford", name: "Ford", logoUrl: "https://logo.clearbit.com/ford.com" },
]

export const CARS: Car[] = [
  {
    id: "bmw-3-series-m340i-xdrive",
    brandId: "bmw",
    model: "3 Series",
    trim: "M340i xDrive",
    modelYearStart: 2019,
    modelYearEnd: null,
    isCurrent: true,
    generation: "G20",
    bodyStyle: "sedan",
    sizeClass: "compact",
    luxuryFlag: true,
    premiumFlag: false,
    sportyFlag: true,
    refreshFlag: true,
    powertrain: "gas",
    drivetrain: "awd",
    zeroToSixty: 4.1,
    mpgCity: 23,
    mpgHighway: 32,
    mpgCombined: 26,
    valueUnder40kUnder40kMiles: false,
    photoUrl:
      "https://images.unsplash.com/photo-1511919884226-fd3cad34687c?auto=format&fit=crop&w=900&q=80",
    ratings: {},
  },
  {
    id: "audi-a4-45-tfsi-premium-plus",
    brandId: "audi",
    model: "A4",
    trim: "45 TFSI Premium Plus",
    modelYearStart: 2020,
    modelYearEnd: null,
    isCurrent: true,
    generation: "B9.5",
    bodyStyle: "sedan",
    sizeClass: "compact",
    luxuryFlag: true,
    premiumFlag: false,
    sportyFlag: false,
    refreshFlag: true,
    powertrain: "gas",
    drivetrain: "awd",
    zeroToSixty: 5.2,
    mpgCity: 24,
    mpgHighway: 31,
    mpgCombined: 27,
    valueUnder40kUnder40kMiles: false,
    ratings: {},
  },
  {
    id: "mercedes-glc-300-4matic",
    brandId: "mercedes",
    model: "GLC",
    trim: "300 4MATIC",
    modelYearStart: 2023,
    modelYearEnd: null,
    isCurrent: true,
    generation: "X254",
    bodyStyle: "suv",
    sizeClass: "compact",
    luxuryFlag: true,
    premiumFlag: false,
    sportyFlag: false,
    refreshFlag: true,
    powertrain: "gas",
    drivetrain: "awd",
    zeroToSixty: 5.9,
    mpgCity: 21,
    mpgHighway: 28,
    mpgCombined: 24,
    valueUnder40kUnder40kMiles: false,
    ratings: {},
  },
  {
    id: "lexus-nx-350h-luxury",
    brandId: "lexus",
    model: "NX",
    trim: "350h Luxury",
    modelYearStart: 2022,
    modelYearEnd: null,
    isCurrent: true,
    generation: "AZ20",
    bodyStyle: "suv",
    sizeClass: "compact",
    luxuryFlag: true,
    premiumFlag: false,
    sportyFlag: false,
    refreshFlag: true,
    powertrain: "hybrid",
    drivetrain: "awd",
    zeroToSixty: 6.6,
    mpgCity: 41,
    mpgHighway: 37,
    mpgCombined: 39,
    valueUnder40kUnder40kMiles: false,
    ratings: {},
  },
  {
    id: "porsche-911-carrera",
    brandId: "porsche",
    model: "911",
    trim: "Carrera",
    modelYearStart: 2020,
    modelYearEnd: null,
    isCurrent: true,
    generation: "992",
    bodyStyle: "coupe",
    sizeClass: "compact",
    luxuryFlag: true,
    premiumFlag: false,
    sportyFlag: true,
    refreshFlag: true,
    powertrain: "gas",
    drivetrain: "rwd",
    zeroToSixty: 3.9,
    mpgCity: 18,
    mpgHighway: 24,
    mpgCombined: 20,
    valueUnder40kUnder40kMiles: false,
    photoUrl:
      "https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=900&q=80",
    ratings: {},
  },
  {
    id: "tesla-model-3-performance",
    brandId: "tesla",
    model: "Model 3",
    trim: "Performance",
    modelYearStart: 2018,
    modelYearEnd: null,
    isCurrent: true,
    generation: "Refresh",
    bodyStyle: "sedan",
    sizeClass: "compact",
    luxuryFlag: false,
    premiumFlag: true,
    sportyFlag: true,
    refreshFlag: true,
    powertrain: "ev",
    drivetrain: "awd",
    zeroToSixty: 3.1,
    mpgCity: 118,
    mpgHighway: 107,
    mpgCombined: 112,
    valueUnder40kUnder40kMiles: false,
    ratings: {},
  },
  {
    id: "honda-civic-sport-hatchback",
    brandId: "honda",
    model: "Civic",
    trim: "Sport Hatchback",
    modelYearStart: 2022,
    modelYearEnd: null,
    isCurrent: true,
    generation: "FE",
    bodyStyle: "hatchback",
    sizeClass: "compact",
    luxuryFlag: false,
    premiumFlag: true,
    sportyFlag: true,
    refreshFlag: false,
    powertrain: "gas",
    drivetrain: "fwd",
    zeroToSixty: 7.2,
    mpgCity: 29,
    mpgHighway: 37,
    mpgCombined: 32,
    valueUnder40kUnder40kMiles: true,
    ratings: {},
  },
  {
    id: "toyota-camry-xse",
    brandId: "toyota",
    model: "Camry",
    trim: "XSE",
    modelYearStart: 2018,
    modelYearEnd: null,
    isCurrent: true,
    generation: "XV70",
    bodyStyle: "sedan",
    sizeClass: "midsize",
    luxuryFlag: false,
    premiumFlag: true,
    sportyFlag: false,
    refreshFlag: true,
    powertrain: "gas",
    drivetrain: "fwd",
    zeroToSixty: 6.8,
    mpgCity: 27,
    mpgHighway: 38,
    mpgCombined: 32,
    valueUnder40kUnder40kMiles: true,
    ratings: {},
  },
  {
    id: "mazda-cx-5-turbo-signature",
    brandId: "mazda",
    model: "CX-5",
    trim: "Turbo Signature",
    modelYearStart: 2022,
    modelYearEnd: null,
    isCurrent: true,
    generation: "KF",
    bodyStyle: "suv",
    sizeClass: "compact",
    luxuryFlag: false,
    premiumFlag: true,
    sportyFlag: true,
    refreshFlag: true,
    powertrain: "gas",
    drivetrain: "awd",
    zeroToSixty: 6.5,
    mpgCity: 22,
    mpgHighway: 27,
    mpgCombined: 24,
    valueUnder40kUnder40kMiles: true,
    ratings: {},
  },
  {
    id: "hyundai-ioniq-5-limited",
    brandId: "hyundai",
    model: "Ioniq 5",
    trim: "Limited",
    modelYearStart: 2022,
    modelYearEnd: null,
    isCurrent: true,
    generation: "NE",
    bodyStyle: "suv",
    sizeClass: "midsize",
    luxuryFlag: false,
    premiumFlag: true,
    sportyFlag: false,
    refreshFlag: false,
    powertrain: "ev",
    drivetrain: "awd",
    zeroToSixty: 4.7,
    mpgCity: 98,
    mpgHighway: 82,
    mpgCombined: 90,
    valueUnder40kUnder40kMiles: false,
    ratings: {},
  },
  {
    id: "ford-f-150-lariat-4wd",
    brandId: "ford",
    model: "F-150",
    trim: "Lariat 4WD",
    modelYearStart: 2021,
    modelYearEnd: null,
    isCurrent: true,
    generation: "P702",
    bodyStyle: "truck",
    sizeClass: "full_size",
    luxuryFlag: false,
    premiumFlag: true,
    sportyFlag: false,
    refreshFlag: true,
    powertrain: "gas",
    drivetrain: "4wd",
    zeroToSixty: 6.2,
    mpgCity: 17,
    mpgHighway: 23,
    mpgCombined: 19,
    valueUnder40kUnder40kMiles: false,
    ratings: {},
  },
  {
    id: "toyota-corolla-le",
    brandId: "toyota",
    model: "Corolla",
    trim: "LE",
    modelYearStart: 2020,
    modelYearEnd: null,
    isCurrent: true,
    generation: "E210",
    bodyStyle: "sedan",
    sizeClass: "compact",
    luxuryFlag: false,
    premiumFlag: false,
    sportyFlag: false,
    refreshFlag: false,
    powertrain: "gas",
    drivetrain: "fwd",
    zeroToSixty: 8.2,
    mpgCity: 32,
    mpgHighway: 41,
    mpgCombined: 35,
    valueUnder40kUnder40kMiles: true,
    ratings: {},
  },
  {
    id: "honda-cr-v-lx",
    brandId: "honda",
    model: "CR-V",
    trim: "LX",
    modelYearStart: 2023,
    modelYearEnd: null,
    isCurrent: true,
    generation: "RS",
    bodyStyle: "suv",
    sizeClass: "compact",
    luxuryFlag: false,
    premiumFlag: false,
    sportyFlag: false,
    refreshFlag: true,
    powertrain: "gas",
    drivetrain: "fwd",
    zeroToSixty: 8.2,
    mpgCity: 28,
    mpgHighway: 34,
    mpgCombined: 30,
    valueUnder40kUnder40kMiles: true,
    ratings: {},
  },
  {
    id: "mazda-cx-30-25-s",
    brandId: "mazda",
    model: "CX-30",
    trim: "2.5 S",
    modelYearStart: 2020,
    modelYearEnd: null,
    isCurrent: true,
    generation: "DM",
    bodyStyle: "suv",
    sizeClass: "subcompact",
    luxuryFlag: false,
    premiumFlag: true,
    sportyFlag: false,
    refreshFlag: false,
    powertrain: "gas",
    drivetrain: "awd",
    zeroToSixty: 7.8,
    mpgCity: 24,
    mpgHighway: 31,
    mpgCombined: 27,
    valueUnder40kUnder40kMiles: true,
    ratings: {},
  },
]

export const getBrandById = (id: string, brands: CarBrand[] = CAR_BRANDS) =>
  brands.find((brand) => brand.id === id) ?? null

export const getTierLabel = (car: Car): CarTier => {
  if (car.luxuryFlag) return "Luxury"
  if (car.premiumFlag) return "Premium"
  return "Base"
}

export const getPersonalAverage = (ratings: CarRatings) => {
  const values = Object.values(ratings).filter((value): value is number => typeof value === "number")
  if (values.length === 0) return null
  const avg = values.reduce((sum, value) => sum + value, 0) / values.length
  return Number(avg.toFixed(2))
}

export const getYearRangeLabel = (car: Car) => {
  const endLabel = car.isCurrent ? "Present" : String(car.modelYearEnd ?? "")
  return `${car.modelYearStart}-${endLabel}`.replace(/-$/, "")
}

export const formatBodyStyle = (bodyStyle: CarBodyStyle) => {
  if (bodyStyle === "suv") return "SUV"
  return bodyStyle.charAt(0).toUpperCase() + bodyStyle.slice(1)
}

export const formatSizeClass = (sizeClass: CarSizeClass) =>
  sizeClass.replace("_", " ").replace(/\b\w/g, (char) => char.toUpperCase())

export const formatPowertrain = (powertrain: CarPowertrain) => {
  if (powertrain === "ev") return "EV"
  if (powertrain === "phev") return "PHEV"
  return powertrain.charAt(0).toUpperCase() + powertrain.slice(1)
}

export const formatDrivetrain = (drivetrain: CarDrivetrain) => drivetrain.toUpperCase()

export const formatMpg = (value?: number | null) => {
  if (typeof value !== "number") return "NA"
  return `${value} mpg`
}

export const formatEngineDisplacement = (value?: number | null) => {
  if (typeof value !== "number") return null
  const label = value % 1 === 0 ? value.toFixed(0) : value.toFixed(1)
  return `${label}L`
}

export const formatEngineCylinders = (value?: number | null) => {
  if (typeof value !== "number") return null
  return `${value}-cyl`
}

export const formatHorsepower = (value?: number | null) => {
  if (typeof value !== "number") return null
  return `${value} hp`
}

export const formatTorque = (value?: number | null) => {
  if (typeof value !== "number") return null
  return `${value} lb-ft`
}

export const formatEngineSummary = (car: Car) => {
  const parts: string[] = []
  const displacement = formatEngineDisplacement(car.engineDisplacement)
  const cylinders = formatEngineCylinders(car.engineCylinders)
  const horsepower = formatHorsepower(car.horsepower)
  const torque = formatTorque(car.torque)
  if (displacement) parts.push(displacement)
  if (cylinders) parts.push(cylinders)
  if (car.turbocharged) parts.push("Turbo")
  if (car.supercharged) parts.push("Supercharged")
  if (horsepower) parts.push(horsepower)
  if (torque) parts.push(torque)
  return parts.length > 0 ? parts.join(" | ") : "NA"
}

export const formatSegmentFromCar = (car: Car) => {
  const tier = getTierLabel(car)
  return `${formatSizeClass(car.sizeClass)} ${tier} ${formatBodyStyle(car.bodyStyle)}`
}

export const getPersonalScore = (ratings: CarRatings) => {
  const avg = getPersonalAverage(ratings)
  if (avg === null) return null
  return Math.round((avg / 5) * 100)
}

export const getPersonalTone = (avg: number | null) => {
  if (avg === null) return "text-muted-foreground"
  if (avg >= 4.0) return "text-emerald-400"
  if (avg >= 3.75) return "text-emerald-200"
  if (avg >= 3.4) return "text-lime-200"
  if (avg >= 2.8) return "text-amber-300"
  if (avg >= 2.4) return "text-orange-400"
  return "text-red-500"
}

const LIVABILITY_TONES: Record<LivabilityGrade, string> = {
  "A+": "text-emerald-400",
  "A": "text-emerald-500",
  "A-": "text-emerald-300",
  "B+": "text-emerald-200",
  "B": "text-emerald-100",
  "B-": "text-lime-200",
  "C+": "text-amber-400",
  "C": "text-amber-500",
  "C-": "text-orange-400",
  "D+": "text-red-400",
  "D": "text-red-500",
  "D-": "text-red-600",
  "F": "text-red-700",
}

export const getLivabilityTone = (grade?: LivabilityGrade | null) => {
  if (!grade) return "text-muted-foreground"
  return LIVABILITY_TONES[grade] ?? "text-muted-foreground"
}

const tonePill = (tone: string) => {
  const map: Record<string, string> = {
    emerald: "text-emerald-300 border-emerald-300/30 bg-emerald-300/10",
    "emerald-dark": "text-emerald-500 border-emerald-500/30 bg-emerald-500/10",
    lime: "text-lime-200 border-lime-200/30 bg-lime-200/10",
    amber: "text-amber-300 border-amber-300/30 bg-amber-300/10",
    orange: "text-orange-400 border-orange-400/30 bg-orange-400/10",
    red: "text-red-500 border-red-500/30 bg-red-500/10",
    cyan: "text-cyan-300 border-cyan-300/30 bg-cyan-300/10",
    sky: "text-sky-300 border-sky-300/30 bg-sky-300/10",
    indigo: "text-indigo-300 border-indigo-300/30 bg-indigo-300/10",
    neutral: "text-muted-foreground border-white/10 bg-white/5",
  }
  return map[tone] ?? map.neutral
}

export const getZeroToSixtyTone = (value?: number | null) => {
  if (typeof value !== "number") return tonePill("neutral")
  if (value <= 4.7) return tonePill("emerald")
  if (value <= 5.4) return tonePill("lime")
  if (value <= 6) return tonePill("amber")
  if (value < 7) return tonePill("orange")
  return tonePill("red")
}

export const getMpgTone = (value?: number | null) => {
  if (typeof value !== "number") return tonePill("neutral")
  if (value >= 30) return tonePill("emerald")
  if (value >= 25) return tonePill("lime")
  if (value >= 20) return tonePill("amber")
  return tonePill("red")
}

export const getPowertrainTone = (powertrain: CarPowertrain) => {
  if (powertrain === "ev") return tonePill("cyan")
  if (powertrain === "phev") return tonePill("emerald")
  if (powertrain === "hybrid") return tonePill("lime")
  return tonePill("amber")
}

export const getDrivetrainTone = (drivetrain: CarDrivetrain) => {
  if (drivetrain === "awd") return tonePill("emerald")
  if (drivetrain === "rwd") return tonePill("red")
  if (drivetrain === "fwd") return tonePill("amber")
  return tonePill("emerald")
}

export const getHorsepowerTone = (value?: number | null) => {
  if (typeof value !== "number") return tonePill("neutral")
  if (value <= 200) return tonePill("red")
  if (value <= 250) return tonePill("amber")
  if (value <= 300) return tonePill("lime")
  if (value < 400) return tonePill("emerald")
  return tonePill("emerald-dark")
}

export const getTorqueTone = (value?: number | null) => {
  if (typeof value !== "number") return tonePill("neutral")
  if (value <= 200) return tonePill("red")
  if (value <= 300) return tonePill("amber")
  if (value <= 400) return tonePill("lime")
  if (value < 500) return tonePill("emerald")
  return tonePill("emerald-dark")
}

export const getCylindersTone = (value?: number | null) => {
  if (typeof value !== "number") return tonePill("neutral")
  if (value <= 4) return tonePill("lime")
  if (value <= 6) return tonePill("emerald")
  return tonePill("emerald-dark")
}

export const getDisplacementTone = (value?: number | null) => {
  if (typeof value !== "number") return tonePill("neutral")
  if (value <= 2.0) return tonePill("red")
  if (value <= 2.5) return tonePill("amber")
  if (value <= 3.0) return tonePill("lime")
  if (value <= 4.0) return tonePill("emerald")
  return tonePill("emerald-dark")
}

export const getSegments = (cars: Car[]): CarSegment[] => {
  const map = new Map<string, CarSegment>()
  cars.forEach((car) => {
    const tier = getTierLabel(car)
    const key = `${tier}-${car.sizeClass}-${car.bodyStyle}`
    const existing = map.get(key)
    if (existing) {
      existing.count += 1
    } else {
      map.set(key, {
        id: key,
        tier,
        sizeClass: car.sizeClass,
        bodyStyle: car.bodyStyle,
        count: 1,
      })
    }
  })

  const tierOrder: CarTier[] = ["Luxury", "Premium", "Base"]
  const sizeOrder: CarSizeClass[] = ["subcompact", "compact", "midsize", "full_size"]
  const bodyOrder: CarBodyStyle[] = ["sedan", "suv", "coupe", "hatchback", "wagon", "truck", "convertible"]

  return Array.from(map.values()).sort((a, b) => {
    const tierDiff = tierOrder.indexOf(a.tier) - tierOrder.indexOf(b.tier)
    if (tierDiff !== 0) return tierDiff
    const sizeDiff = sizeOrder.indexOf(a.sizeClass) - sizeOrder.indexOf(b.sizeClass)
    if (sizeDiff !== 0) return sizeDiff
    return bodyOrder.indexOf(a.bodyStyle) - bodyOrder.indexOf(b.bodyStyle)
  })
}

export const formatSegmentLabel = (segment: CarSegment) =>
  `${segment.tier} ${formatSizeClass(segment.sizeClass)} ${formatBodyStyle(segment.bodyStyle)}`
