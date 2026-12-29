import type { PlaceAtlasItem } from "@/app/actions/places"
import PlaceSearchResultCard from "@/components/places/place-search-result-card"
import { ATLAS_EYEBROW, ATLAS_PANEL } from "@/lib/place-atlas"

type PlaceShelfProps = {
  title: string
  description?: string
  places: PlaceAtlasItem[]
}

export default function PlaceShelf({ title, description, places }: PlaceShelfProps) {
  if (places.length === 0) return null

  return (
    <section className={ATLAS_PANEL}>
      <div className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className={ATLAS_EYEBROW}>Atlas shelf</div>
            <h2 className="mt-2 text-xl font-semibold tracking-tight text-white">{title}</h2>
            {description ? <p className="mt-1 text-sm text-white/58">{description}</p> : null}
          </div>
          <div className="rounded-full border border-white/10 bg-black/35 px-3 py-1 text-[10px] uppercase tracking-[0.26em] text-white/40">
            {places.length} entries
          </div>
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          {places.map((place) => (
            <PlaceSearchResultCard key={place.id} place={place} />
          ))}
        </div>
      </div>
    </section>
  )
}
