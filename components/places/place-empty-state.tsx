import Link from "next/link"
import { Button } from "@/components/ui/button"
import { ATLAS_EYEBROW, ATLAS_PANEL } from "@/lib/place-atlas"

export default function PlaceEmptyState() {
  return (
    <div className={ATLAS_PANEL + " p-8 text-center"}>
      <div className={ATLAS_EYEBROW}>Places atlas</div>
      <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white">No places yet.</h2>
      <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-white/58">
        Start with a city, neighborhood, or POI and the atlas will turn into a searchable place index.
      </p>
      <Button asChild className="mt-4">
        <Link href="/places/new">Add place</Link>
      </Button>
    </div>
  )
}
