import Link from "next/link"
import type { PlaceAtlasDetailData, PlaceAtlasItem, PlaceGymProfile } from "@/app/actions/places"
import PlaceChildRankings from "@/components/places/place-child-rankings"
import PlaceDetailSection from "@/components/places/place-detail-section"
import { StarRating } from "@/components/star-rating"
import { formatAtlasDate, formatPlaceTypeLabel } from "@/lib/place-atlas"
import {
  type AmenityKey,
  GYM_AMENITY_OPTIONS,
  formatProgramDayLabel,
  getGymScoreTone,
} from "@/lib/gym-profile"
import { cn } from "@/lib/utils"

type PlaceGymShellProps = {
  detail: PlaceAtlasDetailData
}

type Signal = {
  label: string
  value: number
}

type GymScoreInputRow = {
  key: "vibes" | "equipment" | "cleanliness"
  label: string
  value: number
}

type AmenityRow = {
  key: AmenityKey
  label: string
  rating: number | null
}

function getGymSignals(place: PlaceAtlasItem): Signal[] {
  return [
    { label: "Likeability", value: place.rating_likeability ?? null },
    { label: "Walkability", value: place.rating_walkability ?? null },
    { label: "Car fit", value: place.rating_car_feasibility ?? null },
    { label: "Safety", value: place.rating_safety ?? null },
  ].filter((signal): signal is Signal => typeof signal.value === "number")
}

function StatCell({
  label,
  value,
  valueClassName,
}: {
  label: string
  value: string | number
  valueClassName?: string
}) {
  return (
    <div className="rounded-xl border border-white/8 bg-white/[0.02] px-3 py-3">
      <div className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">{label}</div>
      <div className={cn("mt-2 text-lg font-semibold text-zinc-100/90", valueClassName)}>{value}</div>
    </div>
  )
}

export default function PlaceGymShell({ detail }: PlaceGymShellProps) {
  const { place, parent, siblings, gym_profile: gymProfile } = detail
  const nearbyGyms = siblings.filter((entry) => entry.place_type === "poi" && entry.poi_subtype === "gym").slice(0, 8)
  const signals = getGymSignals(place)
  const gymScoreInputs = [
    { key: "vibes", label: "Vibes", value: gymProfile?.amenities?.vibes_rating ?? null },
    { key: "equipment", label: "Equipment", value: gymProfile?.amenities?.equipment_rating ?? null },
    { key: "cleanliness", label: "Cleanliness", value: gymProfile?.amenities?.cleanliness_rating ?? null },
  ].filter((entry): entry is GymScoreInputRow => typeof entry.value === "number")
  const enabledAmenities = GYM_AMENITY_OPTIONS.map<AmenityRow | null>((option) => {
    const amenity = gymProfile?.amenities?.amenities?.[option.key]
    if (!amenity?.enabled) return null
    return {
      key: option.key,
      label: option.label,
      rating: typeof amenity.rating === "number" ? amenity.rating : null,
    }
  }).filter((entry): entry is AmenityRow => Boolean(entry))

  return (
    <>
      <PlaceDetailSection title="Gym profile">
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <StatCell label="Brand" value={gymProfile?.brand ?? "Independent"} />
          <StatCell
            label="Gym score"
            value={typeof gymProfile?.score === "number" ? gymProfile.score.toFixed(1) : "NA"}
            valueClassName={getGymScoreTone(gymProfile?.score)}
          />
          <StatCell label="Workout days" value={gymProfile?.workout_day_count ?? 0} />
          <StatCell label="Visits" value={gymProfile?.workout_visit_count ?? 0} />
        </div>
        {parent ? (
          <Link
            href={`/places/${parent.id}`}
            className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-white/[0.02] px-3 py-3 transition hover:bg-white/[0.04]"
          >
            <div className="min-w-0">
              <div className="text-sm font-medium text-zinc-100/90">{parent.name}</div>
              <div className="mt-1 text-[10px] uppercase tracking-[0.16em] text-zinc-500">
                Parent {formatPlaceTypeLabel(parent.place_type)}
              </div>
            </div>
            <div className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">Open</div>
          </Link>
        ) : null}
      </PlaceDetailSection>

      {gymScoreInputs.length > 0 || enabledAmenities.length > 0 ? (
        <PlaceDetailSection title="Gym score inputs">
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {gymScoreInputs.map((signal) => (
              <div key={signal.label} className="rounded-xl border border-white/8 bg-white/[0.02] px-3 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">{signal.label}</div>
                  <div className="text-sm font-semibold tabular-nums text-zinc-100/90">{signal.value.toFixed(1)}</div>
                </div>
                <div className="mt-2">
                  <StarRating value={signal.value} readOnly size="xs" />
                </div>
              </div>
            ))}
            {enabledAmenities.map((amenity) => (
              <div key={amenity.key} className="rounded-xl border border-white/8 bg-white/[0.02] px-3 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">{amenity.label}</div>
                  <div className="text-sm font-semibold tabular-nums text-zinc-100/90">
                    {amenity.rating !== null ? amenity.rating.toFixed(1) : "On"}
                  </div>
                </div>
                {amenity.rating !== null ? (
                  <div className="mt-2">
                    <StarRating value={amenity.rating} readOnly size="xs" />
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </PlaceDetailSection>
      ) : null}

      {signals.length > 0 ? (
        <PlaceDetailSection title="Place fit">
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {signals.map((signal) => (
              <div key={signal.label} className="rounded-xl border border-white/8 bg-white/[0.02] px-3 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">{signal.label}</div>
                  <div className="text-sm font-semibold tabular-nums text-zinc-100/90">{signal.value.toFixed(1)}</div>
                </div>
                <div className="mt-2">
                  <StarRating value={signal.value} readOnly size="xs" />
                </div>
              </div>
            ))}
          </div>
        </PlaceDetailSection>
      ) : null}

      {gymProfile ? (
        <PlaceDetailSection title="Training footprint">
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            <StatCell label="First workout" value={formatAtlasDate(gymProfile.first_workout_date) ?? "Never"} />
            <StatCell label="Last workout" value={formatAtlasDate(gymProfile.last_workout_date) ?? "Never"} />
            <StatCell label="Visits" value={gymProfile.workout_visit_count} />
          </div>
          {gymProfile.top_program_days.length > 0 ? (
            <div className="mt-3 divide-y divide-white/6">
              {gymProfile.top_program_days.map((entry) => (
                <div key={entry.day_key} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="text-sm font-medium text-zinc-100/90">{formatProgramDayLabel(entry.day_key)}</div>
                  <div className="text-sm font-semibold tabular-nums text-zinc-300/80">{entry.visits}</div>
                </div>
              ))}
            </div>
          ) : null}
        </PlaceDetailSection>
      ) : null}

      <PlaceChildRankings title="Nearby gyms" places={nearbyGyms} emptyMessage="No nearby gyms surfaced here yet." />
    </>
  )
}
