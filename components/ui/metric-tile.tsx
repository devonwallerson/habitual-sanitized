import { cn } from "@/lib/utils"

type MetricTileProps = {
  label: string
  value: string
  hint?: string
  className?: string
}

export function MetricTile({ label, value, hint, className }: MetricTileProps) {
  return (
    <div className={cn("rounded-lg border border-border/70 bg-card/70 px-3 py-2", className)}>
      <div className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold leading-tight">{value}</div>
      {hint ? <div className="text-xs text-muted-foreground">{hint}</div> : null}
    </div>
  )
}
