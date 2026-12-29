const DATE_FORMATTERS = new Map<string, Intl.DateTimeFormat>()

export const DEFAULT_APP_TIMEZONE = "America/New_York"

const getDateFormatter = (timeZone: string) => {
  const cached = DATE_FORMATTERS.get(timeZone)
  if (cached) return cached
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
  DATE_FORMATTERS.set(timeZone, formatter)
  return formatter
}

export const isValidTimeZone = (value: string | null | undefined): value is string => {
  if (!value) return false
  try {
    // Throws RangeError for invalid IANA timezone names.
    getDateFormatter(value)
    return true
  } catch {
    return false
  }
}

export const resolveTimeZone = (
  value: string | null | undefined,
  fallback: string = DEFAULT_APP_TIMEZONE
) => (isValidTimeZone(value) ? value : fallback)

export const getDateKeyInTimeZone = (date: Date, timeZone: string) => {
  const parts = getDateFormatter(timeZone).formatToParts(date)
  const year = parts.find((part) => part.type === "year")?.value
  const month = parts.find((part) => part.type === "month")?.value
  const day = parts.find((part) => part.type === "day")?.value
  if (!year || !month || !day) {
    throw new Error(`Failed to format date in timezone ${timeZone}.`)
  }
  return `${year}-${month}-${day}`
}

export const shiftDateKeyByDays = (dateKey: string, deltaDays: number) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey)
  if (!match) return dateKey
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return dateKey
  }
  const shifted = new Date(Date.UTC(year, month - 1, day + deltaDays))
  const nextYear = shifted.getUTCFullYear()
  const nextMonth = String(shifted.getUTCMonth() + 1).padStart(2, "0")
  const nextDay = String(shifted.getUTCDate()).padStart(2, "0")
  return `${nextYear}-${nextMonth}-${nextDay}`
}
