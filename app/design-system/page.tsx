"use client"

import { useState } from "react"
import { Settings2 } from "lucide-react"
import { AppShell } from "@/components/ui/app-shell"
import { PageHeader } from "@/components/ui/page-header"
import { SectionCard } from "@/components/ui/section-card"
import { MetricTile } from "@/components/ui/metric-tile"
import { StickyActionBar } from "@/components/ui/sticky-action-bar"
import { SelectorShell } from "@/components/selector-shell"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { APP_BRAND } from "@/lib/brand"

const SURFACE_SWATCHES = [
  { label: "Base", classes: "bg-black text-white border-white/10" },
  { label: "Card", classes: "bg-card text-foreground border-border" },
  { label: "Muted", classes: "bg-muted text-muted-foreground border-border" },
  { label: "Primary", classes: "bg-primary/15 text-primary border-primary/30" },
]

const STATUS_SWATCHES = [
  { label: "Success", classes: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35" },
  { label: "Warning", classes: "bg-amber-500/15 text-amber-300 border-amber-500/35" },
  { label: "Danger", classes: "bg-rose-500/15 text-rose-300 border-rose-500/35" },
  { label: "Info", classes: "bg-cyan-500/15 text-cyan-300 border-cyan-500/35" },
]

export default function DesignSystemPage() {
  const [isSelectorOpen, setIsSelectorOpen] = useState(false)

  return (
    <AppShell containerClassName="space-y-4">
      <PageHeader title="Design System" subtitle={`${APP_BRAND.name} UI reference`} backHref="/" />

      <SectionCard
        title="Purpose"
        description="Use this page as the canonical visual and interaction reference for future UI work."
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <MetricTile label="Density" value="Compact-first" hint="Prefer high signal, low copy." />
          <MetricTile label="Hierarchy" value="Header -> Section -> Action" hint="Avoid nested visual noise." />
          <MetricTile label="Patterns" value="Primitives first" hint="Reuse shell/header/card/selector." />
        </div>
      </SectionCard>

      <SectionCard title="Color + Surfaces" description="Reference semantic surfaces and state tones.">
        <div className="grid gap-2 sm:grid-cols-2">
          {SURFACE_SWATCHES.map((swatch) => (
            <div key={swatch.label} className={`rounded-xl border px-3 py-2 text-sm ${swatch.classes}`}>
              {swatch.label}
            </div>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {STATUS_SWATCHES.map((swatch) => (
            <div key={swatch.label} className={`rounded-xl border px-3 py-2 text-sm ${swatch.classes}`}>
              {swatch.label}
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="Symbols + Chips" description="Preferred compact patterns for state and selection.">
        <div className="flex flex-wrap gap-2">
          <span className="rounded-full border border-white/20 bg-black/70 px-2.5 py-1 text-xs">Selected</span>
          <span className="rounded-full border border-primary/40 bg-primary/15 px-2.5 py-1 text-xs">Priority 1</span>
          <span className="rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs">Synced</span>
          <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs">Pending</span>
          <span className="rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-xs">Manual override</span>
        </div>
      </SectionCard>

      <SectionCard
        title="Selectors"
        description="Search + compact sticky summary + minimal card rows are the default selector style."
      >
        <div className="flex flex-wrap items-center gap-2">
          <Input readOnly value="Search…" className="max-w-sm" />
          <Button variant="secondary" onClick={() => setIsSelectorOpen(true)} className="gap-2">
            <Settings2 className="h-4 w-4" />
            Open selector demo
          </Button>
        </div>
      </SectionCard>

      <StickyActionBar>
        <div className="flex items-center justify-between gap-3">
          <div className="text-xs text-muted-foreground">Sticky action bar reference</div>
          <Button size="sm">Primary action</Button>
        </div>
      </StickyActionBar>

      <SelectorShell
        isOpen={isSelectorOpen}
        onClose={() => setIsSelectorOpen(false)}
        title="Selector Demo"
        search={<Input placeholder="Search…" className="h-9" />}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setIsSelectorOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={() => setIsSelectorOpen(false)}>
              Apply
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="sticky top-0 z-20 -mx-4 border-b border-white/10 bg-black/95 px-4 py-2 text-xs text-muted-foreground backdrop-blur sm:-mx-6 sm:px-6">
            Compact sticky summary row
          </div>
          {["Row A", "Row B", "Row C", "Row D"].map((row) => (
            <div key={row} className="rounded-xl border border-white/10 bg-black/70 px-3 py-2 text-sm">
              {row}
            </div>
          ))}
        </div>
      </SelectorShell>
    </AppShell>
  )
}
