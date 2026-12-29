import type { PlaceAtlasItem } from "@/app/actions/places"
import { cn } from "@/lib/utils"

type PlaceBadgesProps = {
  place: Pick<
    PlaceAtlasItem,
    "is_home" | "residency_status" | "is_frequent" | "is_overnight" | "is_destination" | "is_vacation" | "poi_subtype"
  >
  className?: string
  maxVisible?: number
  compact?: boolean
}

export default function PlaceBadges({ place, className, maxVisible, compact = false }: PlaceBadgesProps) {
  const badges: Array<{ label: string; className: string }> = []

  if (place.is_home) badges.push({ label: "Home", className: "border-amber-400/40 bg-amber-300/10 text-amber-100" })
  if (place.residency_status === "current") badges.push({ label: "Current", className: "border-emerald-400/30 text-emerald-200" })
  if (place.residency_status === "previous") badges.push({ label: "Previous", className: "border-slate-300/20 text-slate-300" })
  if (place.is_frequent) badges.push({ label: "Frequent", className: "border-fuchsia-400/30 bg-fuchsia-300/10 text-fuchsia-100" })
  if (place.is_overnight) badges.push({ label: "Overnight", className: "border-sky-400/30 bg-sky-300/10 text-sky-100" })
  if (place.is_destination) badges.push({ label: "Destination", className: "border-amber-300/30 bg-amber-200/10 text-amber-100" })
  if (place.is_vacation) badges.push({ label: "Vacation", className: "border-cyan-400/30 bg-cyan-300/10 text-cyan-100" })
  if (place.poi_subtype === "airport") badges.push({ label: "Airport", className: "border-white/15 bg-white/[0.06] text-white/80" })
  if (place.poi_subtype === "gym") badges.push({ label: "Gym", className: "border-white/15 bg-white/[0.06] text-white/80" })

  if (badges.length === 0) return null

  const visibleBadges = typeof maxVisible === "number" ? badges.slice(0, maxVisible) : badges

  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {visibleBadges.map((badge) => (
        <span
          key={badge.label}
          className={cn(
            compact
              ? "rounded-full border px-2 py-0.5 text-[9px] uppercase tracking-[0.18em] backdrop-blur-sm"
              : "rounded-full border px-2.5 py-1 text-[10px] uppercase tracking-[0.22em] backdrop-blur-sm",
            badge.className
          )}
        >
          {badge.label}
        </span>
      ))}
    </div>
  )
}
