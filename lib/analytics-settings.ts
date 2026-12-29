export type AnalyticsChartRegistrySeed = {
  chartId: string
  section: string
  title: string
  description: string | null
  defaultEnabled: boolean
  defaultOrder: number
  dependencies: string[]
  metadata: Record<string, unknown>
}

export type AnalyticsOverlayRegistrySeed = {
  overlayId: string
  label: string
  defaultEnabled: boolean
  defaultOrder: number
  metadata: Record<string, unknown>
}

export type AnalyticsChartPreference = {
  chartId: string
  section: string
  title: string
  description: string | null
  defaultEnabled: boolean
  defaultOrder: number
  enabled: boolean
  displayOrder: number
  dependencies: string[]
  metadata: Record<string, unknown>
  options: Record<string, unknown>
}

export type AnalyticsOverlayPreference = {
  overlayId: string
  label: string
  defaultEnabled: boolean
  defaultOrder: number
  enabled: boolean
  displayOrder: number
  metadata: Record<string, unknown>
}

export const DATA_TAB_CHART_ID_BY_TAB = {
  overview: "data_tab_overview",
  body_mind: "data_tab_body_mind",
  training: "data_tab_training",
  lifestyle: "data_tab_lifestyle",
  snapshots: "data_tab_snapshots",
  supercalendar: "data_tab_supercalendar",
} as const

export const DATA_CHART_ID = {
  vacationDays: "data_chart_vacation_days",
  categoryShare: "data_chart_category_share",
} as const

export const DATA_CHART_REGISTRY_DEFAULTS: AnalyticsChartRegistrySeed[] = [
  {
    chartId: DATA_TAB_CHART_ID_BY_TAB.overview,
    section: "tabs",
    title: "Overview",
    description: "Primary trends and health snapshot dashboard.",
    defaultEnabled: true,
    defaultOrder: 10,
    dependencies: [],
    metadata: { surface: "tab", tabId: "overview" },
  },
  {
    chartId: DATA_TAB_CHART_ID_BY_TAB.body_mind,
    section: "tabs",
    title: "Body & Mind",
    description: "Body and mind analytics surfaces.",
    defaultEnabled: true,
    defaultOrder: 20,
    dependencies: [],
    metadata: { surface: "tab", tabId: "body_mind" },
  },
  {
    chartId: DATA_TAB_CHART_ID_BY_TAB.training,
    section: "tabs",
    title: "Training",
    description: "Training volume, consistency, and progression.",
    defaultEnabled: true,
    defaultOrder: 30,
    dependencies: [],
    metadata: { surface: "tab", tabId: "training" },
  },
  {
    chartId: DATA_TAB_CHART_ID_BY_TAB.lifestyle,
    section: "tabs",
    title: "Lifestyle",
    description: "Lifestyle behavior and context signals.",
    defaultEnabled: true,
    defaultOrder: 40,
    dependencies: [],
    metadata: { surface: "tab", tabId: "lifestyle", viceSensitive: true },
  },
  {
    chartId: DATA_TAB_CHART_ID_BY_TAB.snapshots,
    section: "tabs",
    title: "Snapshots",
    description: "Weekly and monthly rollups.",
    defaultEnabled: true,
    defaultOrder: 50,
    dependencies: [],
    metadata: { surface: "tab", tabId: "snapshots" },
  },
  {
    chartId: DATA_TAB_CHART_ID_BY_TAB.supercalendar,
    section: "tabs",
    title: "Supercalendar",
    description: "Month view with completion, training, recovery, and context overlays.",
    defaultEnabled: true,
    defaultOrder: 60,
    dependencies: [],
    metadata: { surface: "tab", tabId: "supercalendar" },
  },
  {
    chartId: DATA_CHART_ID.vacationDays,
    section: "overview",
    title: "Vacation days",
    description: "Vacation-tagged days timeline.",
    defaultEnabled: false,
    defaultOrder: 210,
    dependencies: [],
    metadata: { surface: "chart", chartKey: "vacation_days", lowSignal: true },
  },
  {
    chartId: DATA_CHART_ID.categoryShare,
    section: "lifestyle",
    title: "Category share",
    description: "Event category distribution across the selected range.",
    defaultEnabled: false,
    defaultOrder: 220,
    dependencies: [],
    metadata: { surface: "chart", chartKey: "category_share", lowSignal: true },
  },
]

export const DATA_OVERLAY_DEFAULTS: AnalyticsOverlayRegistrySeed[] = [
  {
    overlayId: "daily_completion",
    label: "Daily completion",
    defaultEnabled: true,
    defaultOrder: 10,
    metadata: { group: "supercalendar" },
  },
  {
    overlayId: "workout_type",
    label: "Workout type",
    defaultEnabled: true,
    defaultOrder: 20,
    metadata: { group: "supercalendar" },
  },
  {
    overlayId: "sleep_quality_band",
    label: "Sleep quality band",
    defaultEnabled: true,
    defaultOrder: 30,
    metadata: { group: "supercalendar" },
  },
  {
    overlayId: "total_sleep_hours",
    label: "Total sleep hours",
    defaultEnabled: true,
    defaultOrder: 40,
    metadata: { group: "supercalendar" },
  },
  {
    overlayId: "sauna_badge",
    label: "Sauna marker",
    defaultEnabled: true,
    defaultOrder: 50,
    metadata: { group: "supercalendar" },
  },
  {
    overlayId: "travel_marker",
    label: "Travel marker",
    defaultEnabled: true,
    defaultOrder: 60,
    metadata: { group: "supercalendar" },
  },
  {
    overlayId: "mood_composite_band",
    label: "Mood composite",
    defaultEnabled: true,
    defaultOrder: 70,
    metadata: { group: "supercalendar" },
  },
  {
    overlayId: "weed_marker",
    label: "Weed usage marker",
    defaultEnabled: false,
    defaultOrder: 80,
    metadata: { group: "supercalendar", viceSensitive: true },
  },
]
