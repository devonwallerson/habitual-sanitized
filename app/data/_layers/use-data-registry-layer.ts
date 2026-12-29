"use client"

import { useCallback, useMemo } from "react"
import {
  DATA_CHART_ID,
  DATA_OVERLAY_DEFAULTS,
  DATA_TAB_CHART_ID_BY_TAB,
  type AnalyticsChartPreference,
  type AnalyticsOverlayPreference,
} from "@/lib/analytics-settings"

export type DataTabId = "overview" | "body_mind" | "training" | "lifestyle" | "snapshots" | "supercalendar"
export type BodyMindSubTabId = "body" | "mind"
export type SnapshotSubTabId = "weekly" | "monthly"
export type RangeOption = 90 | 180 | 365

export const DATA_TABS: { id: DataTabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "body_mind", label: "Body + Mind" },
  { id: "training", label: "Fitness" },
  { id: "lifestyle", label: "Lifestyle" },
  { id: "snapshots", label: "Snapshots" },
  { id: "supercalendar", label: "Supercalendar" },
]

export const BODY_MIND_SUB_TABS: { id: BodyMindSubTabId; label: string }[] = [
  { id: "body", label: "Body" },
  { id: "mind", label: "Mind" },
]

export const SNAPSHOT_SUB_TABS: { id: SnapshotSubTabId; label: string }[] = [
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
]

type RegistryLayerInput = {
  viceModeEnabled: boolean
  analyticsPreferencesData: {
    charts: AnalyticsChartPreference[]
    overlays: AnalyticsOverlayPreference[]
  } | undefined
}

export function useDataRegistryLayer({ viceModeEnabled, analyticsPreferencesData }: RegistryLayerInput) {
  const chartPreferenceMap = useMemo(
    () => new Map((analyticsPreferencesData?.charts ?? []).map((item) => [item.chartId, item])),
    [analyticsPreferencesData?.charts]
  )

  const tabs = useMemo(
    () => (viceModeEnabled ? DATA_TABS : DATA_TABS.filter((tab) => tab.id !== "lifestyle")),
    [viceModeEnabled]
  )

  const visibleTabs = useMemo(() => {
    const resolved = tabs
      .map((tab, index) => {
        const chartId = DATA_TAB_CHART_ID_BY_TAB[tab.id]
        const pref = chartPreferenceMap.get(chartId)
        return {
          ...tab,
          enabled: pref?.enabled ?? true,
          displayOrder: pref?.displayOrder ?? (index + 1) * 10,
        }
      })
      .filter((tab) => tab.enabled)
      .sort((a, b) => (a.displayOrder === b.displayOrder ? a.label.localeCompare(b.label) : a.displayOrder - b.displayOrder))

    return resolved.length > 0 ? resolved.map(({ id, label }) => ({ id, label })) : tabs
  }, [chartPreferenceMap, tabs])

  const showVacationDaysChart = useMemo(
    () => chartPreferenceMap.get(DATA_CHART_ID.vacationDays)?.enabled ?? false,
    [chartPreferenceMap]
  )

  const showCategoryShareChart = useMemo(
    () => chartPreferenceMap.get(DATA_CHART_ID.categoryShare)?.enabled ?? false,
    [chartPreferenceMap]
  )

  const overlayPreferences = useMemo(() => {
    const fromSettings = analyticsPreferencesData?.overlays ?? []
    if (fromSettings.length > 0) return fromSettings
    return DATA_OVERLAY_DEFAULTS.map((overlay) => ({
      overlayId: overlay.overlayId,
      label: overlay.label,
      defaultEnabled: overlay.defaultEnabled,
      defaultOrder: overlay.defaultOrder,
      enabled: overlay.defaultEnabled,
      displayOrder: overlay.defaultOrder,
      metadata: overlay.metadata,
    }))
  }, [analyticsPreferencesData?.overlays])

  const enabledOverlayPreferences = useMemo(
    () =>
      overlayPreferences
        .filter((overlay) => overlay.enabled && (viceModeEnabled || overlay.overlayId !== "weed_marker"))
        .sort((a, b) =>
          a.displayOrder === b.displayOrder ? a.label.localeCompare(b.label) : a.displayOrder - b.displayOrder
        ),
    [overlayPreferences, viceModeEnabled]
  )

  const enabledOverlayLabels = useMemo(
    () => enabledOverlayPreferences.map((overlay) => overlay.label),
    [enabledOverlayPreferences]
  )

  const enabledOverlayIdSet = useMemo(
    () => new Set(enabledOverlayPreferences.map((overlay) => overlay.overlayId)),
    [enabledOverlayPreferences]
  )

  const hasOverlayEnabled = useCallback(
    (overlayId: string) => enabledOverlayIdSet.has(overlayId),
    [enabledOverlayIdSet]
  )

  return {
    tabs,
    visibleTabs,
    showVacationDaysChart,
    showCategoryShareChart,
    enabledOverlayPreferences,
    enabledOverlayLabels,
    hasOverlayEnabled,
  }
}
