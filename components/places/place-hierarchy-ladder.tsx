import Link from "next/link"
import type { PlaceLineageNode } from "@/app/actions/places"
import { cn } from "@/lib/utils"

type PlaceHierarchyLadderProps = {
  lineage: PlaceLineageNode[]
  className?: string
}

export default function PlaceHierarchyLadder({ lineage, className }: PlaceHierarchyLadderProps) {
  if (lineage.length === 0) return null

  return (
    <div
      className={cn(
        "relative z-10 overflow-hidden text-[10px] uppercase leading-6 tracking-[0.12em] text-zinc-400 sm:text-[11px] sm:tracking-[0.14em]",
        className
      )}
    >
      {lineage.map((node, index) => {
        const isCurrent = index === lineage.length - 1
        return (
          <span key={node.id}>
            <Link
              href={`/places/${node.id}`}
              className={cn(
                "inline text-balance break-words transition",
                isCurrent ? "text-zinc-200" : "text-zinc-400 hover:text-[hsl(var(--magenta))]"
              )}
            >
              {node.name}
            </Link>
            {index < lineage.length - 1 ? <span className="mx-1 text-zinc-700/80">/</span> : null}
          </span>
        )
      })}
    </div>
  )
}
