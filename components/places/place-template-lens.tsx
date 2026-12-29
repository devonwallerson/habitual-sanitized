import Link from "next/link"
import type { PlaceAtlasDetailData } from "@/app/actions/places"
import { SectionCard } from "@/components/ui/section-card"
import { formatCityTypeLabel, formatPlaceTypeLabel, formatPoiSubtypeLabel } from "@/lib/place-atlas"

type PlaceTemplateLensProps = {
  detail: PlaceAtlasDetailData
}

type LensConfig = {
  title: string
  description: string
  body: string
  topics: string[]
  stats: Array<{ label: string; value: string }>
  anchor?: {
    label: string
    href: string
    title: string
    description: string
  }
}

function buildLensConfig(detail: PlaceAtlasDetailData): LensConfig {
  const { place, parent, children, siblings, neighborhood_rankings, top_pois, metro } = detail
  const directNeighborhoods = children.filter((item) => item.place_type === "neighborhood" || item.place_type === "borough").length
  const directPois = children.filter((item) => item.place_type === "poi").length
  const peerCount = siblings.filter((item) => item.place_type === place.place_type).length

  switch (place.place_type) {
    case "city":
    case "borough":
      return {
        title: "City lens",
        description: "This template prioritizes neighborhood quality, metro role, and the POIs that give the place texture.",
        body:
          "Use this page as a ranking shell first and an encyclopedia page second. The goal is to understand how this place breaks into districts, what its child places look like, and whether the metro context supports the score story.",
        topics: [
          formatCityTypeLabel(place.city_type) ?? formatPlaceTypeLabel(place.place_type),
          neighborhood_rankings.length > 0 ? "Neighborhood rankings" : "Awaiting neighborhood rankings",
          metro ? "Metro role in view" : "Metro role still unset",
        ],
        stats: [
          { label: "Direct neighborhoods", value: String(directNeighborhoods) },
          { label: "Direct POIs", value: String(directPois) },
          { label: "Peer cities", value: String(peerCount) },
        ],
        anchor: parent
          ? {
              label: "Parent region",
              href: `/places/${parent.id}`,
              title: parent.name,
              description: `This ${formatPlaceTypeLabel(place.place_type).toLowerCase()} sits inside ${formatPlaceTypeLabel(parent.place_type).toLowerCase()} context, so the regional page should stay one jump away.`,
            }
          : undefined,
      }
    case "neighborhood":
      return {
        title: "Neighborhood lens",
        description: "This template is about local lived feel, parent-city context, and the POIs that actually anchor daily use.",
        body:
          "A neighborhood page should feel tighter and more immediate than a city page. The real question is whether this district earns love on its own terms, not just whether the city around it is strong.",
        topics: [
          parent ? `Inside ${parent.name}` : "Missing parent city",
          top_pois.length > 0 ? "Local POIs in scope" : "POI layer still thin",
          siblings.length > 0 ? "Sibling districts nearby" : "No sibling districts surfaced",
        ],
        stats: [
          { label: "Local POIs", value: String(directPois) },
          { label: "Sibling neighborhoods", value: String(siblings.length) },
          { label: "Tagged days", value: String(place.usage.total_tag_count) },
        ],
        anchor: parent
          ? {
              label: `Parent ${formatPlaceTypeLabel(parent.place_type).toLowerCase()}`,
              href: `/places/${parent.id}`,
              title: parent.name,
              description: `The parent ${formatPlaceTypeLabel(parent.place_type).toLowerCase()} page should remain the main jump for broader rankings, metro context, and adjacent neighborhoods.`,
            }
          : undefined,
      }
    case "poi":
      return {
        title: "POI lens",
        description: "This template is intentionally specific: repeat use, immediate fit, and parent context matter more than broad regional narrative.",
        body:
          "A POI page should answer whether this exact place deserves to stay in the atlas and how it relates to the neighborhood or city around it. Precision matters more than scale here.",
        topics: [
          formatPoiSubtypeLabel(place.poi_subtype) ?? "General POI",
          place.airport_code ? `Airport ${place.airport_code}` : "No code-specific metadata",
          siblings.length > 0 ? "Nearby peer POIs surfaced" : "No nearby peer POIs surfaced",
        ],
        stats: [
          { label: "Peer POIs", value: String(siblings.length) },
          { label: "Tagged days", value: String(place.usage.total_tag_count) },
          { label: "Direct tags", value: String(place.usage.direct_tag_count) },
        ],
        anchor: parent
          ? {
              label: "Parent place",
              href: `/places/${parent.id}`,
              title: parent.name,
              description: "This POI should always stay legible relative to its parent neighborhood, borough, city, or state.",
            }
          : undefined,
      }
    default:
      return {
        title: "Regional lens",
        description: "This template is a shell for broader place context and child ranking, not a district-level page.",
        body:
          "Regional entries should stay cleaner and slightly more abstract. They work best when they anchor child rankings and geographic hierarchy rather than trying to behave like a neighborhood or POI page.",
        topics: [
          `${children.length} direct children`,
          top_pois.length > 0 ? "POI layer available" : "POI layer still thin",
          neighborhood_rankings.length > 0 ? "Ranking shell active" : "Ranking shell still sparse",
        ],
        stats: [
          { label: "Direct children", value: String(children.length) },
          { label: "Sibling regions", value: String(peerCount) },
          { label: "Ranked districts", value: String(neighborhood_rankings.length) },
        ],
        anchor: parent
          ? {
              label: "Parent geography",
              href: `/places/${parent.id}`,
              title: parent.name,
              description: "Keep the broader geographic ladder visible so the atlas never loses hierarchy context.",
            }
          : undefined,
      }
  }
}

export default function PlaceTemplateLens({ detail }: PlaceTemplateLensProps) {
  const config = buildLensConfig(detail)

  return (
    <SectionCard
      title={config.title}
      description={config.description}
      className="rounded-[30px] border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.08),rgba(255,255,255,0.02)_18%,rgba(0,0,0,0.42)_100%)] shadow-[0_30px_90px_rgba(0,0,0,0.35)]"
      contentClassName="space-y-5 p-4 sm:p-5"
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_320px]">
        <div className="space-y-4">
          <div className="rounded-[24px] border border-white/10 bg-black/30 p-4">
            <div className="text-[10px] uppercase tracking-[0.28em] text-white/38">How to read this page</div>
            <p className="mt-3 text-sm leading-6 text-white/68">{config.body}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {config.topics.map((topic) => (
                <span
                  key={topic}
                  className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[10px] uppercase tracking-[0.22em] text-white/52"
                >
                  {topic}
                </span>
              ))}
            </div>
          </div>

          {config.anchor ? (
            <Link href={config.anchor.href} className="block rounded-[22px] border border-white/10 bg-white/[0.03] p-4 transition hover:bg-white/[0.05]">
              <div className="text-[10px] uppercase tracking-[0.24em] text-white/38">{config.anchor.label}</div>
              <div className="mt-2 text-lg font-semibold text-white">{config.anchor.title}</div>
              <p className="mt-2 text-sm leading-6 text-white/58">{config.anchor.description}</p>
            </Link>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
          {config.stats.map((stat) => (
            <div key={stat.label} className="rounded-[20px] border border-white/10 bg-white/[0.03] p-4">
              <div className="text-[10px] uppercase tracking-[0.24em] text-white/38">{stat.label}</div>
              <div className="mt-2 text-2xl font-semibold text-white">{stat.value}</div>
            </div>
          ))}
        </div>
      </div>
    </SectionCard>
  )
}
