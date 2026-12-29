"use client"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type {
  BodyMindSubTabId,
  DataTabId,
  RangeOption,
  SnapshotSubTabId,
} from "@/app/data/_layers/use-data-registry-layer"

type TabOption<T extends string> = {
  id: T
  label: string
}

type DataSurfaceControlsProps = {
  visibleTabs: Array<TabOption<DataTabId>>
  activeTab: DataTabId
  onActiveTabChange: (tab: DataTabId) => void
  rangeDays: RangeOption
  onRangeChange: (range: RangeOption) => void
  onRefresh: () => void
  isRefreshing: boolean
  bodyMindSubTabs: Array<TabOption<BodyMindSubTabId>>
  bodyMindSubTab: BodyMindSubTabId
  onBodyMindSubTabChange: (tab: BodyMindSubTabId) => void
  snapshotSubTabs: Array<TabOption<SnapshotSubTabId>>
  snapshotSubTab: SnapshotSubTabId
  onSnapshotSubTabChange: (tab: SnapshotSubTabId) => void
}

export function DataSurfaceControls({
  visibleTabs,
  activeTab,
  onActiveTabChange,
  rangeDays,
  onRangeChange,
  onRefresh,
  isRefreshing,
  bodyMindSubTabs,
  bodyMindSubTab,
  onBodyMindSubTabChange,
  snapshotSubTabs,
  snapshotSubTab,
  onSnapshotSubTabChange,
}: DataSurfaceControlsProps) {
  return (
    <div className="space-y-2">
      <div className="sticky top-[calc(env(safe-area-inset-top)+0.4rem)] z-10 rounded-xl border border-white/10 bg-black/70 px-2 py-2 backdrop-blur-md sm:static sm:bg-transparent sm:border-0 sm:px-0 sm:py-0">
        <div className="overflow-x-auto">
          <div className="flex gap-1.5 min-w-max">
            {visibleTabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => onActiveTabChange(tab.id)}
                className={cn(
                  "min-h-11 px-3 py-2 rounded-full text-xs font-medium transition-all duration-150",
                  "whitespace-nowrap border",
                  activeTab === tab.id
                    ? "bg-fuchsia-500/18 text-fuchsia-300 border-fuchsia-500/45 shadow-[0_0_0_1px_rgba(217,70,239,0.2)]"
                    : "bg-white/[0.04] text-muted-foreground border-white/10 hover:bg-white/[0.08]"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-2 flex items-center gap-1.5 overflow-x-auto">
          {[90, 180, 365].map((range) => (
            <button
              key={range}
              onClick={() => onRangeChange(range as RangeOption)}
              className={cn(
                "min-h-10 px-3 py-2 rounded-full border text-xs uppercase tracking-wide whitespace-nowrap",
                rangeDays === range
                  ? "border-fuchsia-500/45 text-fuchsia-300 bg-fuchsia-500/12"
                  : "border-white/10 bg-white/[0.03] text-muted-foreground hover:bg-white/[0.07]"
              )}
            >
              {range}d
            </button>
          ))}
          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="ml-auto h-11 text-xs border-white/15 bg-white/[0.03] hover:bg-white/[0.08]"
          >
            {isRefreshing ? "Refreshing..." : "Refresh"}
          </Button>
        </div>
      </div>

      {activeTab === "body_mind" && (
        <div className="overflow-x-auto">
          <div className="flex gap-1.5 min-w-max sm:gap-2">
            {bodyMindSubTabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => onBodyMindSubTabChange(tab.id)}
                className={cn(
                  "min-h-11 px-3 py-2 rounded-full text-xs font-medium transition-all duration-150",
                  "whitespace-nowrap border",
                  bodyMindSubTab === tab.id
                    ? "bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/40"
                    : "bg-white/[0.03] text-muted-foreground border-white/10 hover:bg-white/[0.08]"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {activeTab === "snapshots" && (
        <div className="overflow-x-auto">
          <div className="flex gap-1.5 min-w-max sm:gap-2">
            {snapshotSubTabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => onSnapshotSubTabChange(tab.id)}
                className={cn(
                  "min-h-11 px-3 py-2 rounded-full text-xs font-medium transition-all duration-150",
                  "whitespace-nowrap border",
                  snapshotSubTab === tab.id
                    ? "bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/40"
                    : "bg-white/[0.03] text-muted-foreground border-white/10 hover:bg-white/[0.08]"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
