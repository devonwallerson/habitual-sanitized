import type { PlaceAtlasItem } from "@/app/actions/places"
import PlaceDetailSection from "@/components/places/place-detail-section"
import { StarRating } from "@/components/star-rating"
import { PLACE_AI_SCORE_FIELDS } from "@/lib/place-ai"

type PlacePersonalBreakdownProps = {
  place: PlaceAtlasItem
}

export default function PlacePersonalBreakdown({ place }: PlacePersonalBreakdownProps) {
  const rows = PLACE_AI_SCORE_FIELDS.map((field) => ({
    label: field.label,
    value: place[field.atlasKey],
  }))
  const activeRows = rows.filter(
    (row): row is (typeof rows)[number] & { value: number } => typeof row.value === "number"
  )

  if (activeRows.length === 0) return null

  return (
    <PlaceDetailSection title="Personal score inputs">
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {activeRows.map((row) => (
          <div key={row.label} className="rounded-xl border border-white/8 bg-white/[0.02] px-3 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">{row.label}</div>
              <div className="text-sm font-semibold tabular-nums text-zinc-100/90">{row.value.toFixed(1)}</div>
            </div>
            <div className="mt-2">
              <StarRating value={row.value} readOnly size="xs" />
            </div>
          </div>
        ))}
      </div>
    </PlaceDetailSection>
  )
}
