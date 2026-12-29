import type { PlaceAtlasItem } from "@/app/actions/places"
import { SectionCard } from "@/components/ui/section-card"
import { formatAtlasDate } from "@/lib/place-atlas"

type PlaceHistorySummaryProps = {
  place: PlaceAtlasItem
}

export default function PlaceHistorySummary({ place }: PlaceHistorySummaryProps) {
  return (
    <SectionCard
      title="History"
      description="The movement footprint of this place inside the atlas."
      className="rounded-[30px] border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.08),rgba(255,255,255,0.02)_18%,rgba(0,0,0,0.42)_100%)] shadow-[0_30px_90px_rgba(0,0,0,0.35)]"
      contentClassName="space-y-5 p-4 sm:p-5"
    >
      <div className="rounded-[24px] border border-white/10 bg-black/30 p-4">
        <p className="text-sm leading-6 text-white/68">
          {place.usage.total_tag_count > 0
            ? `${place.name} has ${place.usage.total_tag_count} tagged day${place.usage.total_tag_count === 1 ? "" : "s"} in your atlas, with ${place.usage.direct_tag_count} direct tag${place.usage.direct_tag_count === 1 ? "" : "s"} and a visible footprint from ${formatAtlasDate(place.usage.first_seen) ?? "unknown"} through ${formatAtlasDate(place.usage.last_seen) ?? "unknown"}.`
            : "No movement history has been logged for this place yet."}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Tagged days", value: String(place.usage.total_tag_count) },
          { label: "Direct tags", value: String(place.usage.direct_tag_count) },
          { label: "First seen", value: formatAtlasDate(place.usage.first_seen) ?? "Never" },
          { label: "Last seen", value: formatAtlasDate(place.usage.last_seen) ?? "Never" },
        ].map((entry) => (
          <div key={entry.label} className="rounded-[20px] border border-white/10 bg-white/[0.03] p-4">
            <div className="text-[10px] uppercase tracking-[0.24em] text-white/38">{entry.label}</div>
            <div className="mt-2 text-lg font-semibold text-white">{entry.value}</div>
          </div>
        ))}
      </div>
    </SectionCard>
  )
}
