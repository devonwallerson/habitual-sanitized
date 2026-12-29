export type AmenityKey = "pool" | "sauna" | "hot_tub"

export type GymAmenities = {
  amenities?: Partial<Record<AmenityKey, { enabled: boolean; rating?: number | null }>>
  vibes_rating?: number | null
  equipment_rating?: number | null
  cleanliness_rating?: number | null
}

export const GYM_AMENITY_OPTIONS: Array<{ key: AmenityKey; label: string }> = [
  { key: "pool", label: "Pool" },
  { key: "sauna", label: "Sauna" },
  { key: "hot_tub", label: "Hot tub" },
]

export const computeGymScore = (data: GymAmenities | null) => {
  const ratings: number[] = []
  if (typeof data?.vibes_rating === "number") ratings.push(data.vibes_rating)
  if (typeof data?.equipment_rating === "number") ratings.push(data.equipment_rating)
  if (typeof data?.cleanliness_rating === "number") ratings.push(data.cleanliness_rating)

  GYM_AMENITY_OPTIONS.forEach((amenity) => {
    const entry = data?.amenities?.[amenity.key]
    if (amenity.key === "sauna") return
    if (entry?.enabled && typeof entry.rating === "number") {
      ratings.push(entry.rating)
    }
  })

  const saunaEntry = data?.amenities?.sauna
  const hasSauna = Boolean(saunaEntry?.enabled)
  const saunaRating = hasSauna ? saunaEntry?.rating ?? 0 : 0
  const hasPool = Boolean(data?.amenities?.pool?.enabled)
  const hasHotTub = Boolean(data?.amenities?.hot_tub?.enabled)

  if (ratings.length === 0 && !hasSauna && !hasPool && !hasHotTub) return null

  const average = ratings.length > 0 ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length : 0
  const base = average * 1.8
  const bonus = (hasPool ? 0.3 : 0) + (hasHotTub ? 0.3 : 0)
  const saunaBonus = Math.min(1, Math.max(0, saunaRating / 5))
  const cap = 9 + saunaBonus

  return Math.min(cap, Number((base + bonus + saunaBonus).toFixed(1)))
}

export const getGymScoreTone = (score: number | null | undefined) => {
  if (typeof score !== "number") return "text-zinc-400"
  if (score >= 9) return "text-emerald-300"
  if (score >= 8) return "text-lime-300"
  if (score >= 7) return "text-amber-300"
  if (score >= 6) return "text-orange-300"
  return "text-rose-300"
}

export const formatProgramDayLabel = (dayKey: string) => {
  if (!dayKey) return "Unknown"
  return dayKey
    .split(/[_-]+/)
    .filter(Boolean)
    .map((token) => token.charAt(0).toUpperCase() + token.slice(1))
    .join(" ")
}
