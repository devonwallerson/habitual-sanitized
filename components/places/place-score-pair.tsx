import type { PlaceAtlasItem } from "@/app/actions/places"
import { getGymScoreTone } from "@/lib/gym-profile"
import { cn } from "@/lib/utils"
import { ATLAS_PANEL_SOFT, getPersonalTone, getLivabilityTone, getVacationTone } from "@/lib/place-atlas"

type PlaceScorePairProps = {
  place: Pick<PlaceAtlasItem, "personal_score" | "livability_grade" | "vacation_score">
  compact?: boolean
  className?: string
  scoreVariant?: "default" | "gym"
  gymScore?: number | null
}

const getProgressValue = (value: number | null, max: number) => {
  if (value === null) return 0
  return Math.max(8, Math.min(100, Math.round((value / max) * 100)))
}

const getLivabilityProgress = (grade: string | null | undefined) => {
  switch (grade) {
    case "A+":
      return 12
    case "A":
      return 11
    case "A-":
      return 10
    case "B+":
      return 9
    case "B":
      return 8
    case "B-":
      return 7
    case "C+":
      return 6
    case "C":
      return 5
    case "C-":
      return 4
    case "D+":
      return 3
    case "D":
      return 2
    case "F":
      return 1
    default:
      return null
  }
}

export default function PlaceScorePair({
  place,
  compact = false,
  className,
  scoreVariant = "default",
  gymScore = null,
}: PlaceScorePairProps) {
  const showVacation = !compact && typeof place.vacation_score === "number"
  const primaryLabel = scoreVariant === "gym" ? "Gym score" : "Personal"
  const primaryValue = scoreVariant === "gym" ? gymScore : place.personal_score
  const primaryDisplay =
    scoreVariant === "gym" ? (typeof gymScore === "number" ? gymScore.toFixed(1) : "NA") : place.personal_score ?? "NA"
  const primaryTone = scoreVariant === "gym" ? getGymScoreTone(gymScore) : getPersonalTone(place.personal_score)
  const primaryMax = scoreVariant === "gym" ? 10 : 100

  return (
    <div
      className={cn(
        "grid gap-2 rounded-[24px] border border-white/8 bg-white/[0.02] p-2",
        compact ? "grid-cols-2" : showVacation ? "sm:grid-cols-3" : "sm:grid-cols-2",
        className
      )}
    >
      <div className={cn(ATLAS_PANEL_SOFT, compact ? "p-3" : "p-3.5")}>
        <div className="text-[10px] uppercase tracking-[0.2em] text-zinc-500">{primaryLabel}</div>
        <div
          className={cn(
            compact ? "text-xl" : "text-[2.15rem] sm:text-[2.75rem] xl:text-[3rem]",
            "mt-2 font-semibold tabular-nums",
            primaryTone
          )}
        >
          {primaryDisplay}
        </div>
        <div className="mt-3 h-1.5 rounded-full bg-white/5">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-400 via-emerald-300 to-lime-200"
            style={{ width: `${getProgressValue(primaryValue, primaryMax)}%` }}
          />
        </div>
      </div>
      <div className={cn(ATLAS_PANEL_SOFT, compact ? "p-3" : "p-3.5")}>
        <div className="text-[10px] uppercase tracking-[0.2em] text-zinc-500">Livability</div>
        <div
          className={cn(
            compact ? "text-xl" : "text-[2.15rem] sm:text-[2.75rem] xl:text-[3rem]",
            "mt-2 font-semibold",
            getLivabilityTone(place.livability_grade)
          )}
        >
          {place.livability_grade ?? "NA"}
        </div>
        <div className="mt-3 h-1.5 rounded-full bg-white/5">
          <div
            className="h-full rounded-full bg-gradient-to-r from-rose-300 via-amber-200 to-emerald-300"
            style={{
              width: `${getProgressValue(getLivabilityProgress(place.livability_grade), 12)}%`,
            }}
          />
        </div>
      </div>
      {showVacation ? (
        <div className={cn(ATLAS_PANEL_SOFT, compact ? "p-3" : "p-3.5")}>
          <div className="text-[10px] uppercase tracking-[0.2em] text-zinc-500">Vacation</div>
          <div className={cn(compact ? "text-xl" : "text-[2rem]", "mt-2 font-semibold tabular-nums", getVacationTone(place.vacation_score))}>
            {place.vacation_score?.toFixed(1) ?? "NA"}
          </div>
          <div className="mt-3 h-1.5 rounded-full bg-white/5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-white"
              style={{ width: `${getProgressValue(place.vacation_score ?? null, 10)}%` }}
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}
