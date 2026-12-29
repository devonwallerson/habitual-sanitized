import type { PlaceAtlasItem } from "@/app/actions/places"
import { SectionCard } from "@/components/ui/section-card"
import { formatCityTypeLabel, formatPlaceTypeLabel, formatPoiSubtypeLabel } from "@/lib/place-atlas"

type PlaceOverviewBlockProps = {
  place: PlaceAtlasItem
}

export default function PlaceOverviewBlock({ place }: PlaceOverviewBlockProps) {
  const facts = [
    { label: "Place type", value: formatPlaceTypeLabel(place.place_type) },
    { label: "City type", value: formatCityTypeLabel(place.city_type) },
    { label: "POI subtype", value: formatPoiSubtypeLabel(place.poi_subtype) },
    { label: "Airport code", value: place.airport_code ?? null },
    { label: "Residency", value: place.residency_status ?? null },
    { label: "Gyms linked", value: place.usage.gym_count > 0 ? String(place.usage.gym_count) : null },
  ].filter((entry): entry is { label: string; value: string } => Boolean(entry.value))

  return (
    <SectionCard
      title="Overview"
      description="A fast read on what this place is, how it fits into the atlas, and why it matters."
      className="rounded-[30px] border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.08),rgba(255,255,255,0.02)_18%,rgba(0,0,0,0.42)_100%)] shadow-[0_30px_90px_rgba(0,0,0,0.35)]"
      contentClassName="space-y-5 p-4 sm:p-5"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_320px]">
        <div className="space-y-4">
          <div className="rounded-[24px] border border-white/10 bg-black/30 p-4">
            <div className="text-[10px] uppercase tracking-[0.28em] text-white/38">Atlas summary</div>
            <p className="mt-3 text-sm leading-6 text-white/70">
              {place.summary ??
                place.notes ??
                "No dedicated atlas summary yet. This entry already supports scores, hierarchy context, and movement history."}
            </p>
          </div>
          {place.notes && place.notes !== place.summary ? (
            <div className="rounded-[24px] border border-white/10 bg-white/[0.03] p-4">
              <div className="text-[10px] uppercase tracking-[0.28em] text-white/38">Editorial notes</div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-white/62">{place.notes}</p>
            </div>
          ) : null}
        </div>

        <div className="rounded-[24px] border border-white/10 bg-white/[0.03] p-4">
          <div className="text-[10px] uppercase tracking-[0.28em] text-white/38">Facts</div>
          {facts.length === 0 ? (
            <div className="mt-3 text-sm text-white/48">No extra facts have been set on this place yet.</div>
          ) : (
            <div className="mt-3 space-y-3">
              {facts.map((fact) => (
                <div key={fact.label} className="flex items-center justify-between gap-3 border-b border-white/5 pb-3 last:border-b-0 last:pb-0">
                  <div className="text-xs uppercase tracking-[0.22em] text-white/36">{fact.label}</div>
                  <div className="text-sm text-white/76">{fact.value}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </SectionCard>
  )
}
