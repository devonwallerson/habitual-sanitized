import type { CarRatings } from "@/lib/cars-mock"

export type DatePrecision = "day" | "month" | "year"

export type OwnerRatings = {
  comfort?: number
  longDriveFatigue?: number
  usability?: number
  fun?: number
  preference?: number
}

export type CarDiaryEntry = {
  id: string
  carId: string
  vehicleYear: number
  vehicleName?: string
  ownedFlag: boolean
  primaryDailyDriver: boolean
  isCurrent: boolean
  startDate: string
  startPrecision: DatePrecision
  endDate?: string | null
  endPrecision?: DatePrecision | null
  contextTags: string[]
  featureTags: string[]
  ownerRatings: OwnerRatings
  ownerNotes?: string
  drivingFeelNotes?: string
  createdAt?: string
  updatedAt?: string
}

export type CarFeatureTag = {
  id: string
  name: string
}

export const CONTEXT_TAGS = [
  { id: "daily_driver", label: "Daily driver" },
  { id: "family", label: "Family car" },
  { id: "friend", label: "Friend's car" },
  { id: "rental", label: "Rental" },
  { id: "current_fleet", label: "Current fleet" },
] as const

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

const parseDateParts = (value?: string | null) => {
  if (!value) return null
  const [year, month, day] = value.split("-").map(Number)
  if (!year || !month) return null
  return new Date(Date.UTC(year, month - 1, day || 1))
}

export const formatDiaryDate = (value: string | null | undefined, precision: DatePrecision | null | undefined) => {
  const date = parseDateParts(value)
  if (!date || !precision) return "NA"
  if (precision === "year") return String(date.getUTCFullYear())
  if (precision === "month") return `${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`
}

export const formatDiaryRange = (entry: Pick<CarDiaryEntry, "startDate" | "startPrecision" | "endDate" | "endPrecision" | "isCurrent">) => {
  const startLabel = formatDiaryDate(entry.startDate, entry.startPrecision)
  if (entry.isCurrent) return `${startLabel} - Present`
  if (!entry.endDate) return startLabel
  const endLabel = formatDiaryDate(entry.endDate, entry.endPrecision ?? entry.startPrecision)
  return `${startLabel} - ${endLabel}`
}

export const getOwnerAverage = (carRatings: CarRatings, ownerRatings: OwnerRatings) => {
  const values = [
    ...Object.values(carRatings),
    ...Object.values(ownerRatings),
  ].filter((value): value is number => typeof value === "number")
  if (values.length === 0) return null
  const avg = values.reduce((sum, value) => sum + value, 0) / values.length
  return Number(avg.toFixed(2))
}

export const getOwnerScore = (carRatings: CarRatings, ownerRatings: OwnerRatings) => {
  const avg = getOwnerAverage(carRatings, ownerRatings)
  if (avg === null) return null
  return Math.round((avg / 5) * 100)
}
