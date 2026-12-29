"use client"

import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from "react"
import {
  ChevronLeft,
  ChevronRight,
  Clock3,
  Dumbbell,
  Flame,
  Leaf,
  MoonStar,
  Plane,
  Smile,
} from "lucide-react"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Brush,
  ComposedChart,
  CartesianGrid,
  Line,
  LineChart,
  LabelList,
  Label,
  Legend,
  Pie,
  PieChart,
  Cell,
  Scatter,
  ScatterChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  ReferenceArea,
  ReferenceLine,
  ZAxis,
} from "recharts"
import type { XAxisProps, YAxisProps } from "recharts"
import type { TooltipContentProps } from "recharts/types/component/Tooltip"
import type { Payload, ValueType, NameType } from "recharts/types/component/DefaultTooltipContent"
import type { Props as RechartsLabelProps } from "recharts/types/component/Label"
import type { RenderableText } from "recharts/types/component/Text"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SelectorSheet } from "@/components/ui/selector-sheet"
import { cn } from "@/lib/utils"
import { PageHeader } from "@/components/ui/page-header"
import { DataSurfaceControls } from "@/components/data/data-surface-controls"
import { buildScopedSettingsHref, withReturnTo } from "@/lib/navigation"
import { formatDateForDB } from "@/lib/calendar-utils"
import { dateStringToDate } from "@/lib/date-utils"
import type { FitnessSessionAnalyticsRow } from "@/app/actions/fitness-session-analytics"
import { useDataFetchLayer } from "@/app/data/_layers/use-data-fetch-layer"
import {
  DATA_TABS,
  BODY_MIND_SUB_TABS,
  SNAPSHOT_SUB_TABS,
  useDataRegistryLayer,
  type BodyMindSubTabId,
  type DataTabId,
  type RangeOption,
  type SnapshotSubTabId,
} from "@/app/data/_layers/use-data-registry-layer"
import {
  buildFallbackFitnessSessions,
  buildMoodCompositeBreakdown,
  buildSexCadenceStats,
  buildSleepScoreBedtimeModel,
} from "@/app/data/_layers/metric-layer"
import { useConfig } from "@/components/config-provider"
import { useUserSettings } from "@/components/user-settings-provider"
import { useDailySupplementDefinitions } from "@/features/daily/hooks/use-daily-supplement-definitions"
import { DEFAULT_BAR_WEIGHT } from "@/lib/workouts"
import { calculateCompletion } from "@/lib/completion-calculator"
import {
  buildSupplementAnalyticsSeries,
  collectSupplementAnalyticsDates,
  computeSupplementSeriesStats,
  getSupplementDisplayName,
  normalizeSupplementLogs,
  resolveSupplementDefinition,
} from "@/lib/daily-settings"
import type { WeedUsageValue } from "@/lib/weed"
import {
  MOOD_COMPOSITE_BAND_THRESHOLDS,
  MOOD_COMPOSITE_COMPONENT_CONFIG,
  computeMoodComposite,
} from "@/lib/mood-composite"

const CHART_COLORS = {
  primary: "hsl(var(--magenta))",
  muted: "hsl(var(--muted-foreground))",
  positive: "hsl(var(--chart-positive))",
  neutral: "hsl(var(--chart-neutral))",
  negative: "hsl(var(--chart-negative))",
  info: "hsl(var(--chart-info))",
}

const WEEKLY_STEPS_GUIDANCE = {
  min: 56000,
  target: 70000,
  max: 84000,
} as const

const AMENITY_EVENT_IDS = ["sauna", "hot_tub", "steam_room"] as const
const TRAVEL_EVENT_IDS = new Set(["road_trip", "flight", "hotel", "airbnb"])
const LIFESTYLE_CATEGORY_LABELS: Record<string, string> = {
  habit: "Habits",
  health: "Health",
  social: "Social",
  physical_activity: "Fitness",
  vice: "Vices",
  wellness: "Wellness",
}

const LIFESTYLE_CATEGORY_COLORS: Record<string, string> = {
  habit: CHART_COLORS.positive,
  health: CHART_COLORS.info,
  social: CHART_COLORS.primary,
  physical_activity: CHART_COLORS.neutral,
  vice: CHART_COLORS.negative,
  wellness: CHART_COLORS.info,
}

const CATEGORICAL_COLORS = [
  "hsl(var(--chart-1))",
  "hsl(var(--chart-2))",
  "hsl(var(--chart-3))",
  "hsl(var(--chart-4))",
  "hsl(var(--chart-5))",
  "hsl(var(--magenta))",
]

const GYM_SHARE_COLORS = CATEGORICAL_COLORS

const WEED_SCORES: Record<string, number> = {
  low: 1,
  medium: 3,
  high: 5,
  wake_and_bake: 7,
}

type SupercalendarView = "core" | "recovery" | "training" | "context"

const SUPERCALENDAR_VIEW_OPTIONS: Array<{ id: SupercalendarView; label: string }> = [
  { id: "core", label: "Core" },
  { id: "recovery", label: "Recovery" },
  { id: "training", label: "Training" },
  { id: "context", label: "Context" },
]

type CorrelationTone = "positive" | "neutral" | "info" | "negative"

const CORRELATION_TONE_ORDER: CorrelationTone[] = ["positive", "neutral", "info", "negative"]
const CORRELATION_TONE_META: Record<CorrelationTone, { label: string; color: string }> = {
  positive: { label: "Aligned", color: CHART_COLORS.positive },
  neutral: { label: "High + high", color: CHART_COLORS.neutral },
  info: { label: "Low + low", color: CHART_COLORS.info },
  negative: { label: "Misaligned", color: CHART_COLORS.negative },
}

const summarizeCorrelationPoints = (
  points: Array<{ color: string }>
): {
  total: number
  counts: Record<CorrelationTone, number>
  dominantTone: CorrelationTone | null
  dominantCount: number
} => {
  const counts: Record<CorrelationTone, number> = {
    positive: 0,
    neutral: 0,
    info: 0,
    negative: 0,
  }

  points.forEach((point) => {
    const tone = CORRELATION_TONE_ORDER.find((candidate) => CORRELATION_TONE_META[candidate].color === point.color)
    if (tone) counts[tone] += 1
  })

  let dominantTone: CorrelationTone | null = null
  let dominantCount = 0
  CORRELATION_TONE_ORDER.forEach((tone) => {
    if (counts[tone] > dominantCount) {
      dominantTone = tone
      dominantCount = counts[tone]
    }
  })

  return {
    total: points.length,
    counts,
    dominantTone,
    dominantCount,
  }
}

const formatDateTick = (value: string) => {
  const date = dateStringToDate(value)
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" })
}

type ChartTooltipProps = TooltipContentProps<ValueType, NameType>

const ChartTooltip = ({ active, payload, label, formatter, labelFormatter }: ChartTooltipProps) => {
  if (!active || !payload?.length) return null

  const payloadEntries = payload as Payload<ValueType, NameType>[]
  const formattedLabel = (() => {
    if (labelFormatter) return labelFormatter(label, payloadEntries)
    if (typeof label === "string" && /^\d{4}-\d{2}-\d{2}$/.test(label)) {
      return formatDateTick(label)
    }
    return label
  })()

  return (
    <div className="rounded-lg border border-border/70 bg-popover/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
      {formattedLabel ? (
        <div className="mb-1 text-[11px] font-medium text-muted-foreground">{formattedLabel}</div>
      ) : null}
      <div className="space-y-1">
        {payloadEntries.map((item, index) => {
          if (item.value === undefined || item.value === null) return null
          const rawName = item.name as unknown
          const resolvedName =
            typeof rawName === "function"
              ? (rawName as (obj: unknown) => unknown)(item.payload)
              : rawName
          const nameLabel = resolvedName ?? item.dataKey ?? "Value"
          let value: ReactNode = item.value
          let labelText: ReactNode = String(nameLabel)
          if (formatter) {
            const result = formatter(item.value, nameLabel as NameType, item, index, payloadEntries)
            if (Array.isArray(result)) {
              value = result[0]
              labelText = result[1]
            } else {
              value = result
            }
          }
          const percent = typeof item.payload?.percent === "number" ? Math.round(item.payload.percent * 100) : null
          const color = item.color ?? item.stroke ?? "hsl(var(--foreground))"
          return (
            <div key={`${name}-${index}`} className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ background: color }} />
                <span className="text-muted-foreground">{labelText}</span>
              </div>
              <span className="font-semibold text-foreground tabular-nums">
                {value}
                {percent !== null ? ` (${percent}%)` : ""}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

ChartTooltip.displayName = "ChartTooltip"

const makeCenterLabel = (value: string, subtitle: string) => {
  const CenterLabel = ({ viewBox }: RechartsLabelProps) => {
    const cx = viewBox && "cx" in viewBox ? viewBox.cx : undefined
    const cy = viewBox && "cy" in viewBox ? viewBox.cy : undefined
    if (cx === undefined || cy === undefined) return null
    return (
      <g>
        <text x={cx} y={cy - 2} textAnchor="middle" fill="hsl(var(--foreground))" fontSize={12} fontWeight={600}>
          {value}
        </text>
        <text x={cx} y={cy + 12} textAnchor="middle" fill="hsl(var(--muted-foreground))" fontSize={10}>
          {subtitle}
        </text>
      </g>
    )
  }
  CenterLabel.displayName = "CenterLabel"
  return CenterLabel
}

const formatLegendLabel = (value: string) =>
  value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase())

const formatWeekRangeLabel = (value: string) => {
  if (!value) return value
  const start = dateStringToDate(value)
  if (Number.isNaN(start.getTime())) return value
  const end = new Date(start)
  end.setDate(start.getDate() + 6)
  const startLabel = start.toLocaleDateString(undefined, { month: "short", day: "numeric" })
  const endLabel = end.toLocaleDateString(undefined, { month: "short", day: "numeric" })
  return `${startLabel}–${endLabel}`
}

const formatMonthLabel = (value: string) => {
  if (!value) return value
  const date = dateStringToDate(`${value}-01`)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString(undefined, { month: "short", year: "2-digit" })
}

const formatProgramDayLabel = (value: string) => {
  const map: Record<string, string> = {
    upper_a: "Upper A",
    lower_a: "Lower A",
    upper_b: "Upper B",
    lower_b: "Lower B",
    active_recovery: "Recovery",
    full_rest: "Rest",
    spa_recovery: "Spa",
    legacy_tag: "Legacy",
    __other_days__: "Other days",
    rest: "Rest",
  }
  return map[value] ?? formatLegendLabel(value)
}

const isNumber = (value: unknown): value is number => typeof value === "number" && !Number.isNaN(value)
const asRecord = (value: unknown): Record<string, unknown> | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

const axisStyle = {
  tickLine: false,
  axisLine: { stroke: "hsl(var(--border))" },
}

const ChartXAxis = (props: XAxisProps) => <XAxis {...axisStyle} {...props} />
const ChartYAxis = (props: YAxisProps) => <YAxis {...axisStyle} {...props} />

const ADAPTIVE_MAX_DAYS = 365
const MIN_DATA_POINTS = 7
const MINUTES_PER_DAY = 24 * 60
const NOON_MINUTES = 12 * 60
const PREFERRED_SLEEP_START_MIN = 24 * 60
const PREFERRED_SLEEP_END_MIN = 9 * 60
const SLEEP_TIMELINE_DOMAIN: [number, number] = [19 * 60, 33 * 60]
const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const WEEKDAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const
type WeekdayKey = (typeof WEEKDAY_KEYS)[number]

const getTimeMinutes = (value: string | null) => {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.getHours() * 60 + date.getMinutes()
}

const normalizeSleepMinutes = (minutes: number) =>
  minutes < NOON_MINUTES ? minutes + MINUTES_PER_DAY : minutes

const formatClockTime = (minutes: number) => {
  const normalized = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
  const hours24 = Math.floor(normalized / 60)
  const minutesPart = String(normalized % 60).padStart(2, "0")
  const period = hours24 >= 12 ? "PM" : "AM"
  const hours12 = hours24 % 12 || 12
  return `${hours12}:${minutesPart} ${period}`
}

const formatClockTick = (minutes: number) => {
  const normalized = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
  const hours24 = Math.floor(normalized / 60)
  const hours12 = hours24 % 12 || 12
  const suffix = hours24 >= 12 ? "p" : "a"
  return `${hours12}${suffix}`
}

const quantile = (sorted: number[], q: number) => {
  if (sorted.length === 0) return null
  const position = (sorted.length - 1) * q
  const base = Math.floor(position)
  const rest = position - base
  const next = sorted[base + 1]
  if (next === undefined) return sorted[base]
  return sorted[base] + rest * (next - sorted[base])
}

const SleepWindowTooltip = ({ active, payload, label }: ChartTooltipProps) => {
  if (!active || !payload?.length) return null
  const entry = payload[0]?.payload as { startLabel?: string; endLabel?: string; duration?: number } | undefined
  if (!entry) return null
  const formattedLabel =
    typeof label === "string" && /^\d{4}-\d{2}-\d{2}$/.test(label) ? formatDateTick(label) : label
  const durationMinutes = typeof entry.duration === "number" ? Math.max(0, entry.duration) : null
  const durationLabel = (() => {
    if (durationMinutes === null) return null
    const hours = Math.floor(durationMinutes / 60)
    const minutes = Math.round(durationMinutes % 60)
    if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`
    if (hours > 0) return `${hours}h`
    return `${minutes}m`
  })()
  return (
    <div className="rounded-lg border border-border/70 bg-popover/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
      {formattedLabel ? (
        <div className="mb-1 text-[11px] font-medium text-muted-foreground">{formattedLabel}</div>
      ) : null}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-3">
          <span className="text-muted-foreground">Bedtime</span>
          <span className="font-semibold text-foreground tabular-nums">{entry.startLabel ?? "—"}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-muted-foreground">Wake</span>
          <span className="font-semibold text-foreground tabular-nums">{entry.endLabel ?? "—"}</span>
        </div>
        {durationLabel ? (
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Duration</span>
            <span className="font-semibold text-foreground tabular-nums">{durationLabel}</span>
          </div>
        ) : null}
      </div>
    </div>
  )
}

const BoxPlotTooltip = ({ active, payload }: ChartTooltipProps) => {
  if (!active || !payload?.length) return null
  const entry = payload[0]?.payload as
    | { day?: string; min?: number; q1?: number; median?: number; q3?: number; max?: number; count?: number }
    | undefined
  if (!entry) return null
  const formatHours = (value?: number) => (typeof value === "number" ? `${value.toFixed(1)} hrs` : "—")
  return (
    <div className="rounded-lg border border-border/70 bg-popover/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
      <div className="mb-1 text-[11px] font-medium text-muted-foreground">{entry.day ?? "Weekday"}</div>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-3">
          <span className="text-muted-foreground">Min</span>
          <span className="font-semibold text-foreground tabular-nums">{formatHours(entry.min)}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-muted-foreground">Q1</span>
          <span className="font-semibold text-foreground tabular-nums">{formatHours(entry.q1)}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-muted-foreground">Median</span>
          <span className="font-semibold text-foreground tabular-nums">{formatHours(entry.median)}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-muted-foreground">Q3</span>
          <span className="font-semibold text-foreground tabular-nums">{formatHours(entry.q3)}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-muted-foreground">Max</span>
          <span className="font-semibold text-foreground tabular-nums">{formatHours(entry.max)}</span>
        </div>
        {typeof entry.count === "number" ? (
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Nights</span>
            <span className="font-semibold text-foreground tabular-nums">{entry.count}</span>
          </div>
        ) : null}
      </div>
    </div>
  )
}

const SleepScoreBedtimeTooltip = ({ active, payload }: ChartTooltipProps) => {
  if (!active || !payload?.length) return null
  const point = payload[0]?.payload as
    | {
        date?: string
        bedtimeLabel?: string
        sleepScore?: number
        outsideWindow?: boolean
        isOutlier?: boolean
      }
    | undefined
  if (!point) return null
  return (
    <div className="rounded-lg border border-border/70 bg-popover/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
      <div className="mb-1 text-[11px] font-medium text-muted-foreground">
        {typeof point.date === "string" ? formatDateTick(point.date) : "Night"}
      </div>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-3">
          <span className="text-muted-foreground">Bedtime</span>
          <span className="font-semibold text-foreground tabular-nums">{point.bedtimeLabel ?? "—"}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-muted-foreground">Sleep score</span>
          <span className="font-semibold text-foreground tabular-nums">
            {isNumber(point.sleepScore) ? Math.round(point.sleepScore) : "—"}
          </span>
        </div>
        <div className="text-[11px] text-muted-foreground">
          {point.isOutlier ? "Outlier bedtime" : point.outsideWindow ? "Outside preferred window" : "Inside preferred window"}
        </div>
      </div>
    </div>
  )
}

export default function DataPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#050505]" />}>
      <DataPageContent />
    </Suspense>
  )
}

function DataPageContent() {
  const { moods, events } = useConfig()
  const { viceModeEnabled, calorieTrackingEnabled, appetiteTrackingEnabled, socialMediaTrackingEnabled } = useUserSettings()
  const pathname = usePathname()
  const router = useRouter()
  const searchParams = useSearchParams()
  const settingsHref = buildScopedSettingsHref(withReturnTo(pathname, searchParams), "apps", undefined, {
    fromApp: true,
  })
  const tabParam = searchParams.get("tab")
  const normalizedTabParam = tabParam?.toLowerCase()
  const [activeTab, setActiveTab] = useState<DataTabId>(() => {
    if (normalizedTabParam && DATA_TABS.some((tab) => tab.id === normalizedTabParam)) {
      return normalizedTabParam as DataTabId
    }
    return "overview"
  })
  const [bodyMindSubTab, setBodyMindSubTab] = useState<BodyMindSubTabId>("body")
  const [snapshotSubTab, setSnapshotSubTab] = useState<SnapshotSubTabId>("weekly")
  const [rangeDays, setRangeDays] = useState<RangeOption>(90)
  const [supercalendarView, setSupercalendarView] = useState<SupercalendarView>("core")
  const [selectedSupercalendarDate, setSelectedSupercalendarDate] = useState<string | null>(null)
  const [activeSupercalendarMonth, setActiveSupercalendarMonth] = useState(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), 1)
  })
  const [ratingStateFilter, setRatingStateFilter] = useState<string>("all")
  const [ratingCityTypeFilter, setRatingCityTypeFilter] = useState<string>("all")
  useEffect(() => {
    if (normalizedTabParam === "locations") {
      router.replace("/places?tab=locations")
    }
  }, [normalizedTabParam, router])
  const todayKey = formatDateForDB(new Date())
  const { definitions: allSupplementDefinitions } = useDailySupplementDefinitions()
  const supplementDefinitions = useMemo(
    () => allSupplementDefinitions.filter((definition) => definition.active),
    [allSupplementDefinitions]
  )
  const creatineDefinition = useMemo(
    () => resolveSupplementDefinition(supplementDefinitions, "creatine"),
    [supplementDefinitions]
  )
  const minoxidilDefinition = useMemo(
    () => resolveSupplementDefinition(supplementDefinitions, "minoxidil"),
    [supplementDefinitions]
  )
  const creatineLabel = creatineDefinition?.name ?? "Creatine"
  const minoxidilLabel = minoxidilDefinition?.name ?? "Minoxidil"
  const showCreatineAnalytics = Boolean(creatineDefinition)
  const showMinoxidilAnalytics = Boolean(minoxidilDefinition)
  const hasSupplementSpotlightAnalytics = showCreatineAnalytics || showMinoxidilAnalytics
  const fetchWindow = useMemo(() => {
    const end = new Date()
    const start = new Date()
    const fetchDays = Math.max(rangeDays, ADAPTIVE_MAX_DAYS)
    start.setDate(end.getDate() - (fetchDays - 1))
    return { start: formatDateForDB(start), end: formatDateForDB(end) }
  }, [rangeDays])
  const minSupercalendarMonth = useMemo(() => {
    const start = dateStringToDate(fetchWindow.start)
    return new Date(start.getFullYear(), start.getMonth(), 1)
  }, [fetchWindow.start])
  const maxSupercalendarMonth = useMemo(() => {
    const end = dateStringToDate(fetchWindow.end)
    return new Date(end.getFullYear(), end.getMonth(), 1)
  }, [fetchWindow.end])
  useEffect(() => {
    if (activeSupercalendarMonth < minSupercalendarMonth) {
      setActiveSupercalendarMonth(minSupercalendarMonth)
      return
    }
    if (activeSupercalendarMonth > maxSupercalendarMonth) {
      setActiveSupercalendarMonth(maxSupercalendarMonth)
    }
  }, [activeSupercalendarMonth, maxSupercalendarMonth, minSupercalendarMonth])
  const dataFetchOptions = useMemo(() => {
    const needsTrainingData =
      activeTab === "overview" ||
      activeTab === "training" ||
      activeTab === "snapshots" ||
      activeTab === "supercalendar"
    const needsLocationTags =
      activeTab === "overview" ||
      activeTab === "snapshots" ||
      activeTab === "supercalendar"
    const needsGyms = activeTab === "training" || activeTab === "snapshots"
    return {
      includeWorkouts: needsTrainingData,
      includeFitnessSessions: needsTrainingData,
      includeLocationTags: needsLocationTags,
      includeGyms: needsGyms,
    }
  }, [activeTab])

  const {
    entries,
    workoutEntries,
    fitnessSessions,
    locationTags,
    gyms,
    analyticsPreferencesData,
    isRefreshing,
    handleRefresh,
    isLoading,
    loadError,
  } = useDataFetchLayer(fetchWindow, dataFetchOptions)

  const {
    visibleTabs,
    showVacationDaysChart,
    showCategoryShareChart,
    enabledOverlayLabels,
    hasOverlayEnabled,
  } = useDataRegistryLayer({
    viceModeEnabled,
    analyticsPreferencesData,
  })

  const locationCountByDate = useMemo(() => {
    const map = new Map<string, number>()
    locationTags.forEach((tag) => {
      if (!tag.date) return
      map.set(tag.date, (map.get(tag.date) ?? 0) + 1)
    })
    return map
  }, [locationTags])

  useEffect(() => {
    if (normalizedTabParam && DATA_TABS.some((tab) => tab.id === normalizedTabParam)) {
      setActiveTab(normalizedTabParam as DataTabId)
    }
  }, [normalizedTabParam])

  useEffect(() => {
    if (!visibleTabs.find((tab) => tab.id === activeTab)) {
      setActiveTab(visibleTabs[0]?.id ?? "overview")
    }
  }, [activeTab, visibleTabs])

  const activeLabel = useMemo(
    () => visibleTabs.find((tab) => tab.id === activeTab)?.label ?? "Overview",
    [activeTab, visibleTabs]
  )

  const moodCategoryMap = useMemo(() => {
    const map = new Map<string, "happy" | "neutral" | "bad">()
    moods.forEach((mood) => map.set(mood.id, mood.category))
    return map
  }, [moods])

  const vacationDatesFromEvents = useMemo(() => {
    const dates = new Set<string>()
    entries.forEach((entry) => {
      if (!entry.events || entry.events.length === 0) return
      if (entry.events.some((event) => event.id === "vacation" || event.id === "vacation_day")) {
        dates.add(entry.date)
      }
    })
    return dates
  }, [entries])

  const vacationDates = useMemo(() => {
    const dates = new Set<string>()
    vacationDatesFromEvents.forEach((date) => dates.add(date))
    return dates
  }, [vacationDatesFromEvents])

  const fallbackFitnessSessions = useMemo(
    () => buildFallbackFitnessSessions(workoutEntries),
    [workoutEntries]
  )

  const analyticsSessions = useMemo(
    () => (fitnessSessions.length > 0 ? fitnessSessions : fallbackFitnessSessions),
    [fallbackFitnessSessions, fitnessSessions]
  )

  const gymSourceSessions = useMemo(
    () => analyticsSessions.filter((session) => !!session.gymId),
    [analyticsSessions]
  )

  const gymCounts = useMemo(() => {
    if (gymSourceSessions.length === 0) return []
    const gymMap = new Map<string, (typeof gyms)[number]>()
    gyms.forEach((gym) => gymMap.set(gym.id, gym))
    const counts = new Map<string, number>()
    gymSourceSessions.forEach((session) => {
      if (!session.gymId) return
      counts.set(session.gymId, (counts.get(session.gymId) ?? 0) + 1)
    })
    return Array.from(counts.entries())
      .map(([gymId, count]) => ({
        gymId,
        label: gymMap.get(gymId)?.name ?? "Unknown gym",
        visits: count,
      }))
      .sort((a, b) => b.visits - a.visits)
  }, [gymSourceSessions, gyms])

  const gymLabelMap = useMemo(() => {
    const map = new Map<string, string>()
    gyms.forEach((gym) => map.set(gym.id, gym.name))
    return map
  }, [gyms])

  const buildGymShare = useCallback((dates: string[]) => {
    if (dates.length === 0 || gymSourceSessions.length === 0) return []
    const dateSet = new Set(dates)
    const counts = new Map<string, number>()
    gymSourceSessions.forEach((session) => {
      if (!session.gymId || !dateSet.has(session.logDate)) return
      counts.set(session.gymId, (counts.get(session.gymId) ?? 0) + 1)
    })
    return Array.from(counts.entries())
      .map(([gymId, count]) => ({
        gymId,
        label: gymLabelMap.get(gymId) ?? "Unknown gym",
        visits: count,
      }))
      .sort((a, b) => b.visits - a.visits)
  }, [gymLabelMap, gymSourceSessions])

  const getWeekKey = useCallback((dateString: string) => {
    const date = dateStringToDate(dateString)
    const day = date.getDay()
    const diff = (day + 6) % 7
    date.setDate(date.getDate() - diff)
    return formatDateForDB(date)
  }, [])

  const getMonthKey = useCallback((dateString: string) => {
    const date = dateStringToDate(dateString)
    date.setDate(1)
    return formatDateForDB(date)
  }, [])

  const entryHasData = useCallback((entry: (typeof entries)[number]) => {
    return (
      entry.morning_weight_lbs !== null ||
      (calorieTrackingEnabled && entry.protein_grams !== null) ||
      (calorieTrackingEnabled && entry.calories_in !== null) ||
      (calorieTrackingEnabled && entry.calories_out !== null) ||
      entry.sleep_duration_minutes !== null ||
      (appetiteTrackingEnabled && entry.appetite_level !== null) ||
      (socialMediaTrackingEnabled && entry.social_media_usage !== null) ||
      (entry.supplements ? Object.keys(entry.supplements as object).length > 0 : false) ||
      (entry.mood_tags?.length ?? 0) > 0 ||
      (entry.events?.length ?? 0) > 0 ||
      (entry.thoughts?.length ?? 0) > 0
    )
  }, [appetiteTrackingEnabled, calorieTrackingEnabled, socialMediaTrackingEnabled])

  const getSleepHours = useCallback((entry: (typeof entries)[number]) => {
    if (typeof entry.oura_sleep_minutes === "number") {
      return entry.oura_sleep_minutes / 60
    }
    if (typeof entry.sleep_duration_minutes === "number") {
      return entry.sleep_duration_minutes / 60
    }
    return null
  }, [])

  const addRollingAverage = useCallback(<T extends Record<string, unknown>>(
    series: T[],
    key: keyof T,
    windowSize: number,
    outKey: string
  ) => {
    return series.map((point, index) => {
      const start = Math.max(0, index - windowSize + 1)
      const slice = series.slice(start, index + 1)
      const values = slice.map((item) => item[key])
      const numericValues = values.filter((value) => typeof value === "number") as number[]
      const average =
        numericValues.length > 0
          ? numericValues.reduce((sum, value) => sum + value, 0) / numericValues.length
          : null
      return { ...point, [outKey]: average }
    })
  }, [])

  const buildTrendLine = useCallback((points: Array<{ x: number; y: number }>) => {
    if (points.length < 2) return []
    const sums = points.reduce(
      (acc, point) => {
        acc.sumX += point.x
        acc.sumY += point.y
        acc.sumXY += point.x * point.y
        acc.sumXX += point.x * point.x
        acc.minX = Math.min(acc.minX, point.x)
        acc.maxX = Math.max(acc.maxX, point.x)
        return acc
      },
      {
        sumX: 0,
        sumY: 0,
        sumXY: 0,
        sumXX: 0,
        minX: points[0].x,
        maxX: points[0].x,
      }
    )
    const n = points.length
    const denominator = n * sums.sumXX - sums.sumX * sums.sumX
    if (denominator === 0) return []
    const slope = (n * sums.sumXY - sums.sumX * sums.sumY) / denominator
    const intercept = (sums.sumY - slope * sums.sumX) / n
    return [
      { x: sums.minX, y: slope * sums.minX + intercept },
      { x: sums.maxX, y: slope * sums.maxX + intercept },
    ]
  }, [])

  const normalizeSupplements = useCallback(
    (supplements: (typeof entries)[number]["supplements"]) =>
      normalizeSupplementLogs(supplements, supplementDefinitions),
    [supplementDefinitions]
  )

  const getMoodScore = useCallback((entry: (typeof entries)[number] | null) => {
    if (!entry) return null
    const composite = computeMoodComposite({
      mindToneScore: entry.mind_tone_score ?? null,
      mindDescriptors: entry.mind_descriptors ?? null,
      primaryMoodTag: entry.primary_mood_tag ?? null,
      moodIntensity: entry.mood_intensity ?? null,
      moodTags: entry.mood_tags ?? null,
      thoughtPriorities: entry.thought_priorities ?? null,
      energyRating: entry.energy_rating ?? null,
      stressRating: entry.stress_rating ?? null,
      focusRating: entry.focus_rating ?? null,
      productivityRating: entry.productivity_rating ?? null,
      resolveMoodCategory: (tagId) => moodCategoryMap.get(tagId),
    })
    return composite.score
  }, [moodCategoryMap])

  const buildAdaptiveDates = useCallback((dataDates: string[]) => {
    const end = new Date()
    const baseStart = new Date()
    baseStart.setDate(end.getDate() - (rangeDays - 1))
    const maxStart = new Date()
    maxStart.setDate(end.getDate() - (ADAPTIVE_MAX_DAYS - 1))

    if (dataDates.length === 0) {
      return []
    }

    const baseStartKey = formatDateForDB(baseStart)
    const baseWindowDataDates = dataDates.filter((date) => date >= baseStartKey)

    let startDateKey = baseStartKey
    if (baseWindowDataDates.length < MIN_DATA_POINTS) {
      if (dataDates.length >= MIN_DATA_POINTS) {
        startDateKey = dataDates[dataDates.length - MIN_DATA_POINTS]
      } else {
        startDateKey = dataDates[0]
      }
    }

    const maxStartKey = formatDateForDB(maxStart)
    if (startDateKey < maxStartKey) {
      startDateKey = maxStartKey
    }

    const firstDataKey = dataDates[0]
    if (startDateKey < firstDataKey) {
      startDateKey = firstDataKey
    }

    const days: string[] = []
    const cursor = dateStringToDate(startDateKey)
    while (cursor <= end) {
      days.push(formatDateForDB(cursor))
      cursor.setDate(cursor.getDate() + 1)
    }

    return days
  }, [rangeDays])

  const buildSeries = useCallback((metricHasData: (entry: (typeof entries)[number]) => boolean) => {
    const entriesByDate = new Map(entries.map((entry) => [entry.date, entry]))
    const dataDates = entries
      .filter((entry) => metricHasData(entry))
      .map((entry) => entry.date)
      .sort()

    const days = buildAdaptiveDates(dataDates)

    return days.map((date) => {
      const entry = entriesByDate.get(date)
      const moodScore = getMoodScore(entry ?? null)

      return {
        date,
        weight: entry?.morning_weight_lbs ?? null,
        protein: entry?.protein_grams ?? null,
        caloriesIn: entry?.calories_in ?? null,
        caloriesOut: entry?.calories_out ?? null,
        sleepHours: entry ? getSleepHours(entry) : null,
        ouraSleepScore: entry?.oura_sleep_score ?? null,
        ouraReadiness: entry?.oura_readiness ?? null,
        ouraActivityScore: entry?.oura_activity_score ?? null,
        ouraSteps: entry?.oura_steps ?? null,
        ouraSleepMinutes: entry?.oura_sleep_minutes ?? null,
        ouraSleepStartAt: entry?.oura_sleep_start_at ?? null,
        ouraSleepEndAt: entry?.oura_sleep_end_at ?? null,
        socialMedia: entry?.social_media_usage ?? null,
        moodScore,
      }
    })
  }, [buildAdaptiveDates, entries, getMoodScore, getSleepHours])

  const baseSeries = useMemo(
    () => buildSeries((entry) => entryHasData(entry)),
    [buildSeries, entryHasData]
  )

  const weightSeries = useMemo(
    () => buildSeries((entry) => entry.morning_weight_lbs !== null),
    [buildSeries]
  )

  const calorieSeries = useMemo(
    () => buildSeries((entry) => entry.calories_in !== null || entry.calories_out !== null),
    [buildSeries]
  )

  const socialSeries = useMemo(
    () => buildSeries((entry) => entry.social_media_usage !== null),
    [buildSeries]
  )

  const proteinSeries = useMemo(
    () => buildSeries((entry) => entry.protein_grams !== null),
    [buildSeries]
  )

  const sleepSeries = useMemo(
    () => buildSeries((entry) => getSleepHours(entry) !== null),
    [buildSeries, getSleepHours]
  )

  const moodSeries = useMemo(
    () => buildSeries((entry) => getMoodScore(entry) !== null),
    [buildSeries, getMoodScore]
  )

  const moodCompositeBreakdown = useMemo(
    () =>
      buildMoodCompositeBreakdown(
        entries,
        moodSeries.map((point) => point.date),
        (tagId) => moodCategoryMap.get(tagId)
      ),
    [entries, moodCategoryMap, moodSeries]
  )

  const vacationSeries = useMemo(() => {
    const dataDates = Array.from(vacationDates).sort()
    if (dataDates.length === 0) return []
    const days = buildAdaptiveDates(dataDates)
    return days.map((date) => ({
      date,
      vacation: vacationDates.has(date) ? 1 : 0,
    }))
  }, [buildAdaptiveDates, vacationDates])

  const weightSeriesWithAvg = useMemo(
    () => addRollingAverage(weightSeries, "weight", 7, "weightAvg7"),
    [addRollingAverage, weightSeries]
  )

  const sleepSeriesWithAvg = useMemo(
    () => addRollingAverage(sleepSeries, "sleepHours", 7, "sleepAvg7"),
    [addRollingAverage, sleepSeries]
  )

  const ouraSleepScoreSeries = useMemo(
    () => buildSeries((entry) => entry.oura_sleep_score !== null),
    [buildSeries]
  )

  const ouraSleepScoreSeriesWithAvg = useMemo(
    () => addRollingAverage(ouraSleepScoreSeries, "ouraSleepScore", 7, "sleepScoreAvg7"),
    [addRollingAverage, ouraSleepScoreSeries]
  )

  const ouraActivitySeries = useMemo(
    () => buildSeries((entry) => entry.oura_activity_score !== null),
    [buildSeries]
  )

  const ouraActivitySeriesWithAvg = useMemo(
    () => addRollingAverage(ouraActivitySeries, "ouraActivityScore", 7, "activityAvg7"),
    [addRollingAverage, ouraActivitySeries]
  )

  const sleepWindowRawSeries = useMemo(() => {
    return entries
      .map((entry) => {
        const startMinutes = getTimeMinutes(entry.oura_sleep_start_at)
        const endMinutes = getTimeMinutes(entry.oura_sleep_end_at)
        if (!isNumber(startMinutes) || !isNumber(endMinutes)) return null
        const normalizedStart = normalizeSleepMinutes(startMinutes)
        let normalizedEnd = normalizeSleepMinutes(endMinutes)
        if (normalizedEnd <= normalizedStart) {
          normalizedEnd += MINUTES_PER_DAY
        }
        const startCompare =
          startMinutes < PREFERRED_SLEEP_END_MIN ? startMinutes + MINUTES_PER_DAY : startMinutes
        const outsideWindow =
          startCompare > PREFERRED_SLEEP_START_MIN || endMinutes > PREFERRED_SLEEP_END_MIN
        return {
          date: entry.date,
          startNormalized: normalizedStart,
          endNormalized: normalizedEnd,
          duration: normalizedEnd - normalizedStart,
          outsideWindow,
          startLabel: formatClockTime(startMinutes),
          endLabel: formatClockTime(endMinutes),
        }
      })
      .filter((point): point is NonNullable<typeof point> => Boolean(point))
      .sort((a, b) => (a.date < b.date ? -1 : 1))
  }, [entries])

  const sleepTimelineDomain = useMemo(() => {
    if (sleepWindowRawSeries.length === 0) return SLEEP_TIMELINE_DOMAIN
    const startValues = sleepWindowRawSeries.map((entry) => entry.startNormalized).sort((a, b) => a - b)
    const endValues = sleepWindowRawSeries.map((entry) => entry.endNormalized).sort((a, b) => a - b)
    const minValue = startValues[0]
    const maxValue = endValues[endValues.length - 1]
    const trimmedStart = quantile(startValues, 0.1) ?? minValue
    const trimmedEnd = quantile(endValues, 0.9) ?? maxValue
    const padding = 60
    let min = Math.floor((trimmedStart - padding) / 60) * 60
    let max = Math.ceil((trimmedEnd + padding) / 60) * 60
    min = Math.min(min, SLEEP_TIMELINE_DOMAIN[0])
    max = Math.max(max, SLEEP_TIMELINE_DOMAIN[1])
    min = Math.min(min, PREFERRED_SLEEP_START_MIN - padding)
    max = Math.max(max, PREFERRED_SLEEP_END_MIN + MINUTES_PER_DAY + padding)
    if (max - min < 6 * 60) {
      max = min + 6 * 60
    }
    return [min, max] as [number, number]
  }, [sleepWindowRawSeries])

  const sleepTimelineOrigin = sleepTimelineDomain[0]
  const sleepTimelineSpan = sleepTimelineDomain[1] - sleepTimelineDomain[0]

  const sleepTimelineTicks = useMemo(() => {
    const [min, max] = sleepTimelineDomain
    const ticks: number[] = []
    const step = 120
    for (let tick = min; tick <= max; tick += step) {
      ticks.push(tick)
    }
    return ticks
  }, [sleepTimelineDomain])

  const sleepTimelineTicksRelative = useMemo(
    () => sleepTimelineTicks.map((tick) => tick - sleepTimelineOrigin),
    [sleepTimelineOrigin, sleepTimelineTicks]
  )

  const sleepWindowSeries = useMemo(() => {
    return sleepWindowRawSeries.map((entry) => ({
      ...entry,
      offset: Math.max(0, entry.startNormalized - sleepTimelineOrigin),
    }))
  }, [sleepTimelineOrigin, sleepWindowRawSeries])

  const sleepDurationBoxPlot = useMemo(() => {
    const buckets = Array.from({ length: 7 }, () => [] as number[])
    entries.forEach((entry) => {
      const sleepHours = getSleepHours(entry)
      if (!isNumber(sleepHours)) return
      const dayIndex = (dateStringToDate(entry.date).getDay() + 6) % 7
      buckets[dayIndex].push(sleepHours)
    })

    return buckets
      .map((values, index) => {
        if (values.length === 0) return null
        const sorted = [...values].sort((a, b) => a - b)
        const min = sorted[0]
        const max = sorted[sorted.length - 1]
        const q1Value = quantile(sorted, 0.25)
        const medianValue = quantile(sorted, 0.5)
        const q3Value = quantile(sorted, 0.75)
        if (!isNumber(q1Value) || !isNumber(medianValue) || !isNumber(q3Value)) return null
        const iqr = q3Value - q1Value
        const lowerFence = q1Value - 1.5 * iqr
        const upperFence = q3Value + 1.5 * iqr
        return {
          day: WEEKDAY_LABELS[index],
          dayIndex: index,
          min,
          max,
          q1: q1Value,
          median: medianValue,
          q3: q3Value,
          value: medianValue,
          outliers: values.filter((value) => value < lowerFence || value > upperFence),
          count: values.length,
        }
      })
      .filter((point): point is NonNullable<typeof point> => Boolean(point))
  }, [entries, getSleepHours])

  const sleepDurationOutliers = useMemo(() => {
    return sleepDurationBoxPlot.flatMap((entry) =>
      entry.outliers.map((value) => ({
        day: entry.day,
        dayIndex: entry.dayIndex,
        value,
      }))
    )
  }, [sleepDurationBoxPlot])

  const sleepConsistencySeries = useMemo(() => {
    const weekMap = new Map<string, { starts: number[]; ends: number[] }>()
    entries.forEach((entry) => {
      const startMinutes = getTimeMinutes(entry.oura_sleep_start_at)
      const endMinutes = getTimeMinutes(entry.oura_sleep_end_at)
      if (!isNumber(startMinutes) || !isNumber(endMinutes)) return
      const normalizedStart = normalizeSleepMinutes(startMinutes)
      let normalizedEnd = normalizeSleepMinutes(endMinutes)
      if (normalizedEnd <= normalizedStart) {
        normalizedEnd += MINUTES_PER_DAY
      }
      const weekKey = getWeekKey(entry.date)
      const bucket = weekMap.get(weekKey) ?? { starts: [], ends: [] }
      bucket.starts.push(normalizedStart)
      bucket.ends.push(normalizedEnd)
      weekMap.set(weekKey, bucket)
    })

    const stdDev = (values: number[]) => {
      if (values.length < 2) return null
      const mean = values.reduce((sum, value) => sum + value, 0) / values.length
      const variance =
        values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length
      return Math.sqrt(variance)
    }

    return Array.from(weekMap.entries())
      .map(([week, bucket]) => {
        const startStd = stdDev(bucket.starts)
        const endStd = stdDev(bucket.ends)
        const combined =
          typeof startStd === "number" && typeof endStd === "number"
            ? (startStd + endStd) / 2
            : startStd ?? endStd ?? null
        return {
          week,
          consistencyHours: typeof combined === "number" ? combined / 60 : null,
          bedtimeStdHours: typeof startStd === "number" ? startStd / 60 : null,
          wakeStdHours: typeof endStd === "number" ? endStd / 60 : null,
        }
      })
      .sort((a, b) => (a.week < b.week ? -1 : 1))
  }, [entries, getWeekKey])

  const sleepScoreBedtimeModel = useMemo(
    () =>
      buildSleepScoreBedtimeModel({
        entries,
        getTimeMinutes,
        normalizeSleepMinutes,
        preferredSleepStartMin: PREFERRED_SLEEP_START_MIN,
        preferredSleepEndMin: PREFERRED_SLEEP_END_MIN,
        minutesPerDay: MINUTES_PER_DAY,
        chartColors: {
          positive: CHART_COLORS.positive,
          neutral: CHART_COLORS.neutral,
          negative: CHART_COLORS.negative,
        },
        formatClockTime,
        quantile,
      }),
    [entries]
  )
  const sleepScoreBedtimeSeries = sleepScoreBedtimeModel.series
  const sleepScoreBedtimeStats = sleepScoreBedtimeModel.stats

  const activityVsSleepScore = useMemo(() => {
    return entries
      .map((entry) => ({
        activity: entry.oura_activity_score ?? null,
        sleepScore: entry.oura_sleep_score ?? null,
      }))
      .filter((point): point is { activity: number; sleepScore: number } =>
        isNumber(point.activity) && isNumber(point.sleepScore)
      )
  }, [entries])

  const stepsWeeklySeries = useMemo(() => {
    const buckets = new Map<string, { week: string; total: number } & Record<WeekdayKey, number>>()
    entries.forEach((entry) => {
      if (!isNumber(entry.oura_steps)) return
      const weekKey = getWeekKey(entry.date)
      const dayIndex = (dateStringToDate(entry.date).getDay() + 6) % 7
      const dayKey = WEEKDAY_KEYS[dayIndex]
      const bucket =
        buckets.get(weekKey) ?? {
          week: weekKey,
          total: 0,
          mon: 0,
          tue: 0,
          wed: 0,
          thu: 0,
          fri: 0,
          sat: 0,
          sun: 0,
        }
      bucket[dayKey] = (bucket[dayKey] ?? 0) + entry.oura_steps
      bucket.total = (bucket.total ?? 0) + entry.oura_steps
      buckets.set(weekKey, bucket)
    })
    return Array.from(buckets.values())
      .map((bucket) => ({ ...bucket, week: bucket.week }))
      .sort((a, b) => (a.week < b.week ? -1 : 1))
  }, [entries, getWeekKey])
  const weeklyStepsYAxisMax = useMemo(() => {
    const observedMax = stepsWeeklySeries.reduce((max, row) => Math.max(max, row.total ?? 0), 0)
    const padded = Math.ceil(Math.max(observedMax, WEEKLY_STEPS_GUIDANCE.max) / 5000) * 5000
    return Math.max(5000, padded)
  }, [stepsWeeklySeries])

  const sleepMoodSeries = useMemo(
    () =>
      baseSeries.map((point) => ({
        date: point.date,
        sleepHours:
          typeof point.ouraSleepMinutes === "number"
            ? point.ouraSleepMinutes / 60
            : point.sleepHours,
        moodScore: point.moodScore,
      })),
    [baseSeries]
  )

  const proteinSeriesWithAvg = useMemo(
    () => addRollingAverage(proteinSeries, "protein", 7, "proteinAvg7"),
    [addRollingAverage, proteinSeries]
  )

  const calorieDeltaSeries = useMemo(
    () =>
      calorieSeries.map((point) => ({
        date: point.date,
        delta:
          typeof point.caloriesIn === "number" && typeof point.caloriesOut === "number"
            ? point.caloriesIn - point.caloriesOut
            : null,
      })),
    [calorieSeries]
  )

  const calorieDeltaSplitSeries = useMemo(
    () =>
      calorieDeltaSeries.map((point) => ({
        ...point,
        deltaPositive: typeof point.delta === "number" && point.delta > 0 ? point.delta : null,
        deltaNegative: typeof point.delta === "number" && point.delta < 0 ? point.delta : null,
      })),
    [calorieDeltaSeries]
  )

  const completionSeries = useMemo(() => {
    const dataDates = entries.filter((entry) => entryHasData(entry)).map((entry) => entry.date).sort()
    const days = buildAdaptiveDates(dataDates)
    const entriesByDate = new Map(entries.map((entry) => [entry.date, entry]))
    return days.map((date) => {
      const entry = entriesByDate.get(date) ?? null
      const logged = entry ? entryHasData(entry) : false
      const isVacation = vacationDates.has(date)
      const completion = logged
        ? calculateCompletion(
            {
              id: "",
              user_id: "",
              date: entry?.date ?? date,
              morning_weight_lbs: entry?.morning_weight_lbs ?? null,
              oura_readiness: null,
              oura_sleep_score: null,
              oura_sleep_minutes: null,
              oura_activity_score: null,
              oura_steps: null,
              oura_sleep_start_at: null,
              oura_sleep_end_at: null,
              oura_updated_at: null,
              protein_grams: entry?.protein_grams ?? null,
              calories_in: entry?.calories_in ?? null,
              calories_out: entry?.calories_out ?? null,
              appetite_level: entry?.appetite_level ?? null,
              social_media_usage: entry?.social_media_usage ?? null,
              energy_rating: entry?.energy_rating ?? null,
              stress_rating: entry?.stress_rating ?? null,
              focus_rating: entry?.focus_rating ?? null,
              productivity_rating: entry?.productivity_rating ?? null,
              sleep_duration_minutes: entry?.sleep_duration_minutes ?? null,
              sleep_duration_source: null,
              oura_nap_minutes: entry?.oura_nap_minutes ?? null,
              sleep_total_minutes: entry?.sleep_total_minutes ?? null,
              supplements: entry?.supplements ?? null,
              primary_mood_tag: entry?.primary_mood_tag ?? null,
              mood_modifiers: entry?.mood_modifiers ?? null,
              mood_intensity: entry?.mood_intensity ?? null,
              mood_tags: entry?.mood_tags ?? null,
              symptoms: entry?.symptoms ?? null,
              events: entry?.events ?? null,
              thoughts: entry?.thoughts ?? null,
              thought_priorities: entry?.thought_priorities ?? null,
              created_at: "",
              updated_at: "",
            },
            {
              locationCount: locationCountByDate.get(entry?.date ?? date) ?? 0,
            }
          ).percentage
        : null
      return { date, completion, hasEntry: logged, isVacation }
    })
  }, [buildAdaptiveDates, entries, entryHasData, vacationDates])

  const heatmapWeeks = useMemo(() => {
    const weekMap = new Map<
      string,
      {
        week: string
        days: Array<{ date: string; completion: number | null; hasEntry: boolean; isVacation: boolean } | null>
      }
    >()
    completionSeries.forEach((point) => {
      const weekKey = getWeekKey(point.date)
      if (!weekMap.has(weekKey)) {
        weekMap.set(weekKey, { week: weekKey, days: Array(7).fill(null) })
      }
      const week = weekMap.get(weekKey)
      if (!week) return
      const dayIndex = (dateStringToDate(point.date).getDay() + 6) % 7
      week.days[dayIndex] = {
        date: point.date,
        completion: point.completion,
        hasEntry: point.hasEntry,
        isVacation: point.isVacation,
      }
    })
    return Array.from(weekMap.values()).sort((a, b) => (a.week < b.week ? -1 : 1))
  }, [completionSeries, getWeekKey])

  const consistencyStats = useMemo(() => {
    const loggedEntries = completionSeries.filter((point) => point.hasEntry)
    const countedEntries = loggedEntries.filter(
      (point) => !point.isVacation || (point.completion ?? 0) >= 70
    )
    const loggedDays = loggedEntries.length
    const avgCompletion = countedEntries.length
      ? Math.round(
          countedEntries.reduce((sum, point) => sum + (point.completion ?? 0), 0) / countedEntries.length
        )
      : null
    const lastLoggedDate = loggedDays ? loggedEntries[loggedEntries.length - 1].date : null
    const streakSeries = completionSeries.filter((point) => point.date < todayKey)
    let currentStreak = 0
    for (let i = streakSeries.length - 1; i >= 0; i -= 1) {
      if (!streakSeries[i].hasEntry) break
      currentStreak += 1
    }
    let longestStreak = 0
    let streak = 0
    streakSeries.forEach((point) => {
      if (point.hasEntry) {
        streak += 1
        longestStreak = Math.max(longestStreak, streak)
      } else {
        streak = 0
      }
    })
    const buckets = { high: 0, mid: 0, low: 0, veryLow: 0 }
    countedEntries.forEach((point) => {
      const completion = point.completion ?? 0
      if (completion >= 80) buckets.high += 1
      else if (completion >= 60) buckets.mid += 1
      else if (completion >= 30) buckets.low += 1
      else buckets.veryLow += 1
    })
    return { loggedDays, avgCompletion, lastLoggedDate, currentStreak, longestStreak, buckets }
  }, [completionSeries, todayKey])

  const weightChangeByWeek = useMemo(() => {
    const rows = new Map<string, { first?: number; last?: number }>()
    weightSeries.forEach((point) => {
      if (typeof point.weight !== "number") return
      const key = getWeekKey(point.date)
      const existing = rows.get(key) ?? {}
      if (existing.first === undefined) {
        existing.first = point.weight
      }
      existing.last = point.weight
      rows.set(key, existing)
    })
    return Array.from(rows.entries())
      .map(([week, { first, last }]) => ({
        period: week,
        change: typeof first === "number" && typeof last === "number" ? last - first : null,
      }))
      .filter((row) => row.change !== null)
  }, [getWeekKey, weightSeries])

  const weightChangeByMonth = useMemo(() => {
    const rows = new Map<string, { first?: number; last?: number }>()
    weightSeries.forEach((point) => {
      if (typeof point.weight !== "number") return
      const key = getMonthKey(point.date)
      const existing = rows.get(key) ?? {}
      if (existing.first === undefined) {
        existing.first = point.weight
      }
      existing.last = point.weight
      rows.set(key, existing)
    })
    return Array.from(rows.entries())
      .map(([month, { first, last }]) => ({
        period: month,
        change: typeof first === "number" && typeof last === "number" ? last - first : null,
      }))
      .filter((row) => row.change !== null)
  }, [getMonthKey, weightSeries])

  const isSessionExerciseLogged = useCallback((exercise: FitnessSessionAnalyticsRow["exercises"][number]) => {
    if (exercise.confirmedAt) return true
    const payload = asRecord(exercise.payload)
    if (!payload) return false
    if (payload.checked === true) return true
    if (isNumber(payload.loadLbs)) return true
    if (isNumber(payload.reps)) return true
    if (isNumber(payload.durationMinutes)) return true
    if (isNumber(payload.distanceMiles)) return true
    const dumbbell = asRecord(payload.dumbbellLbs)
    if (dumbbell && Object.keys(dumbbell).length > 0) return true
    const plates = asRecord(payload.plates)
    if (plates && Object.keys(plates).length > 0) return true
    return false
  }, [])

  const trainingSessions = useMemo(
    () =>
      analyticsSessions.filter((session) => {
        if (session.sessionType !== "training") return false
        return session.exercises.some((exercise) => isSessionExerciseLogged(exercise))
      }),
    [analyticsSessions, isSessionExerciseLogged]
  )

  const trainingSeries = useMemo(() => {
    if (trainingSessions.length === 0) return []
    const dataDates = Array.from(new Set(trainingSessions.map((session) => session.logDate))).sort()
    const days = buildAdaptiveDates(dataDates)
    const daily = new Map<
      string,
      { liftDays: number; liftsLogged: number; liftsTotal: number }
    >()

    trainingSessions.forEach((session) => {
      const exercises = Array.isArray(session.exercises) ? session.exercises : []
      const logged = exercises.filter((exercise) => isSessionExerciseLogged(exercise)).length
      const total = exercises.length
      const existing = daily.get(session.logDate) ?? { liftDays: 0, liftsLogged: 0, liftsTotal: 0 }
      daily.set(session.logDate, {
        liftDays: existing.liftDays + 1,
        liftsLogged: existing.liftsLogged + logged,
        liftsTotal: existing.liftsTotal + total,
      })
    })

    return days.map((date) => {
      const row = daily.get(date) ?? { liftDays: 0, liftsLogged: 0, liftsTotal: 0 }
      const completion = row.liftsTotal > 0 ? Math.round((row.liftsLogged / row.liftsTotal) * 100) : null
      return {
        date,
        liftDays: row.liftDays,
        liftsLogged: row.liftsLogged,
        liftsTotal: row.liftsTotal,
        completion,
      }
    })
  }, [buildAdaptiveDates, isSessionExerciseLogged, trainingSessions])

  const buildWeekSequence = useCallback((startKey: string, endKey: string) => {
    const start = dateStringToDate(startKey)
    const end = dateStringToDate(endKey)
    const weeks: string[] = []
    const cursor = new Date(start)
    while (cursor <= end) {
      weeks.push(formatDateForDB(cursor))
      cursor.setDate(cursor.getDate() + 7)
    }
    return weeks
  }, [])

  const trainingHeatmapWeeks = useMemo(() => {
    const weekMap = new Map<
      string,
      {
        week: string
        days: Array<{ date: string; completion: number | null; hasEntry: boolean; isVacation: boolean } | null>
      }
    >()
    trainingSeries.forEach((point) => {
      const weekKey = getWeekKey(point.date)
      if (!weekMap.has(weekKey)) {
        weekMap.set(weekKey, { week: weekKey, days: Array(7).fill(null) })
      }
      const week = weekMap.get(weekKey)
      if (!week) return
      const dayIndex = (dateStringToDate(point.date).getDay() + 6) % 7
      week.days[dayIndex] = {
        date: point.date,
        completion: point.completion,
        hasEntry: point.liftDays > 0,
        isVacation: false,
      }
    })
    return Array.from(weekMap.values()).sort((a, b) => (a.week < b.week ? -1 : 1))
  }, [getWeekKey, trainingSeries])

  const trainingConsistencyStats = useMemo(() => {
    const loggedEntries = trainingSeries.filter((point) => point.liftDays > 0)
    const loggedDays = loggedEntries.length
    const avgCompletion = loggedDays
      ? Math.round(
          loggedEntries.reduce((sum, point) => sum + (point.completion ?? 0), 0) / loggedDays
        )
      : null
    const lastLoggedDate = loggedDays ? loggedEntries[loggedEntries.length - 1].date : null
    const streakSeries = trainingSeries.filter((point) => point.date < todayKey)
    let currentStreak = 0
    for (let i = streakSeries.length - 1; i >= 0; i -= 1) {
      if (streakSeries[i].liftDays === 0) break
      currentStreak += 1
    }
    let longestStreak = 0
    let streak = 0
    streakSeries.forEach((point) => {
      if (point.liftDays > 0) {
        streak += 1
        longestStreak = Math.max(longestStreak, streak)
      } else {
        streak = 0
      }
    })
    const buckets = { high: 0, mid: 0, low: 0, veryLow: 0 }
    loggedEntries.forEach((point) => {
      const completion = point.completion ?? 0
      if (completion >= 80) buckets.high += 1
      else if (completion >= 60) buckets.mid += 1
      else if (completion >= 30) buckets.low += 1
      else buckets.veryLow += 1
    })
    return { loggedDays, avgCompletion, lastLoggedDate, currentStreak, longestStreak, buckets }
  }, [todayKey, trainingSeries])

  const weeklyLiftCounts = useMemo(() => {
    const liftDates = new Set(
      trainingSessions
        .filter((session) => session.logDate < todayKey)
        .map((session) => session.logDate)
    )
    if (liftDates.size === 0) return []
    const weekCounts = new Map<string, number>()
    liftDates.forEach((date) => {
      const key = getWeekKey(date)
      weekCounts.set(key, (weekCounts.get(key) ?? 0) + 1)
    })
    const sortedWeeks = Array.from(weekCounts.keys()).sort()
    const startWeek = sortedWeeks[0]
    const endWeek = sortedWeeks[sortedWeeks.length - 1]
    const sequence = buildWeekSequence(startWeek, endWeek)
    return sequence.map((week) => ({
      week,
      liftDays: weekCounts.get(week) ?? 0,
    }))
  }, [buildWeekSequence, getWeekKey, todayKey, trainingSessions])

  const weeklyLiftTarget = 4

  const liftWeekStreak = useMemo(() => {
    if (weeklyLiftCounts.length === 0) return { current: 0, longest: 0 }
    const currentWeekKey = getWeekKey(todayKey)
    const eligible = weeklyLiftCounts.filter((row) => row.week < currentWeekKey)
    let current = 0
    for (let i = eligible.length - 1; i >= 0; i -= 1) {
      if (eligible[i].liftDays >= weeklyLiftTarget) {
        current += 1
      } else {
        break
      }
    }
    let longest = 0
    let streak = 0
    eligible.forEach((row) => {
      if (row.liftDays >= weeklyLiftTarget) {
        streak += 1
        longest = Math.max(longest, streak)
      } else {
        streak = 0
      }
    })
    return { current, longest }
  }, [getWeekKey, todayKey, weeklyLiftCounts])

  const computeLiftLoadFromPayload = useCallback((payload: Record<string, unknown> | null): number | null => {
    if (!payload) return null
    if (isNumber(payload.loadLbs)) return payload.loadLbs
    const platePayload = asRecord(payload.plates)
    if (platePayload) {
      const plateEntries = Object.entries(platePayload as Record<string, number>)
      const total = plateEntries.reduce((sum, [weight, count]) => {
        const numericWeight = Number(weight)
        const numericCount = Number(count)
        if (!Number.isFinite(numericWeight) || !Number.isFinite(numericCount)) return sum
        return sum + numericWeight * numericCount
      }, 0)
      return DEFAULT_BAR_WEIGHT + total * 2
    }
    const dumbbellPayload = asRecord(payload.dumbbellLbs)
    if (dumbbellPayload) {
      const left = Number(dumbbellPayload.left ?? 0)
      const right = Number(dumbbellPayload.right ?? 0)
      const total = left + right
      if (total > 0) return total
      const single = left || right
      return single ? single * 2 : null
    }
    return null
  }, [])

  const primaryLiftSeriesConfig = useMemo(() => {
    if (trainingSessions.length === 0) return []
    const counts = new Map<string, { count: number; label: string }>()
    trainingSessions.forEach((session) => {
      session.exercises.forEach((exercise) => {
        const load = computeLiftLoadFromPayload(exercise.payload)
        if (!isNumber(load)) return
        const payload = asRecord(exercise.payload)
        const fallbackLabel = formatProgramDayLabel(exercise.exerciseKey)
        const displayName =
          payload && typeof payload.name === "string" && payload.name.trim().length > 0
            ? payload.name
            : fallbackLabel
        const current = counts.get(exercise.exerciseKey) ?? { count: 0, label: displayName }
        current.count += 1
        current.label = displayName
        counts.set(exercise.exerciseKey, current)
      })
    })
    return Array.from(counts.entries())
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 4)
      .map(([exerciseKey, details], index) => ({
        key: exerciseKey,
        label: details.label,
        color: GYM_SHARE_COLORS[index % GYM_SHARE_COLORS.length],
      }))
  }, [computeLiftLoadFromPayload, trainingSessions])

  const primaryLiftWeeklySeries = useMemo(() => {
    if (trainingSessions.length === 0 || primaryLiftSeriesConfig.length === 0) return []
    const keySet = new Set(primaryLiftSeriesConfig.map((item) => item.key))
    const weekMap = new Map<string, Record<string, number>>()
    trainingSessions.forEach((session) => {
      const weekKey = getWeekKey(session.logDate)
      session.exercises.forEach((exercise) => {
        if (!keySet.has(exercise.exerciseKey)) return
        const load = computeLiftLoadFromPayload(exercise.payload)
        if (!isNumber(load)) return
        const existing = weekMap.get(weekKey) ?? {}
        const current = existing[exercise.exerciseKey]
        existing[exercise.exerciseKey] = current ? Math.max(current, load) : load
        weekMap.set(weekKey, existing)
      })
    })
    const weekKeys = Array.from(weekMap.keys()).sort()
    if (weekKeys.length === 0) return []
    const sequence = buildWeekSequence(weekKeys[0], weekKeys[weekKeys.length - 1])
    return sequence.map((week) => {
      const row = weekMap.get(week) ?? {}
      const result: Record<string, string | number | null> = {
        week,
      }
      primaryLiftSeriesConfig.forEach((config) => {
        result[config.key] = row[config.key] ?? null
      })
      return result
    })
  }, [buildWeekSequence, computeLiftLoadFromPayload, getWeekKey, primaryLiftSeriesConfig, trainingSessions])

  const trainingGymSessions = useMemo(
    () =>
      analyticsSessions.filter(
        (session) => !!session.gymId && (session.sessionType === "training" || session.sessionType === "legacy_tag")
      ),
    [analyticsSessions]
  )

  const trainingGymShare = useMemo(() => {
    if (trainingGymSessions.length === 0) return []
    const counts = new Map<string, number>()
    trainingGymSessions.forEach((session) => {
      if (!session.gymId) return
      counts.set(session.gymId, (counts.get(session.gymId) ?? 0) + 1)
    })
    return Array.from(counts.entries())
      .map(([gymId, count]) => ({
        gymId,
        label: gymLabelMap.get(gymId) ?? "Unknown gym",
        visits: count,
      }))
      .sort((a, b) => b.visits - a.visits)
  }, [gymLabelMap, trainingGymSessions])

  const trainingGymShareTotal = useMemo(
    () => trainingGymShare.reduce((sum, entry) => sum + entry.visits, 0),
    [trainingGymShare]
  )

  const trainingGymByProgramDay = useMemo(() => {
    if (trainingGymSessions.length === 0) {
      return { data: [], stacks: [], legend: new Map<string, string>(), otherKey: "other" }
    }
    const counts = new Map<string, number>()
    trainingGymSessions.forEach((session) => {
      if (!session.gymId) return
      counts.set(session.gymId, (counts.get(session.gymId) ?? 0) + 1)
    })
    const topGymIds = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([gymId]) => gymId)
    const stacks = topGymIds.map((gymId, index) => ({
      key: `gym_${index}`,
      gymId,
      label: gymLabelMap.get(gymId) ?? "Unknown gym",
      color: GYM_SHARE_COLORS[index % GYM_SHARE_COLORS.length],
    }))
    const otherKey = "other"
    const rows = new Map<string, Record<string, number | string>>()
    const dayCounts = new Map<string, number>()
    trainingGymSessions.forEach((session) => {
      const dayKey = session.dayKey || session.sessionType
      dayCounts.set(dayKey, (dayCounts.get(dayKey) ?? 0) + 1)
    })
    const programDays = Array.from(dayCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([dayKey]) => dayKey)
    const otherDayKey = "__other_days__"
    programDays.forEach((day) => rows.set(day, { programDay: day }))
    trainingGymSessions.forEach((session) => {
      const normalizedDayKey = session.dayKey || session.sessionType
      const dayKey = programDays.includes(normalizedDayKey) ? normalizedDayKey : otherDayKey
      const row = rows.get(dayKey) ?? { programDay: dayKey }
      const stack = stacks.find((item) => item.gymId === session.gymId)
      const key = stack ? stack.key : otherKey
      const current = typeof row[key] === "number" ? row[key] : 0
      row[key] = current + 1
      rows.set(dayKey, row)
    })
    const legend = new Map<string, string>()
    stacks.forEach((stack) => legend.set(stack.key, stack.label))
    legend.set(otherKey, "Other")
    const data = [
      ...programDays.map((day) => rows.get(day) ?? { programDay: day }),
      ...(rows.has(otherDayKey) ? [rows.get(otherDayKey) ?? { programDay: otherDayKey }] : []),
    ]
    return { data, stacks, legend, otherKey }
  }, [gymLabelMap, trainingGymSessions])

  const eventConfigMap = useMemo(() => {
    const map = new Map<string, { category: string; visibility?: string }>()
    events.forEach((event) => {
      map.set(event.id, { category: event.category, visibility: event.visibility })
    })
    return map
  }, [events])

  const eventNameMap = useMemo(() => {
    const map = new Map<string, string>()
    events.forEach((event) => map.set(event.id, event.name))
    return map
  }, [events])

  const recoverySummary = useMemo(() => {
    const recoverySessions = analyticsSessions.filter((session) => session.sessionType === "active_recovery")
    if (recoverySessions.length === 0) {
      return { total: 0, tiedToWorkout: 0, typeCounts: [] as Array<{ label: string; count: number }> }
    }
    const liftDays = new Set(trainingSessions.map((session) => session.logDate))
    const typeCounts = new Map<string, number>()
    let tiedToWorkout = 0
    recoverySessions.forEach((session) => {
      if (liftDays.has(session.logDate)) tiedToWorkout += 1
      const variantFromPayload = session.exercises
        .map((exercise) => asRecord(exercise.payload)?.variant)
        .find((variant): variant is string => typeof variant === "string" && variant.trim().length > 0)
      const label = variantFromPayload ? formatLegendLabel(variantFromPayload) : formatProgramDayLabel(session.dayKey)
      typeCounts.set(label, (typeCounts.get(label) ?? 0) + 1)
    })
    return {
      total: recoverySessions.length,
      tiedToWorkout,
      typeCounts: Array.from(typeCounts.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count),
    }
  }, [analyticsSessions, trainingSessions])

  const wellnessRecoverySummary = useMemo(() => {
    const amenityIds = new Set<string>(AMENITY_EVENT_IDS)
    const liftDays = new Set(trainingSessions.map((session) => session.logDate))
    const typeCounts = new Map<string, number>()
    let total = 0
    let tiedToWorkout = 0

    entries.forEach((entry) => {
      if (!entry.events || entry.events.length === 0) return
      const amenityEvents = entry.events.filter((event) => amenityIds.has(event.id))
      if (amenityEvents.length === 0) return
      total += 1
      if (liftDays.has(entry.date)) {
        tiedToWorkout += 1
      }
      const uniqueAmenityIds = new Set(amenityEvents.map((event) => event.id))
      uniqueAmenityIds.forEach((amenityId) => {
        const label = eventNameMap.get(amenityId) ?? formatLegendLabel(amenityId)
        typeCounts.set(label, (typeCounts.get(label) ?? 0) + 1)
      })
    })

    return {
      total,
      tiedToWorkout,
      typeCounts: Array.from(typeCounts.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count),
    }
  }, [entries, eventNameMap, trainingSessions])

  const eventsSeries = useMemo(
    () => buildSeries((entry) => (entry.events?.length ?? 0) > 0),
    [buildSeries]
  )

  const dailyEventCounts = useMemo(() => {
    const dates = eventsSeries.map((point) => point.date)
    const entriesByDate = new Map(entries.map((entry) => [entry.date, entry]))
    const categories = ["habit", "social", "health", "physical_activity", "vice"] as const

    return dates.map((date) => {
      const entry = entriesByDate.get(date)
      const counts = Object.fromEntries(
        categories.map((cat) => [cat, 0])
      ) as Record<(typeof categories)[number], number>
      entry?.events?.forEach((event) => {
        const config = eventConfigMap.get(event.id)
        if (!config) return
        if (!viceModeEnabled && config.visibility === "vice_only") return
        const category = config.category as keyof typeof counts
        if (!(category in counts)) return
        counts[category] = (counts[category] ?? 0) + 1
      })
      const total = Object.values(counts).reduce((sum, value) => sum + value, 0)
      return { date, total, ...counts }
    })
  }, [entries, eventConfigMap, eventsSeries, viceModeEnabled])

  const categoryShare = useMemo(() => {
    const dates = new Set(eventsSeries.map((point) => point.date))
    const counts = new Map<string, number>()
    entries.forEach((entry) => {
      if (!dates.has(entry.date)) return
      entry.events?.forEach((event) => {
        const config = eventConfigMap.get(event.id)
        if (!config) return
        if (!viceModeEnabled && config.visibility === "vice_only") return
        counts.set(config.category, (counts.get(config.category) ?? 0) + 1)
      })
    })
    const palette = {
      habit: CHART_COLORS.positive,
      social: CHART_COLORS.info,
      health: CHART_COLORS.info,
      physical_activity: CATEGORICAL_COLORS[0],
      vice: CHART_COLORS.negative,
    } as Record<string, string>
    return Array.from(counts.entries()).map(([category, count]) => ({
      category,
      count,
      color: palette[category] ?? CHART_COLORS.primary,
    }))
  }, [entries, eventConfigMap, eventsSeries, viceModeEnabled])

  const topEventsByCategory = useMemo(() => {
    const dates = new Set(eventsSeries.map((point) => point.date))
    const countsByCategory = new Map<string, Map<string, number>>()
    const amenityIds = new Set<string>(AMENITY_EVENT_IDS)

    entries.forEach((entry) => {
      if (!dates.has(entry.date)) return
      entry.events?.forEach((event) => {
        const config = eventConfigMap.get(event.id)
        if (!config) return
        if (!viceModeEnabled && config.visibility === "vice_only") return
        const category = amenityIds.has(event.id) ? "wellness" : config.category
        const categoryCounts = countsByCategory.get(category) ?? new Map<string, number>()
        categoryCounts.set(event.id, (categoryCounts.get(event.id) ?? 0) + 1)
        countsByCategory.set(category, categoryCounts)
      })
    })

    const categoryOrder = ["habit", "wellness", "vice"]

    return categoryOrder
      .filter((category) => {
        if (!viceModeEnabled && category === "vice") return false
        const counts = countsByCategory.get(category)
        return counts && counts.size > 0
      })
      .map((category) => {
        const counts = countsByCategory.get(category) ?? new Map<string, number>()
        const items = Array.from(counts.entries())
          .map(([id, count]) => ({
            label: eventNameMap.get(id) ?? formatLegendLabel(id),
            count,
          }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 6)
        return {
          category,
          label: LIFESTYLE_CATEGORY_LABELS[category] ?? formatLegendLabel(category),
          color: LIFESTYLE_CATEGORY_COLORS[category] ?? CHART_COLORS.primary,
          items,
        }
      })
  }, [entries, eventConfigMap, eventNameMap, eventsSeries, viceModeEnabled])

  const getWeedUsageLevel = useCallback((entry: (typeof entries)[number] | null) => {
    if (!entry?.events) return null
    const weed = entry.events.find((event) => event.id === "weed")
    const drilldown = weed?.drilldown
    const value = drilldown?.value
    if (typeof value === "string") {
      return value in WEED_SCORES ? value : null
    }
    if (drilldown?.type === "weed_usage" && value && typeof value === "object") {
      const usage = value as WeedUsageValue
      const usageLevel = usage.usageLevel
      if (usageLevel && usageLevel in WEED_SCORES) return usageLevel
      return (usage.entries ?? []).length > 0 ? "low" : null
    }
    return null
  }, [])

  const getWeedScore = useCallback((entry: (typeof entries)[number] | null) => {
    const level = getWeedUsageLevel(entry)
    if (!level) return 0
    return WEED_SCORES[level as keyof typeof WEED_SCORES] ?? 0
  }, [getWeedUsageLevel])

  const weedUsage = useMemo(() => {
    const dates = new Set(eventsSeries.map((point) => point.date))
    const counts = { low: 0, medium: 0, high: 0, wake_and_bake: 0 }
    entries.forEach((entry) => {
      if (!dates.has(entry.date)) return
      const level = getWeedUsageLevel(entry)
      if (level && counts[level as keyof typeof counts] !== undefined) {
        counts[level as keyof typeof counts] += 1
      }
    })
    return Object.entries(counts).map(([level, count]) => ({ level, count }))
  }, [entries, eventsSeries, getWeedUsageLevel])

  const socialUsageBuckets = useMemo(() => {
    const dates = new Set(socialSeries.map((point) => point.date))
    const buckets = {
      "0-2": 0,
      "3-5": 0,
      "6-8": 0,
      "9-10": 0,
    }
    entries.forEach((entry) => {
      if (!dates.has(entry.date)) return
      if (typeof entry.social_media_usage !== "number") return
      const value = entry.social_media_usage
      if (value <= 2) buckets["0-2"] += 1
      else if (value <= 5) buckets["3-5"] += 1
      else if (value <= 8) buckets["6-8"] += 1
      else buckets["9-10"] += 1
    })
    return Object.entries(buckets).map(([bucket, count]) => ({ bucket, count }))
  }, [entries, socialSeries])

  const libidoUsage = useMemo(() => {
    const dates = new Set(eventsSeries.map((point) => point.date))
    const counts = { low: 0, medium: 0, high: 0 }
    entries.forEach((entry) => {
      if (!dates.has(entry.date)) return
      entry.events?.forEach((event) => {
        if (event.id !== "sex") return
        const value = event.drilldown?.value as keyof typeof counts | undefined
        if (value && counts[value] !== undefined) counts[value] += 1
      })
    })
    return ["low", "medium", "high"].map((level) => ({
      level,
      count: counts[level as keyof typeof counts],
    }))
  }, [entries, eventsSeries])

  const sexWeeklyCounts = useMemo(() => {
    const dates = new Set(eventsSeries.map((point) => point.date))
    const weekMap = new Map<string, number>()
    entries.forEach((entry) => {
      if (!dates.has(entry.date)) return
      if (!entry.events?.some((event) => event.id === "sex")) return
      const key = getWeekKey(entry.date)
      weekMap.set(key, (weekMap.get(key) ?? 0) + 1)
    })
    return Array.from(weekMap.entries())
      .map(([week, count]) => ({ week, count }))
      .sort((a, b) => (a.week < b.week ? -1 : 1))
  }, [entries, eventsSeries, getWeekKey])

  const sexStats = useMemo(() => {
    const dates = eventsSeries.map((point) => point.date)
    if (dates.length === 0) {
      return { total: 0, weeklyAvg: null, monthlyAvg: null, weeksWithSex: 0, monthsWithSex: 0 }
    }
    const weeksInRange = new Set(dates.map((date) => getWeekKey(date)))
    const monthsInRange = new Set(dates.map((date) => getMonthKey(date)))
    const weekCounts = new Map<string, number>()
    const monthCounts = new Map<string, number>()
    let total = 0

    entries.forEach((entry) => {
      if (!entry.events?.some((event) => event.id === "sex")) return
      total += 1
      const weekKey = getWeekKey(entry.date)
      const monthKey = getMonthKey(entry.date)
      weekCounts.set(weekKey, (weekCounts.get(weekKey) ?? 0) + 1)
      monthCounts.set(monthKey, (monthCounts.get(monthKey) ?? 0) + 1)
    })

    const weeklyAvg = weeksInRange.size > 0 ? Number((total / weeksInRange.size).toFixed(1)) : null
    const monthlyAvg = monthsInRange.size > 0 ? Number((total / monthsInRange.size).toFixed(1)) : null
    return {
      total,
      weeklyAvg,
      monthlyAvg,
      weeksWithSex: weekCounts.size,
      monthsWithSex: monthCounts.size,
    }
  }, [entries, eventsSeries, getMonthKey, getWeekKey])

  const sexCadenceStats = useMemo(
    () =>
      buildSexCadenceStats({
        entries,
        rangeDates: eventsSeries.map((point) => point.date),
        getWeekKey,
        buildWeekSequence,
        todayKey,
        quantile,
        dateStringToDate,
      }),
    [buildWeekSequence, entries, eventsSeries, getWeekKey, todayKey]
  )

  const moodCategorySeries = useMemo(() => {
    const dates = moodSeries.map((point) => point.date)
    const entriesByDate = new Map(entries.map((entry) => [entry.date, entry]))
    return dates.map((date) => {
      const entry = entriesByDate.get(date)
      const tags = entry?.mood_tags ?? []
      const counts = tags.reduce(
        (acc, tag) => {
          const category = moodCategoryMap.get(tag)
          if (category === "happy") acc.happy += 1
          if (category === "neutral") acc.neutral += 1
          if (category === "bad") acc.bad += 1
          return acc
        },
        { happy: 0, neutral: 0, bad: 0 }
      )
      return { date, ...counts }
    })
  }, [entries, moodCategoryMap, moodSeries])

  const positiveMoodCounts = useMemo(() => {
    const dates = new Set(moodSeries.map((point) => point.date))
    const counts = new Map<string, number>()
    entries.forEach((entry) => {
      if (!dates.has(entry.date)) return
      entry.mood_tags?.forEach((tag) => {
        if (moodCategoryMap.get(tag) !== "happy") return
        counts.set(tag, (counts.get(tag) ?? 0) + 1)
      })
    })
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([tag, count]) => ({ tag, count }))
  }, [entries, moodCategoryMap, moodSeries])

  const neutralMoodCounts = useMemo(() => {
    const dates = new Set(moodSeries.map((point) => point.date))
    const counts = new Map<string, number>()
    entries.forEach((entry) => {
      if (!dates.has(entry.date)) return
      entry.mood_tags?.forEach((tag) => {
        if (moodCategoryMap.get(tag) !== "neutral") return
        counts.set(tag, (counts.get(tag) ?? 0) + 1)
      })
    })
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([tag, count]) => ({ tag, count }))
  }, [entries, moodCategoryMap, moodSeries])

  const negativeMoodCounts = useMemo(() => {
    const dates = new Set(moodSeries.map((point) => point.date))
    const counts = new Map<string, number>()
    entries.forEach((entry) => {
      if (!dates.has(entry.date)) return
      entry.mood_tags?.forEach((tag) => {
        if (moodCategoryMap.get(tag) !== "bad") return
        counts.set(tag, (counts.get(tag) ?? 0) + 1)
      })
    })
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([tag, count]) => ({ tag, count }))
  }, [entries, moodCategoryMap, moodSeries])

  const creatineSeries = useMemo(() => {
    if (!creatineDefinition) return []
    const dataDates = collectSupplementAnalyticsDates(entries, creatineDefinition.id, supplementDefinitions)
    const days = buildAdaptiveDates(dataDates)
    return buildSupplementAnalyticsSeries(entries, creatineDefinition.id, days, supplementDefinitions)
  }, [buildAdaptiveDates, creatineDefinition, entries, supplementDefinitions])

  const minoxidilSeries = useMemo(() => {
    if (!minoxidilDefinition) return []
    const dataDates = collectSupplementAnalyticsDates(entries, minoxidilDefinition.id, supplementDefinitions)
    const days = buildAdaptiveDates(dataDates)
    return buildSupplementAnalyticsSeries(entries, minoxidilDefinition.id, days, supplementDefinitions)
  }, [buildAdaptiveDates, entries, minoxidilDefinition, supplementDefinitions])

  const creatineStats = useMemo(
    () => computeSupplementSeriesStats(creatineSeries, todayKey),
    [creatineSeries, todayKey]
  )

  const minoxidilStats = useMemo(
    () => computeSupplementSeriesStats(minoxidilSeries, todayKey),
    [minoxidilSeries, todayKey]
  )

  const minoxidilConsistencyTone = useMemo(() => {
    if (minoxidilStats.consistencyPercent === null) return "muted"
    if (minoxidilStats.consistencyPercent > 65) return "positive"
    if (minoxidilStats.consistencyPercent >= 40) return "neutral"
    return "negative"
  }, [minoxidilStats.consistencyPercent])

  const minoxidilConsistencyClass = useMemo(() => {
    if (minoxidilConsistencyTone === "positive") return "text-emerald-400"
    if (minoxidilConsistencyTone === "neutral") return "text-amber-400"
    if (minoxidilConsistencyTone === "negative") return "text-rose-400"
    return "text-muted-foreground"
  }, [minoxidilConsistencyTone])

  const creatineConsistencyPercent = useMemo(() => {
    if (creatineStats.totalDays === 0) return null
    return Math.round((creatineStats.daysTaken / creatineStats.totalDays) * 100)
  }, [creatineStats.daysTaken, creatineStats.totalDays])

  const creatineConsistencyTone = useMemo(() => {
    if (creatineConsistencyPercent === null) return "muted"
    if (creatineConsistencyPercent >= 80) return "positive"
    if (creatineConsistencyPercent >= 60) return "neutral"
    return "negative"
  }, [creatineConsistencyPercent])

  const creatineConsistencyClass = useMemo(() => {
    if (creatineConsistencyTone === "positive") return "text-emerald-400"
    if (creatineConsistencyTone === "neutral") return "text-amber-400"
    if (creatineConsistencyTone === "negative") return "text-rose-400"
    return "text-muted-foreground"
  }, [creatineConsistencyTone])

  const creatineConsistencyLabel = useMemo(() => {
    if (creatineConsistencyPercent === null) return "No data yet"
    if (creatineConsistencyPercent >= 80) return "On track"
    if (creatineConsistencyPercent >= 60) return "Needs a push"
    return "Off track"
  }, [creatineConsistencyPercent])

  const creatineHeatmapWeeks = useMemo(() => {
    const weekMap = new Map<string, { week: string; days: Array<{ date: string; taken: boolean } | null> }>()
    creatineSeries.forEach((point) => {
      const weekKey = getWeekKey(point.date)
      if (!weekMap.has(weekKey)) {
        weekMap.set(weekKey, { week: weekKey, days: Array(7).fill(null) })
      }
      const week = weekMap.get(weekKey)
      if (!week) return
      const dayIndex = (dateStringToDate(point.date).getDay() + 6) % 7
      week.days[dayIndex] = { date: point.date, taken: point.taken }
    })
    return Array.from(weekMap.values()).sort((a, b) => (a.week < b.week ? -1 : 1))
  }, [creatineSeries, getWeekKey])

  const supplementCounts = useMemo(() => {
    const dataDates = entries
      .filter((entry) => entry.supplements && Object.keys(normalizeSupplements(entry.supplements)).length > 0)
      .map((entry) => entry.date)
      .sort()
    const days = new Set(buildAdaptiveDates(dataDates))
    const counts = new Map<string, number>()
    entries.forEach((entry) => {
      if (!days.has(entry.date)) return
      const supplements = normalizeSupplements(entry.supplements)
      Object.entries(supplements).forEach(([name, data]) => {
        if (!data.taken) return
        const displayName = getSupplementDisplayName(name, data)
        counts.set(displayName, (counts.get(displayName) ?? 0) + 1)
      })
    })
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, count]) => ({ name, count }))
  }, [buildAdaptiveDates, entries, normalizeSupplements])

  const supplementShare = useMemo(
    () =>
      supplementCounts.map((item, index) => ({
        ...item,
        color: CATEGORICAL_COLORS[index % CATEGORICAL_COLORS.length],
      })),
    [supplementCounts]
  )

  const topThoughts = useMemo(() => {
    const dataDates = new Set(
      entries.filter((entry) => (entry.thoughts?.length ?? 0) > 0).map((entry) => entry.date)
    )
    const counts = new Map<string, number>()
    entries.forEach((entry) => {
      if (!dataDates.has(entry.date)) return
      entry.thoughts?.forEach((thought) => {
        counts.set(thought, (counts.get(thought) ?? 0) + 1)
      })
    })
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([thought, count]) => ({ thought, count }))
  }, [entries])

  const thoughtSummary = useMemo(() => {
    const counts = new Map<string, number>()
    let total = 0
    entries.forEach((entry) => {
      entry.thoughts?.forEach((thought) => {
        total += 1
        counts.set(thought, (counts.get(thought) ?? 0) + 1)
      })
    })
    const unique = counts.size
    const top3 = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([thought, count]) => ({ thought, count }))
    const repeatRate = total > 0 ? Math.round(((total - unique) / total) * 100) : 0
    return { total, unique, repeatRate, top3 }
  }, [entries])

  const thoughtShare = useMemo(() => {
    const top3Count = thoughtSummary.top3.reduce((sum, item) => sum + item.count, 0)
    const other = Math.max(0, thoughtSummary.total - top3Count)
    return [
      { label: "Top 3", count: top3Count, color: CHART_COLORS.primary },
      { label: "Everything else", count: other, color: CHART_COLORS.muted },
    ]
  }, [thoughtSummary])

  const thoughtMoodCorrelation = useMemo(() => {
    const moodMap = new Map<string, { sum: number; count: number }>()
    entries.forEach((entry) => {
      if (!entry.thoughts || entry.thoughts.length === 0) return
      const mood = getMoodScore(entry)
      if (!isNumber(mood)) return
      entry.thoughts.forEach((thought) => {
        const current = moodMap.get(thought) ?? { sum: 0, count: 0 }
        current.sum += mood
        current.count += 1
        moodMap.set(thought, current)
      })
    })
    return topThoughts.map((item) => {
      const mood = moodMap.get(item.thought)
      const avgMood = mood && mood.count > 0 ? mood.sum / mood.count : null
      return { ...item, avgMood }
    })
  }, [entries, getMoodScore, topThoughts])

  const moodVsSleep = useMemo(() => {
    const moodSplit = 6
    const sleepSplit = 7
    return entries
      .map((entry) => ({
        mood: getMoodScore(entry),
        sleep: getSleepHours(entry),
      }))
      .filter((point): point is { mood: number; sleep: number } => isNumber(point.mood) && isNumber(point.sleep))
      .map((point) => {
        const highMood = point.mood >= moodSplit
        const highSleep = point.sleep >= sleepSplit
        const color =
          highMood && highSleep
            ? CHART_COLORS.positive
            : !highMood && !highSleep
              ? CHART_COLORS.negative
              : highMood
                ? CHART_COLORS.neutral
                : CHART_COLORS.info
        return { ...point, color }
      })
  }, [entries, getMoodScore, getSleepHours])

  const moodVsSocial = useMemo(() => {
    const moodSplit = 6
    const socialSplit = 6
    return entries
      .map((entry) => ({
        mood: getMoodScore(entry),
        social: entry.social_media_usage ?? null,
      }))
      .filter((point): point is { mood: number; social: number } => isNumber(point.mood) && isNumber(point.social))
      .map((point) => {
        const highMood = point.mood >= moodSplit
        const highSocial = point.social >= socialSplit
        const color =
          highMood && !highSocial
            ? CHART_COLORS.positive
            : !highMood && highSocial
              ? CHART_COLORS.negative
              : highMood
                ? CHART_COLORS.neutral
                : CHART_COLORS.info
        return { ...point, color }
      })
  }, [entries, getMoodScore])

  const moodVsReadiness = useMemo(() => {
    return entries
      .map((entry) => ({
        mood: getMoodScore(entry),
        readiness: entry.oura_readiness ?? null,
      }))
      .filter((point): point is { mood: number; readiness: number } =>
        isNumber(point.mood) && isNumber(point.readiness)
      )
  }, [entries, getMoodScore])

  const moodVsActivity = useMemo(() => {
    return entries
      .map((entry) => ({
        mood: getMoodScore(entry),
        activity: entry.oura_activity_score ?? null,
      }))
      .filter((point): point is { mood: number; activity: number } =>
        isNumber(point.mood) && isNumber(point.activity)
      )
  }, [entries, getMoodScore])

  const socialVsSleepScore = useMemo(() => {
    return entries
      .map((entry) => ({
        sleepScore: entry.oura_sleep_score ?? null,
        social: entry.social_media_usage ?? null,
      }))
      .filter((point): point is { sleepScore: number; social: number } =>
        isNumber(point.sleepScore) && isNumber(point.social)
      )
  }, [entries])

  const socialVsSleepScoreTrend = useMemo(
    () => buildTrendLine(socialVsSleepScore.map((point) => ({ x: point.sleepScore, y: point.social }))),
    [buildTrendLine, socialVsSleepScore]
  )

  const socialVsReadiness = useMemo(() => {
    return entries
      .map((entry) => ({
        readiness: entry.oura_readiness ?? null,
        social: entry.social_media_usage ?? null,
      }))
      .filter((point): point is { readiness: number; social: number } =>
        isNumber(point.readiness) && isNumber(point.social)
      )
  }, [entries])

  const socialVsReadinessTrend = useMemo(
    () => buildTrendLine(socialVsReadiness.map((point) => ({ x: point.readiness, y: point.social }))),
    [buildTrendLine, socialVsReadiness]
  )

  const moodVsCalories = useMemo(() => {
    const moodSplit = 6
    return entries
      .map((entry) => ({
        mood: getMoodScore(entry),
        delta:
          typeof entry.calories_in === "number" && typeof entry.calories_out === "number"
            ? entry.calories_in - entry.calories_out
            : null,
      }))
      .filter((point): point is { mood: number; delta: number } => isNumber(point.mood) && isNumber(point.delta))
      .map((point) => {
        const highMood = point.mood >= moodSplit
        const surplus = point.delta >= 0
        const color =
          highMood && surplus
            ? CHART_COLORS.positive
            : !highMood && !surplus
              ? CHART_COLORS.negative
              : highMood
                ? CHART_COLORS.neutral
                : CHART_COLORS.info
        return { ...point, color }
      })
  }, [entries, getMoodScore])

  const listDatesInRange = useCallback((start: Date, end: Date) => {
    const dates: string[] = []
    const cursor = new Date(start)
    while (cursor <= end) {
      dates.push(formatDateForDB(cursor))
      cursor.setDate(cursor.getDate() + 1)
    }
    return dates
  }, [])

  const snapshotDates = useMemo(() => {
    const dates = new Set<string>()
    entries.forEach((entry) => {
      if (entryHasData(entry)) dates.add(entry.date)
    })
    analyticsSessions.forEach((session) => dates.add(session.logDate))
    return Array.from(dates).sort()
  }, [analyticsSessions, entries, entryHasData])

  const weeklySnapshotWeeks = useMemo(() => {
    const weeks = new Set<string>()
    snapshotDates.forEach((date) => weeks.add(getWeekKey(date)))
    return Array.from(weeks).sort()
  }, [getWeekKey, snapshotDates])

  const monthlySnapshotMonths = useMemo(() => {
    const months = new Set<string>()
    snapshotDates.forEach((date) => months.add(getMonthKey(date)))
    return Array.from(months).sort()
  }, [getMonthKey, snapshotDates])

  const [activeWeekIndex, setActiveWeekIndex] = useState(0)
  const [activeMonthIndex, setActiveMonthIndex] = useState(0)

  useEffect(() => {
    if (weeklySnapshotWeeks.length > 0) {
      setActiveWeekIndex(weeklySnapshotWeeks.length - 1)
    }
  }, [weeklySnapshotWeeks])

  useEffect(() => {
    if (monthlySnapshotMonths.length > 0) {
      setActiveMonthIndex(monthlySnapshotMonths.length - 1)
    }
  }, [monthlySnapshotMonths])

  const entriesByDate = useMemo(() => new Map(entries.map((entry) => [entry.date, entry])), [entries])
  const sessionsByDate = useMemo(() => {
    const map = new Map<string, FitnessSessionAnalyticsRow[]>()
    analyticsSessions.forEach((session) => {
      const existing = map.get(session.logDate) ?? []
      existing.push(session)
      map.set(session.logDate, existing)
    })
    return map
  }, [analyticsSessions])
  const completionByDate = useMemo(
    () => new Map(completionSeries.map((point) => [point.date, point.completion])),
    [completionSeries]
  )
  const resolveWorkoutSnapshotBadge = useCallback((items: FitnessSessionAnalyticsRow[]) => {
    if (items.length === 0) return null
    const priority = (session: FitnessSessionAnalyticsRow) => {
      if (session.sessionType === "training") return 40
      if (session.sessionType === "active_recovery") return 30
      if (session.sessionType === "full_rest") return 20
      if (session.sessionType === "spa_recovery") return 18
      if (session.sessionType === "legacy_tag") return 16
      return 10
    }
    const selected = [...items].sort((a, b) => priority(b) - priority(a))[0]
    const normalizedDay = selected.dayKey.toLowerCase()
    const hasToken = (token: string) => new RegExp(`(?:^|[_\\s-])${token}(?:$|[_\\s-])`).test(normalizedDay)
    const hasA = hasToken("a") || normalizedDay.includes("workout_a") || normalizedDay.includes("day_a")
    const hasB = hasToken("b") || normalizedDay.includes("workout_b") || normalizedDay.includes("day_b")
    const dayAbbreviation = formatProgramDayLabel(selected.dayKey)
      .split(/\s+/)
      .map((token) => token[0]?.toUpperCase() ?? "")
      .join("")
      .slice(0, 3)
    if (selected.sessionType === "training") {
      if (normalizedDay.includes("upper")) {
        const label = hasB ? "UBB" : hasA ? "UBA" : dayAbbreviation || "UB"
        return { label, kind: "training" as const, toneClass: "border-rose-500/35 bg-rose-500/12 text-rose-200" }
      }
      if (normalizedDay.includes("lower")) {
        const label = hasB ? "LBB" : hasA ? "LBA" : dayAbbreviation || "LB"
        return { label, kind: "training" as const, toneClass: "border-violet-500/35 bg-violet-500/12 text-violet-200" }
      }
      return { label: dayAbbreviation || "LFT", kind: "training" as const, toneClass: "border-fuchsia-500/35 bg-fuchsia-500/12 text-fuchsia-200" }
    }
    if (selected.sessionType === "active_recovery") {
      return { label: "REC", kind: "active_recovery" as const, toneClass: "border-cyan-500/35 bg-cyan-500/12 text-cyan-200" }
    }
    if (selected.sessionType === "full_rest") {
      return { label: "REST", kind: "full_rest" as const, toneClass: "border-white/20 bg-white/6 text-muted-foreground" }
    }
    if (selected.sessionType === "spa_recovery") {
      return { label: "SPA", kind: "spa_recovery" as const, toneClass: "border-amber-500/35 bg-amber-500/12 text-amber-200" }
    }
    return { label: dayAbbreviation || "TAG", kind: "legacy_tag" as const, toneClass: "border-white/20 bg-white/6 text-foreground/85" }
  }, [])
  const buildSnapshotOverlayRows = useCallback(
    (dates: string[]) =>
      dates.map((date) => {
        const entry = entriesByDate.get(date) ?? null
        const sessionsForDate = sessionsByDate.get(date) ?? []
        const eventsForDate = entry?.events ?? []
        const totalSleepMinutes =
          typeof entry?.sleep_total_minutes === "number"
            ? entry.sleep_total_minutes
            : typeof entry?.sleep_duration_minutes === "number"
              ? entry.sleep_duration_minutes
              : null
        const sleepHours = typeof totalSleepMinutes === "number" ? totalSleepMinutes / 60 : null
        const sleepScore = entry?.oura_sleep_score ?? null
        const sleepBand = sleepScore === null ? null : sleepScore >= 82 ? "good" : sleepScore >= 70 ? "neutral" : "poor"
        const moodScore = getMoodScore(entry)
        const moodBand =
          moodScore === null
            ? null
            : moodScore >= MOOD_COMPOSITE_BAND_THRESHOLDS.goodMin
              ? "good"
              : moodScore >= MOOD_COMPOSITE_BAND_THRESHOLDS.neutralMin
                ? "neutral"
                : "poor"
        const completion = completionByDate.get(date) ?? null
        const workoutBadge = resolveWorkoutSnapshotBadge(sessionsForDate)
        const hasSauna = eventsForDate.some((event) => AMENITY_EVENT_IDS.includes(event.id as (typeof AMENITY_EVENT_IDS)[number]))
        const hasTravel = eventsForDate.some((event) => TRAVEL_EVENT_IDS.has(event.id))
        const weedUsed = getWeedScore(entry) > 0
        const dailySteps = typeof entry?.oura_steps === "number" ? entry.oura_steps : null
        const dateObj = dateStringToDate(date)
        return {
          date,
          weekday: dateObj.toLocaleDateString(undefined, { weekday: "short" }).toUpperCase(),
          dayNumber: dateObj.toLocaleDateString(undefined, { day: "numeric" }),
          isToday: date === todayKey,
          isFuture: date > todayKey,
          completion,
          workoutBadge,
          sleepHours,
          sleepScore,
          sleepBand,
          dailySteps,
          moodScore,
          moodBand,
          hasSauna,
          hasTravel,
          weedUsed,
        }
      }),
    [completionByDate, entriesByDate, getMoodScore, getWeedScore, resolveWorkoutSnapshotBadge, sessionsByDate, todayKey]
  )
  const buildThoughtSnapshot = useCallback(
    (dates: string[]) => {
      const map = new Map<
        string,
        { count: number; moodSum: number; moodCount: number; trend: number[] }
      >()
      dates.forEach((date, index) => {
        const entry = entriesByDate.get(date) ?? null
        if (!entry?.thoughts || entry.thoughts.length === 0) return
        const mood = getMoodScore(entry)
        const perThought = new Map<string, number>()
        entry.thoughts.forEach((thought) => {
          perThought.set(thought, (perThought.get(thought) ?? 0) + 1)
        })
        perThought.forEach((count, thought) => {
          const current = map.get(thought) ?? {
            count: 0,
            moodSum: 0,
            moodCount: 0,
            trend: Array(dates.length).fill(0),
          }
          current.count += count
          current.trend[index] = count
          if (isNumber(mood)) {
            current.moodSum += mood
            current.moodCount += 1
          }
          map.set(thought, current)
        })
      })
      const total = Array.from(map.values()).reduce((sum, item) => sum + item.count, 0)
      const unique = map.size
      const repeatRate = total > 0 ? Math.round(((total - unique) / total) * 100) : 0
      const top3 = Array.from(map.entries())
        .sort((a, b) => b[1].count - a[1].count)
        .slice(0, 3)
        .map(([thought, data]) => ({
          thought,
          count: data.count,
          trend: data.trend,
          avgMood: data.moodCount > 0 ? data.moodSum / data.moodCount : null,
        }))
      return { total, unique, repeatRate, top3 }
    },
    [entriesByDate, getMoodScore]
  )

  const moodVsWeed = useMemo(() => {
    const moodSplit = 6
    const weedSplit = 3
    return entries
      .map((entry) => ({
        mood: getMoodScore(entry),
        weed: getWeedScore(entry),
      }))
      .filter((point): point is { mood: number; weed: number } => isNumber(point.mood) && isNumber(point.weed) && point.weed > 0)
      .map((point) => {
        const highMood = point.mood >= moodSplit
        const highWeed = point.weed >= weedSplit
        const color =
          highMood && !highWeed
            ? CHART_COLORS.positive
            : !highMood && highWeed
              ? CHART_COLORS.negative
              : highMood
                ? CHART_COLORS.neutral
                : CHART_COLORS.info
        return { ...point, color }
      })
  }, [entries, getMoodScore, getWeedScore])

  const weedVsSleep = useMemo(() => {
    const weedSplit = 3
    const sleepSplit = 7
    return entries
      .map((entry) => ({
        weed: getWeedScore(entry),
        sleep: entry.sleep_duration_minutes ? entry.sleep_duration_minutes / 60 : null,
      }))
      .filter((point): point is { weed: number; sleep: number } => isNumber(point.sleep) && isNumber(point.weed) && point.weed > 0)
      .map((point) => {
        const highWeed = point.weed >= weedSplit
        const highSleep = point.sleep >= sleepSplit
        const color =
          !highWeed && highSleep
            ? CHART_COLORS.positive
            : highWeed && !highSleep
              ? CHART_COLORS.negative
              : highSleep
                ? CHART_COLORS.neutral
                : CHART_COLORS.info
        return { ...point, color }
      })
  }, [entries, getWeedScore])

  const moodVsSleepSummary = useMemo(() => summarizeCorrelationPoints(moodVsSleep), [moodVsSleep])
  const moodVsSocialSummary = useMemo(() => summarizeCorrelationPoints(moodVsSocial), [moodVsSocial])
  const moodVsCaloriesSummary = useMemo(() => summarizeCorrelationPoints(moodVsCalories), [moodVsCalories])
  const moodVsWeedSummary = useMemo(() => summarizeCorrelationPoints(moodVsWeed), [moodVsWeed])
  const weedVsSleepSummary = useMemo(() => summarizeCorrelationPoints(weedVsSleep), [weedVsSleep])

  const getWeedBand = useCallback((avgScore: number | null) => {
    if (avgScore === null) return null
    if (avgScore <= 1.5) return { label: "Low", tone: "emerald" }
    if (avgScore <= 3.5) return { label: "Moderate", tone: "yellow" }
    if (avgScore <= 5.5) return { label: "High", tone: "rose" }
    return { label: "Very high", tone: "deep-rose" }
  }, [])

  const weedDailyScores = useMemo(() => {
    const dates = eventsSeries.map((point) => point.date)
    return dates.map((date) => {
      const entry = entriesByDate.get(date) ?? null
      return { date, score: getWeedScore(entry), logged: entry ? entryHasData(entry) : false }
    })
  }, [entriesByDate, entryHasData, eventsSeries, getWeedScore])

  const weedUsageSummary = useMemo(() => {
    const totalDays = weedDailyScores.length
    const daysUsed = weedDailyScores.filter((day) => day.score > 0).length
    const usageRate = totalDays > 0 ? Math.round((daysUsed / totalDays) * 100) : null
    return { totalDays, daysUsed, usageRate }
  }, [weedDailyScores])

  const weedUsageTone = useMemo(() => {
    if (weedUsageSummary.usageRate === null) return "muted"
    if (weedUsageSummary.usageRate >= 80) return "negative"
    if (weedUsageSummary.usageRate >= 50) return "neutral"
    return "positive"
  }, [weedUsageSummary.usageRate])

  const weedUsageToneClass = useMemo(() => {
    if (weedUsageTone === "negative") return "text-rose-400"
    if (weedUsageTone === "neutral") return "text-amber-400"
    if (weedUsageTone === "positive") return "text-emerald-400"
    return "text-muted-foreground"
  }, [weedUsageTone])

  const weedUsageColorMap = useMemo(() => ({
    low: CHART_COLORS.positive,
    medium: CHART_COLORS.neutral,
    high: CHART_COLORS.negative,
    wake_and_bake: CHART_COLORS.negative,
  }), [])

  const getWeedScoreBarColor = useCallback((avg: number | null) => {
    if (avg === null) return "rgba(148, 163, 184, 0.35)"
    if (avg <= 1.5) return CHART_COLORS.positive
    if (avg <= 3.5) return CHART_COLORS.neutral
    return CHART_COLORS.negative
  }, [])

  const weedStreaks = useMemo(() => {
    let current = 0
    let longest = 0
    let streak = 0
    weedDailyScores.forEach((day) => {
      if (day.score > 0) {
        streak += 1
        longest = Math.max(longest, streak)
      } else {
        streak = 0
      }
    })
    for (let i = weedDailyScores.length - 1; i >= 0; i -= 1) {
      if (weedDailyScores[i].score <= 0) break
      current += 1
    }
    return { current, longest }
  }, [weedDailyScores])

  const weedWeeklyScores = useMemo(() => {
    const weekMap = new Map<string, { total: number; logged: number }>()
    weedDailyScores.forEach((day) => {
      const key = getWeekKey(day.date)
      const entry = weekMap.get(key) ?? { total: 0, logged: 0 }
      weekMap.set(key, {
        total: entry.total + day.score,
        logged: entry.logged + (day.logged ? 1 : 0),
      })
    })
    return Array.from(weekMap.entries())
      .map(([week, data]) => {
        const avg = data.logged > 0 ? data.total / data.logged : null
        const band = getWeedBand(avg)
        return { week, avg, band: band?.label ?? "No data" }
      })
      .sort((a, b) => (a.week < b.week ? -1 : 1))
  }, [getWeedBand, getWeekKey, weedDailyScores])

  const buildWeekStats = useCallback(
    (weekKey: string) => {
      const start = dateStringToDate(weekKey)
      const end = new Date(start)
      end.setDate(start.getDate() + 6)
      const dates = listDatesInRange(start, end)
      const entriesInRange = dates.map((date) => entriesByDate.get(date) ?? null)
      const loggedEntries = entriesInRange.filter((entry): entry is (typeof entries)[number] => !!entry && entryHasData(entry))
      const loggedDays = loggedEntries.length
      const weights = loggedEntries
        .map((entry) => entry.morning_weight_lbs)
        .filter((value): value is number => typeof value === "number")
      const weightDelta =
        weights.length >= 2 ? weights[weights.length - 1] - weights[0] : null
      const sleepValues = loggedEntries
        .map((entry) => (entry.sleep_duration_minutes ? entry.sleep_duration_minutes / 60 : null))
        .filter((value): value is number => typeof value === "number")
      const avgSleep = sleepValues.length >= 2 ? sleepValues.reduce((sum, v) => sum + v, 0) / sleepValues.length : null
      const proteinValues = loggedEntries
        .map((entry) => entry.protein_grams)
        .filter((value): value is number => typeof value === "number")
      const avgProtein =
        calorieTrackingEnabled && proteinValues.length >= 2
          ? proteinValues.reduce((sum, v) => sum + v, 0) / proteinValues.length
          : null
      const caloriePairs = loggedEntries.filter(
        (entry) => typeof entry.calories_in === "number" && typeof entry.calories_out === "number"
      )
      const avgCaloriesIn =
        calorieTrackingEnabled && caloriePairs.length >= 2
          ? caloriePairs.reduce((sum, entry) => sum + (entry.calories_in ?? 0), 0) / caloriePairs.length
          : null
      const avgCaloriesOut =
        calorieTrackingEnabled && caloriePairs.length >= 2
          ? caloriePairs.reduce((sum, entry) => sum + (entry.calories_out ?? 0), 0) / caloriePairs.length
          : null
      const moodScores = loggedEntries
        .map((entry) => getMoodScore(entry))
        .filter((value): value is number => typeof value === "number")
      const avgMood = moodScores.length >= 2 ? moodScores.reduce((sum, v) => sum + v, 0) / moodScores.length : null
      const sessionsInRange = dates.flatMap((date) => sessionsByDate.get(date) ?? [])
      const workoutDays = new Set(
        sessionsInRange
          .filter((session) => session.sessionType !== "full_rest")
          .map((session) => session.logDate)
      ).size
      const totalEvents = loggedEntries.reduce((sum, entry) => sum + (entry.events?.length ?? 0), 0)
      const weedScores = loggedEntries.map((entry) => getWeedScore(entry))
      const weedScoreTotal = weedScores.reduce((sum, value) => sum + value, 0)
      const weedAvg = loggedDays > 0 ? weedScoreTotal / loggedDays : null
      return {
        weekKey,
        start,
        end,
        dates,
        loggedDays,
        weightDelta,
        avgSleep,
        avgProtein,
        avgCaloriesIn,
        avgCaloriesOut,
        avgMood,
        workoutDays,
        totalEvents,
        weedAvg,
        weedBand: getWeedBand(weedAvg),
      }
    },
    [
      calorieTrackingEnabled,
      entriesByDate,
      entryHasData,
      getMoodScore,
      getWeedBand,
      getWeedScore,
      listDatesInRange,
      sessionsByDate,
    ]
  )

  const buildMonthStats = useCallback(
    (monthKey: string) => {
      const start = dateStringToDate(monthKey)
      const end = new Date(start.getFullYear(), start.getMonth() + 1, 0)
      const dates = listDatesInRange(start, end)
      const entriesInRange = dates.map((date) => entriesByDate.get(date) ?? null)
      const loggedEntries = entriesInRange.filter((entry): entry is (typeof entries)[number] => !!entry && entryHasData(entry))
      const loggedDays = loggedEntries.length
      const weights = loggedEntries
        .map((entry) => entry.morning_weight_lbs)
        .filter((value): value is number => typeof value === "number")
      const weightDelta =
        weights.length >= 2 ? weights[weights.length - 1] - weights[0] : null
      const sleepValues = loggedEntries
        .map((entry) => (entry.sleep_duration_minutes ? entry.sleep_duration_minutes / 60 : null))
        .filter((value): value is number => typeof value === "number")
      const avgSleep = sleepValues.length >= 2 ? sleepValues.reduce((sum, v) => sum + v, 0) / sleepValues.length : null
      const moodScores = loggedEntries
        .map((entry) => getMoodScore(entry))
        .filter((value): value is number => typeof value === "number")
      const avgMood = moodScores.length >= 2 ? moodScores.reduce((sum, v) => sum + v, 0) / moodScores.length : null
      const sessionsInRange = dates.flatMap((date) => sessionsByDate.get(date) ?? [])
      const workoutDays = new Set(
        sessionsInRange
          .filter((session) => session.sessionType !== "full_rest")
          .map((session) => session.logDate)
      ).size
      const totalEvents = loggedEntries.reduce((sum, entry) => sum + (entry.events?.length ?? 0), 0)
      const weedScores = loggedEntries.map((entry) => getWeedScore(entry))
      const weedScoreTotal = weedScores.reduce((sum, value) => sum + value, 0)
      const weedAvg = loggedDays > 0 ? weedScoreTotal / loggedDays : null
      return {
        monthKey,
        start,
        end,
        dates,
        loggedDays,
        weightDelta,
        avgSleep,
        avgMood,
        workoutDays,
        totalEvents,
        weedAvg,
        weedBand: getWeedBand(weedAvg),
      }
    },
    [entriesByDate, entryHasData, getMoodScore, getWeedBand, getWeedScore, listDatesInRange, sessionsByDate]
  )

  const getWeekLoggedTarget = useCallback((weekStart: Date) => {
    const today = new Date()
    const end = new Date(weekStart)
    end.setDate(weekStart.getDate() + 6)
    if (today < weekStart) return 0
    if (today > end) return 7
    const diff = Math.floor((today.getTime() - weekStart.getTime()) / (1000 * 60 * 60 * 24))
    return Math.min(7, Math.max(1, diff + 1))
  }, [])

  const getMonthLoggedTarget = useCallback((monthStart: Date) => {
    const today = new Date()
    const end = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0)
    if (today < monthStart) return 0
    if (today > end) return end.getDate()
    return today.getDate()
  }, [])

  const monthEligibility = useMemo(() => {
    const now = new Date()
    const currentMonthKey = getMonthKey(formatDateForDB(now))
    return monthlySnapshotMonths.map((monthKey) => {
      const stats = buildMonthStats(monthKey)
      const isCurrent = monthKey === currentMonthKey
      const meetsDayCount = stats.loggedDays >= 14
      const meetsDate = isCurrent ? now.getDate() >= 20 : true
      return { monthKey, eligible: meetsDayCount || meetsDate }
    })
  }, [buildMonthStats, getMonthKey, monthlySnapshotMonths])

  const weeklySummary = useMemo(() => {
    if (weeklySnapshotWeeks.length === 0) return null
    const currentWeekKey = weeklySnapshotWeeks[activeWeekIndex]
    const prevWeekKey = weeklySnapshotWeeks[Math.max(0, activeWeekIndex - 1)]
    const current = buildWeekStats(currentWeekKey)
    const previous = prevWeekKey && prevWeekKey !== currentWeekKey ? buildWeekStats(prevWeekKey) : null
    const loggedTarget = getWeekLoggedTarget(current.start)
    const bullets: string[] = []

    if (current.weightDelta !== null && Math.abs(current.weightDelta) >= 1) {
      const prefix = current.weightDelta > 0 ? "up" : "down"
      bullets.push(`Weight ${prefix} ${Math.abs(current.weightDelta).toFixed(1)} lb this week.`)
    }
    if (previous) {
      const prevSleep = previous.avgSleep
      if (prevSleep !== null && current.avgSleep !== null) {
        const diff = current.avgSleep - prevSleep
      if (Math.abs(diff) >= 0.4) {
        const prefix = diff > 0 ? "up" : "down"
        bullets.push(`Sleep ${prefix} ${Math.abs(diff).toFixed(1)} hr vs last week.`)
      }
    }
    }
    if (previous) {
      const prevMood = previous.avgMood
      if (prevMood !== null && current.avgMood !== null) {
        const diff = current.avgMood - prevMood
      if (Math.abs(diff) >= 0.5) {
        const prefix = diff > 0 ? "up" : "down"
        bullets.push(`Mood score ${prefix} ${Math.abs(diff).toFixed(1)} points.`)
      }
    }
    }
    if (current.workoutDays > 0) {
      bullets.push(`Workouts or recovery logged on ${current.workoutDays} days.`)
    }
    if (loggedTarget > 0) {
      bullets.push(`Logged ${current.loggedDays} days so far.`)
    }
    if (calorieTrackingEnabled && current.avgProtein !== null) {
      bullets.push(`Protein averaged ${Math.round(current.avgProtein)}g.`)
    }
    if (current.totalEvents > 0) {
      bullets.push(`Logged ${current.totalEvents} lifestyle events.`)
    }
    if (viceModeEnabled && current.weedBand) {
      bullets.push(`Weed usage is in the ${current.weedBand.label.toLowerCase()} band.`)
    }
    return { current, bullets, loggedTarget }
  }, [activeWeekIndex, buildWeekStats, calorieTrackingEnabled, getWeekLoggedTarget, viceModeEnabled, weeklySnapshotWeeks])

  const weeklyThoughtSnapshot = useMemo(() => {
    if (!weeklySummary) return null
    return buildThoughtSnapshot(weeklySummary.current.dates)
  }, [buildThoughtSnapshot, weeklySummary])

  const monthlySummary = useMemo(() => {
    if (monthlySnapshotMonths.length === 0) return null
    const currentMonthKey = monthlySnapshotMonths[activeMonthIndex]
    const prevMonthKey = monthlySnapshotMonths[Math.max(0, activeMonthIndex - 1)]
    const current = buildMonthStats(currentMonthKey)
    const previous = prevMonthKey && prevMonthKey !== currentMonthKey ? buildMonthStats(prevMonthKey) : null
    const loggedTarget = getMonthLoggedTarget(current.start)
    const bullets: string[] = []

    if (current.weightDelta !== null && Math.abs(current.weightDelta) >= 2) {
      const prefix = current.weightDelta > 0 ? "up" : "down"
      bullets.push(`Weight ${prefix} ${Math.abs(current.weightDelta).toFixed(1)} lb this month.`)
    }
    if (previous) {
      const prevSleep = previous.avgSleep
      if (prevSleep !== null && current.avgSleep !== null) {
        const diff = current.avgSleep - prevSleep
      if (Math.abs(diff) >= 0.5) {
        const prefix = diff > 0 ? "up" : "down"
        bullets.push(`Sleep ${prefix} ${Math.abs(diff).toFixed(1)} hr vs last month.`)
      }
    }
    }
    if (previous) {
      const prevMood = previous.avgMood
      if (prevMood !== null && current.avgMood !== null) {
        const diff = current.avgMood - prevMood
      if (Math.abs(diff) >= 0.6) {
        const prefix = diff > 0 ? "up" : "down"
        bullets.push(`Mood score ${prefix} ${Math.abs(diff).toFixed(1)} points.`)
      }
    }
    }
    if (current.workoutDays > 0) {
      bullets.push(`Workouts or recovery logged on ${current.workoutDays} days.`)
    }
    if (loggedTarget > 0) {
      bullets.push(`Logged ${current.loggedDays} days so far.`)
    }
    if (current.totalEvents > 0) {
      bullets.push(`Logged ${current.totalEvents} lifestyle events.`)
    }
    if (viceModeEnabled && current.weedBand) {
      bullets.push(`Weed usage is in the ${current.weedBand.label.toLowerCase()} band.`)
    }
    return { current, bullets, loggedTarget }
  }, [activeMonthIndex, buildMonthStats, getMonthLoggedTarget, viceModeEnabled, monthlySnapshotMonths])

  const monthlyThoughtSnapshot = useMemo(() => {
    if (!monthlySummary) return null
    return buildThoughtSnapshot(monthlySummary.current.dates)
  }, [buildThoughtSnapshot, monthlySummary])
  const activeSupercalendarMonthKey = useMemo(
    () => `${activeSupercalendarMonth.getFullYear()}-${String(activeSupercalendarMonth.getMonth() + 1).padStart(2, "0")}`,
    [activeSupercalendarMonth]
  )
  const activeSupercalendarMonthLabel = useMemo(
    () =>
      activeSupercalendarMonth.toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
      }),
    [activeSupercalendarMonth]
  )
  const monthOrdinal = useCallback((value: Date) => value.getFullYear() * 12 + value.getMonth(), [])
  const canNavigateSupercalendarPrev = useMemo(
    () => monthOrdinal(activeSupercalendarMonth) > monthOrdinal(minSupercalendarMonth),
    [activeSupercalendarMonth, minSupercalendarMonth, monthOrdinal]
  )
  const canNavigateSupercalendarNext = useMemo(
    () => monthOrdinal(activeSupercalendarMonth) < monthOrdinal(maxSupercalendarMonth),
    [activeSupercalendarMonth, maxSupercalendarMonth, monthOrdinal]
  )
  const supercalendarMonthDates = useMemo(() => {
    const monthStart = new Date(activeSupercalendarMonth.getFullYear(), activeSupercalendarMonth.getMonth(), 1)
    const monthEnd = new Date(activeSupercalendarMonth.getFullYear(), activeSupercalendarMonth.getMonth() + 1, 0)
    const gridStart = new Date(monthStart)
    const monthStartWeekday = (gridStart.getDay() + 6) % 7
    gridStart.setDate(gridStart.getDate() - monthStartWeekday)
    const gridEnd = new Date(monthEnd)
    const monthEndWeekday = (gridEnd.getDay() + 6) % 7
    gridEnd.setDate(gridEnd.getDate() + (6 - monthEndWeekday))
    const rows: string[] = []
    const cursor = new Date(gridStart)
    while (cursor <= gridEnd) {
      rows.push(formatDateForDB(cursor))
      cursor.setDate(cursor.getDate() + 1)
    }
    return rows
  }, [activeSupercalendarMonth])
  const supercalendarMonthRows = useMemo(
    () =>
      buildSnapshotOverlayRows(supercalendarMonthDates).map((row) => ({
        ...row,
        isOutsideMonth: row.date.slice(0, 7) !== activeSupercalendarMonthKey,
      })),
    [activeSupercalendarMonthKey, buildSnapshotOverlayRows, supercalendarMonthDates]
  )
  const supercalendarMonthSummary = useMemo(() => {
    const inMonthRows = supercalendarMonthRows.filter((row) => !row.isOutsideMonth)
    const loggedRows = inMonthRows.filter((row) => row.completion !== null)
    const avgCompletion =
      loggedRows.length > 0
        ? loggedRows.reduce((sum, row) => sum + (row.completion ?? 0), 0) / loggedRows.length
        : null
    const avgSleepHoursValues = inMonthRows
      .map((row) => row.sleepHours)
      .filter((value): value is number => typeof value === "number")
    const avgSleepHours =
      avgSleepHoursValues.length > 0
        ? avgSleepHoursValues.reduce((sum, value) => sum + value, 0) / avgSleepHoursValues.length
        : null
    const avgMoodValues = inMonthRows
      .map((row) => row.moodScore)
      .filter((value): value is number => typeof value === "number")
    const avgMood = avgMoodValues.length > 0 ? avgMoodValues.reduce((sum, value) => sum + value, 0) / avgMoodValues.length : null

    return {
      totalDays: inMonthRows.length,
      loggedDays: loggedRows.length,
      avgCompletion,
      trainingDays: inMonthRows.filter((row) => row.workoutBadge !== null).length,
      saunaDays: inMonthRows.filter((row) => row.hasSauna).length,
      travelDays: inMonthRows.filter((row) => row.hasTravel).length,
      weedDays: inMonthRows.filter((row) => row.weedUsed).length,
      avgSleepHours,
      avgMood,
    }
  }, [supercalendarMonthRows])
  const supercalendarMonthWeeks = useMemo(() => {
    const weeks: typeof supercalendarMonthRows[] = []
    for (let index = 0; index < supercalendarMonthRows.length; index += 7) {
      weeks.push(supercalendarMonthRows.slice(index, index + 7))
    }
    return weeks
  }, [supercalendarMonthRows])
  const supercalendarWorkoutMix = useMemo(() => {
    const counts = new Map<string, number>()
    supercalendarMonthRows
      .filter((row) => !row.isOutsideMonth)
      .forEach((row) => {
        if (!row.workoutBadge) return
        counts.set(row.workoutBadge.label, (counts.get(row.workoutBadge.label) ?? 0) + 1)
      })
    return Array.from(counts.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => (a.count === b.count ? a.label.localeCompare(b.label) : b.count - a.count))
  }, [supercalendarMonthRows])
  const supercalendarLongestLoggedStreak = useMemo(() => {
    let longest = 0
    let current = 0
    supercalendarMonthRows
      .filter((row) => !row.isOutsideMonth)
      .forEach((row) => {
        if (row.completion !== null) {
          current += 1
          if (current > longest) longest = current
          return
        }
        current = 0
      })
    return longest
  }, [supercalendarMonthRows])
  const isCurrentSupercalendarMonth = useMemo(() => {
    const today = new Date()
    return (
      activeSupercalendarMonth.getFullYear() === today.getFullYear() &&
      activeSupercalendarMonth.getMonth() === today.getMonth()
    )
  }, [activeSupercalendarMonth])
  const selectedSupercalendarRow = useMemo(
    () => supercalendarMonthRows.find((row) => row.date === selectedSupercalendarDate) ?? null,
    [selectedSupercalendarDate, supercalendarMonthRows]
  )
  const selectedSupercalendarEntry = useMemo(
    () => (selectedSupercalendarDate ? entriesByDate.get(selectedSupercalendarDate) ?? null : null),
    [entriesByDate, selectedSupercalendarDate]
  )
  const selectedSupercalendarSessions = useMemo(
    () => (selectedSupercalendarDate ? sessionsByDate.get(selectedSupercalendarDate) ?? [] : []),
    [selectedSupercalendarDate, sessionsByDate]
  )
  const selectedSupercalendarEvents = useMemo(
    () => selectedSupercalendarEntry?.events ?? [],
    [selectedSupercalendarEntry]
  )
  useEffect(() => {
    if (selectedSupercalendarDate && !supercalendarMonthRows.some((row) => row.date === selectedSupercalendarDate)) {
      setSelectedSupercalendarDate(null)
    }
  }, [selectedSupercalendarDate, supercalendarMonthRows])
  const supercalendarVisibility = useMemo(() => {
    if (supercalendarView === "recovery") {
      return { showWorkout: false, showRecovery: true, showContext: true }
    }
    if (supercalendarView === "training") {
      return { showWorkout: true, showRecovery: false, showContext: true }
    }
    if (supercalendarView === "context") {
      return { showWorkout: false, showRecovery: false, showContext: true }
    }
    return { showWorkout: true, showRecovery: true, showContext: true }
  }, [supercalendarView])
  const getCompletionTone = useCallback((completion: number | null) => {
    if (completion === null) {
      return {
        frameClass: "border-white/10",
        accentClass: "bg-white/30",
        textClass: "text-muted-foreground",
        label: "No log",
      }
    }
    if (completion >= 80) {
      return {
        frameClass: "border-emerald-500/35",
        accentClass: "bg-emerald-400",
        textClass: "text-emerald-200",
        label: `${Math.round(completion)}%`,
      }
    }
    if (completion >= 60) {
      return {
        frameClass: "border-cyan-500/35",
        accentClass: "bg-cyan-400",
        textClass: "text-cyan-200",
        label: `${Math.round(completion)}%`,
      }
    }
    if (completion >= 30) {
      return {
        frameClass: "border-amber-500/35",
        accentClass: "bg-amber-400",
        textClass: "text-amber-200",
        label: `${Math.round(completion)}%`,
      }
    }
    return {
      frameClass: "border-rose-500/35",
      accentClass: "bg-rose-400",
      textClass: "text-rose-200",
      label: `${Math.round(completion)}%`,
    }
  }, [])
  const shiftSupercalendarMonth = useCallback(
    (direction: -1 | 1) => {
      setActiveSupercalendarMonth((previousMonth) => {
        const candidate = new Date(previousMonth.getFullYear(), previousMonth.getMonth() + direction, 1)
        if (candidate < minSupercalendarMonth) return minSupercalendarMonth
        if (candidate > maxSupercalendarMonth) return maxSupercalendarMonth
        return candidate
      })
      setSelectedSupercalendarDate(null)
    },
    [maxSupercalendarMonth, minSupercalendarMonth]
  )
  const jumpSupercalendarToToday = useCallback(() => {
    const now = new Date()
    const month = new Date(now.getFullYear(), now.getMonth(), 1)
    const clampedMonth =
      month < minSupercalendarMonth ? minSupercalendarMonth : month > maxSupercalendarMonth ? maxSupercalendarMonth : month
    setActiveSupercalendarMonth(clampedMonth)
    if (todayKey >= fetchWindow.start && todayKey <= fetchWindow.end) {
      setSelectedSupercalendarDate(todayKey)
    }
  }, [fetchWindow.end, fetchWindow.start, maxSupercalendarMonth, minSupercalendarMonth, todayKey])

  const weeklyGymShare = useMemo(() => {
    if (!weeklySummary) return []
    return buildGymShare(weeklySummary.current.dates)
  }, [buildGymShare, weeklySummary])

  const monthlyGymShare = useMemo(() => {
    if (!monthlySummary) return []
    return buildGymShare(monthlySummary.current.dates)
  }, [buildGymShare, monthlySummary])

  const activeMonthEligibility = useMemo(() => {
    if (monthlySnapshotMonths.length === 0) return null
    const key = monthlySnapshotMonths[activeMonthIndex]
    return monthEligibility.find((entry) => entry.monthKey === key) ?? null
  }, [activeMonthIndex, monthEligibility, monthlySnapshotMonths])

  const weeklySnapshotSeries = useMemo(() => {
    if (!weeklySummary) return []
    const { current } = weeklySummary
    return current.dates.map((date) => {
      const entry = entriesByDate.get(date) ?? null
      const weedScore = getWeedScore(entry)
      const weedLevel =
        weedScore >= 6 ? 1 :
        weedScore >= 4 ? 0.8 :
        weedScore >= 2 ? 0.55 :
        weedScore > 0 ? 0.3 :
        null
      return {
        date,
        weight: entry?.morning_weight_lbs ?? null,
        sleep: entry?.sleep_duration_minutes ? entry.sleep_duration_minutes / 60 : null,
        mood: getMoodScore(entry),
        weedScore,
        weedLevel,
        social: entry?.social_media_usage ?? null,
      }
    })
  }, [entriesByDate, getMoodScore, getWeedScore, weeklySummary])

  const monthlySnapshotSeries = useMemo(() => {
    if (!monthlySummary) return []
    const { current } = monthlySummary
    return current.dates.map((date) => {
      const entry = entriesByDate.get(date) ?? null
      const weedScore = getWeedScore(entry)
      const weedLevel =
        weedScore >= 6 ? 1 :
        weedScore >= 4 ? 0.8 :
        weedScore >= 2 ? 0.55 :
        weedScore > 0 ? 0.3 :
        null
      return {
        date,
        weight: entry?.morning_weight_lbs ?? null,
        sleep: entry?.sleep_duration_minutes ? entry.sleep_duration_minutes / 60 : null,
        mood: getMoodScore(entry),
        weedScore,
        weedLevel,
        social: entry?.social_media_usage ?? null,
      }
    })
  }, [entriesByDate, getMoodScore, getWeedScore, monthlySummary])

  const getLoggedTone = useCallback((logged: number, target: number) => {
    if (target === 0) return "neutral"
    const ratio = logged / target
    if (ratio >= 0.7) return "good"
    if (ratio >= 0.5) return "warn"
    return "bad"
  }, [])

  const getSleepTone = useCallback((value: number | null) => {
    if (value === null) return "neutral"
    if (value >= 7) return "good"
    if (value >= 6) return "warn"
    return "bad"
  }, [])

  const getMoodTone = useCallback((value: number | null) => {
    if (value === null) return "neutral"
    if (value >= 8) return "good"
    if (value >= 5) return "warn"
    return "bad"
  }, [])

  const getDeltaTone = useCallback((value: number | null) => {
    if (value === null) return "neutral"
    return value >= 0 ? "good" : "bad"
  }, [])

  const getWeedTone = useCallback((band: { label: string; tone: string } | null) => {
    if (!band) return "neutral"
    if (band.label === "Low") return "good"
    if (band.label === "Moderate") return "warn"
    if (band.label === "High") return "bad"
    return "very-bad"
  }, [])

  const getWeedTooltipColor = useCallback((score: number) => {
    if (score >= 6) return CHART_COLORS.negative
    if (score >= 4) return CHART_COLORS.negative
    if (score >= 2) return CHART_COLORS.neutral
    if (score > 0) return CHART_COLORS.positive
    return CHART_COLORS.muted
  }, [])

  const toneClasses = {
    good: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400",
    warn: "border-amber-500/40 bg-amber-500/10 text-amber-300",
    bad: "border-rose-500/40 bg-rose-500/10 text-rose-400",
    "very-bad": "border-red-900/60 bg-red-900/30 text-red-300",
    neutral: "border-border/60 bg-background text-foreground",
  } as const

  const stats = useMemo(() => {
    const baseDates = new Set(baseSeries.map((point) => point.date))
    const baseEntries = entries.filter((entry) => baseDates.has(entry.date))
    const withData = baseEntries.filter((entry) => {
      return (
        entry.morning_weight_lbs !== null ||
        (calorieTrackingEnabled && entry.protein_grams !== null) ||
        (calorieTrackingEnabled && (entry.calories_in !== null || entry.calories_out !== null)) ||
        entry.sleep_duration_minutes !== null ||
        entry.social_media_usage !== null ||
        (entry.mood_tags?.length ?? 0) > 0 ||
        (entry.events?.length ?? 0) > 0 ||
        (entry.thoughts?.length ?? 0) > 0
      )
    })

    const avg = (values: Array<number | null>) => {
      const filtered = values.filter((value): value is number => typeof value === "number")
      if (filtered.length === 0) return null
      return filtered.reduce((sum, value) => sum + value, 0) / filtered.length
    }

    const weights = weightSeries
      .map((point) => point.weight)
      .filter((value): value is number => typeof value === "number")
    const weightDelta =
      weights.length >= 2 ? weights[weights.length - 1] - weights[0] : null
    const avgSleep = avg(baseEntries.map((entry) => (entry.sleep_duration_minutes ?? null)))
    const calorieDates = new Set(calorieSeries.map((point) => point.date))
    const calorieEntries = entries.filter((entry) => calorieDates.has(entry.date))
    const avgCaloriesDelta = calorieTrackingEnabled
      ? avg(
          calorieEntries.map((entry) => {
            if (entry.calories_in === null || entry.calories_out === null) return null
            return entry.calories_in - entry.calories_out
          })
        )
      : null
    const avgCaloriesIn = calorieTrackingEnabled ? avg(calorieEntries.map((entry) => entry.calories_in)) : null
    const avgCaloriesOut = calorieTrackingEnabled ? avg(calorieEntries.map((entry) => entry.calories_out)) : null

    const weightLabel =
      weightDelta === null
        ? "—"
        : `${weightDelta > 0 ? "+" : ""}${weightDelta.toFixed(1)} lb`
    const weightTone =
      weightDelta === null ? "neutral" : weightDelta > 0 ? "surplus" : "deficit"
    const caloricLabel =
      avgCaloriesDelta === null
        ? "—"
        : avgCaloriesDelta >= 0
          ? `Surplus +${Math.round(avgCaloriesDelta)} kcal`
          : `Deficit ${Math.round(Math.abs(avgCaloriesDelta))} kcal`

    const baseStats = [
      { label: "Days logged", value: withData.length.toString() },
      { label: "Weight change", value: weightLabel, tone: weightTone },
      {
        label: "Avg sleep",
        value: avgSleep ? `${(avgSleep / 60).toFixed(1)} hr` : "—",
      },
    ]

    if (calorieTrackingEnabled) {
      baseStats.push(
        {
          label: "Avg calories in",
          value: avgCaloriesIn ? `${Math.round(avgCaloriesIn)} kcal` : "—",
        },
        {
          label: "Avg calories out",
          value: avgCaloriesOut ? `${Math.round(avgCaloriesOut)} kcal` : "—",
        },
        {
          label: "Avg calorie difference",
          value: caloricLabel,
          tone: avgCaloriesDelta === null ? "neutral" : avgCaloriesDelta >= 0 ? "surplus" : "deficit",
        }
      )
    }

    return baseStats
  }, [baseSeries, calorieSeries, calorieTrackingEnabled, entries, weightSeries])

  const chartGrid = "stroke-muted/25"
  const axisTick = { fill: "hsl(var(--muted-foreground))", fontSize: 12 }
  const axisTickSmall = { fill: "hsl(var(--muted-foreground))", fontSize: 10 }
  const axisLabel = { fill: "hsl(var(--muted-foreground))", fontSize: 11 }
  const formatDateTickWithToday = (value: string) => {
    const formatted = formatDateTick(value)
    return value === todayKey ? `${formatted} • Today` : formatted
  }
  const tooltipBaseProps = {
    content: ChartTooltip,
    wrapperStyle: { outline: "none" },
    cursor: {
      stroke: "hsl(var(--muted-foreground))",
      strokeDasharray: "4 4",
      fill: "hsl(var(--muted))",
      fillOpacity: 0.1,
    },
  }
  const legendBaseProps = {
    align: "right" as const,
    verticalAlign: "bottom" as const,
    iconType: "circle" as const,
    wrapperStyle: { color: "hsl(var(--muted-foreground))", fontSize: 11 },
  }
  const barLabelBase = {
    fill: "hsl(var(--muted-foreground))",
    fontSize: 10,
    formatter: (value: RenderableText) => (value === 0 || value === "0" || value == null ? "" : value),
  }
  const barLabelPropsVertical = { ...barLabelBase, position: "right" as const }
  const barLabelPropsHorizontal = { ...barLabelBase, position: "top" as const }
  const weeklyGymTotal = useMemo(
    () => weeklyGymShare.reduce((sum, entry) => sum + (entry.visits ?? 0), 0),
    [weeklyGymShare]
  )
  const monthlyGymTotal = useMemo(
    () => monthlyGymShare.reduce((sum, entry) => sum + (entry.visits ?? 0), 0),
    [monthlyGymShare]
  )
  const categoryShareTotal = useMemo(
    () => categoryShare.reduce((sum, entry) => sum + (entry.count ?? 0), 0),
    [categoryShare]
  )
  const supplementShareTotal = useMemo(
    () => supplementShare.reduce((sum, entry) => sum + (entry.count ?? 0), 0),
    [supplementShare]
  )
  const renderCorrelationSummary = (
    summary: {
      total: number
      counts: Record<CorrelationTone, number>
      dominantTone: CorrelationTone | null
      dominantCount: number
    },
    labels: Record<CorrelationTone, string>
  ) => {
    if (summary.total === 0) {
      return (
        <p className="text-xs text-muted-foreground">
          No overlapping datapoints yet in this date range.
        </p>
      )
    }

    return (
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CORRELATION_TONE_ORDER.map((tone) => {
            const count = summary.counts[tone]
            const percent = summary.total > 0 ? Math.round((count / summary.total) * 100) : 0
            return (
              <div key={tone} className="rounded-lg border border-border/60 bg-background/60 px-2.5 py-2">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{labels[tone]}</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{count}</span>
                  <span className="text-[10px] text-muted-foreground">{percent}%</span>
                </div>
                <div className="mt-2 h-1.5 rounded-full" style={{ background: CORRELATION_TONE_META[tone].color }} />
              </div>
            )
          })}
        </div>
        {summary.dominantTone ? (
          <p className="text-xs text-muted-foreground">
            Dominant pattern:{" "}
            <span className="font-medium text-foreground">{labels[summary.dominantTone]}</span>{" "}
            ({summary.dominantCount}/{summary.total} days).
          </p>
        ) : null}
      </div>
    )
  }
  return (
    <main className="min-h-screen bg-background">
      <div className="container mx-auto px-2 sm:px-4 py-4 sm:py-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] space-y-4">
        <PageHeader title="Data" backHref="/" settingsHref={settingsHref} className="mb-1" />

        <DataSurfaceControls
          visibleTabs={visibleTabs}
          activeTab={activeTab}
          onActiveTabChange={setActiveTab}
          rangeDays={rangeDays}
          onRangeChange={setRangeDays}
          onRefresh={handleRefresh}
          isRefreshing={isRefreshing}
          bodyMindSubTabs={BODY_MIND_SUB_TABS}
          bodyMindSubTab={bodyMindSubTab}
          onBodyMindSubTabChange={setBodyMindSubTab}
          snapshotSubTabs={SNAPSHOT_SUB_TABS}
          snapshotSubTab={snapshotSubTab}
          onSnapshotSubTabChange={setSnapshotSubTab}
        />

        {!isLoading && (activeTab === "body_mind" || activeTab === "lifestyle") && (
          <div className="rounded-lg border border-border/60 bg-background/50 px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span className="uppercase tracking-wide">Signal key</span>
              {CORRELATION_TONE_ORDER.map((tone) => (
                <span key={tone} className="inline-flex items-center gap-1.5 rounded-full border border-border/50 px-2 py-0.5">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: CORRELATION_TONE_META[tone].color }} />
                  {CORRELATION_TONE_META[tone].label}
                </span>
              ))}
            </div>
          </div>
        )}

        {isLoading && (
          <Card className="border shadow-sm rounded-lg">
            <CardContent className="p-4 sm:p-6 space-y-3">
              <div className="h-4 w-24 bg-muted rounded animate-pulse" />
              <div className="h-32 bg-muted rounded animate-pulse" />
            </CardContent>
          </Card>
        )}

        {!isLoading && loadError && (
          <Card className="border shadow-sm rounded-lg">
            <CardContent className="p-4 sm:p-6">
              <p className="text-sm text-destructive">{loadError}</p>
            </CardContent>
          </Card>
        )}

        {!isLoading && !loadError && activeTab === "overview" && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {stats.map((stat) => (
                <Card
                  key={stat.label}
                  className={cn(
                    "border shadow-sm rounded-lg bg-gradient-to-br from-background via-background to-fuchsia-500/5",
                    stat.tone === "surplus" && "border-emerald-500/30 bg-emerald-500/5",
                    stat.tone === "deficit" && "border-rose-500/30 bg-rose-500/5"
                  )}
                >
                  <CardContent className="p-4 space-y-1">
                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      {stat.label}
                    </p>
                    <p
                      className={cn(
                        "text-lg font-semibold",
                        stat.tone === "surplus" && "text-emerald-500",
                        stat.tone === "deficit" && "text-rose-500"
                      )}
                    >
                      {stat.value}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="border shadow-sm rounded-lg">
                <CardContent className="p-4 sm:p-6 space-y-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-sm bg-fuchsia-500/70" />
                      <h2 className="text-base font-semibold">Weight trend</h2>
                    </div>
                    <p className="text-sm text-foreground/70">
                      Adaptive window based on weight entries (lb).
                    </p>
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={weightSeriesWithAvg}>
                        <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                        <ReferenceLine
                          x={todayKey}
                          stroke="hsl(var(--muted-foreground))"
                          strokeOpacity={0.22}
                          strokeWidth={8}
                        />
                        <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                        <ChartYAxis
                          tick={axisTick}
                          width={36}
                          domain={([min, max]) => {
                            if (min === undefined || max === undefined) return [0, 1]
                            const pad = Math.max(2, (max - min) * 0.08)
                            return [Math.max(0, min - pad), max + pad]
                          }}
                        />
                        <Tooltip {...tooltipBaseProps}
                          labelFormatter={(value) => formatDateTickWithToday(String(value))}
                        />
                        <Line
                          type="monotone"
                          dataKey="weight"
                          stroke="hsl(var(--magenta))"
                          strokeWidth={2}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="weightAvg7"
                          stroke="hsl(var(--muted-foreground))"
                          strokeWidth={2}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              {calorieTrackingEnabled && (
                <Card className="border shadow-sm rounded-lg">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Calories in vs out</h2>
                      <p className="text-sm text-foreground/70">
                        Adaptive window based on calorie entries.
                      </p>
                    </div>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={calorieSeries}>
                          <defs>
                            <linearGradient id="calIn" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="hsl(var(--magenta))" stopOpacity={0.5} />
                              <stop offset="95%" stopColor="hsl(var(--magenta))" stopOpacity={0} />
                            </linearGradient>
                            <linearGradient id="calOut" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="hsl(var(--muted-foreground))" stopOpacity={0.4} />
                              <stop offset="95%" stopColor="hsl(var(--muted-foreground))" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                          <ReferenceLine
                            x={todayKey}
                            stroke="hsl(var(--muted-foreground))"
                            strokeOpacity={0.22}
                            strokeWidth={8}
                          />
                          <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                          <ChartYAxis
                            tick={axisTick}
                            width={36}
                            domain={([min, max]) => {
                              if (min === undefined || max === undefined) return [0, 1]
                              const pad = Math.max(150, (max - min) * 0.12)
                              return [Math.max(0, min - pad), max + pad]
                            }}
                          />
                          <Tooltip {...tooltipBaseProps}
                            labelFormatter={(value) => formatDateTickWithToday(String(value))}
                          />
                          <Area
                            type="monotone"
                            dataKey="caloriesIn"
                            stroke="hsl(var(--magenta))"
                            fill="url(#calIn)"
                            strokeWidth={2}
                          />
                          <Area
                            type="monotone"
                            dataKey="caloriesOut"
                            stroke="hsl(var(--muted-foreground))"
                            fill="url(#calOut)"
                            strokeWidth={2}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>
              )}

              <Card className="border shadow-sm rounded-lg">
                <CardContent className="p-4 sm:p-6 space-y-4">
                  <div>
                    <h2 className="text-base font-semibold">Sleep + mood</h2>
                    <p className="text-sm text-foreground/70">
                      Dual-axis view of sleep hours and mood score.
                    </p>
                  </div>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={sleepMoodSeries}>
                        <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                        <ReferenceLine
                          x={todayKey}
                          stroke="hsl(var(--muted-foreground))"
                          strokeOpacity={0.22}
                          strokeWidth={8}
                        />
                        <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                        <ChartYAxis
                          yAxisId="left"
                          tick={axisTick}
                          width={36}
                          domain={[4, 10]}
                          ticks={[4, 5, 6, 7, 8, 9, 10]}
                          allowDecimals={false}
                        />
                        <ChartYAxis yAxisId="right" orientation="right" tick={axisTick} width={36} domain={[0, 10]} />
                        <Tooltip {...tooltipBaseProps}
                          labelFormatter={(value) => formatDateTickWithToday(String(value))}
                        />
                        <Line
                          yAxisId="left"
                          type="monotone"
                          dataKey="sleepHours"
                          stroke="hsl(var(--magenta))"
                          strokeWidth={2}
                          dot={false}
                        />
                        <Line
                          yAxisId="right"
                          type="monotone"
                          dataKey="moodScore"
                          stroke={CHART_COLORS.positive}
                          strokeWidth={2}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              {socialMediaTrackingEnabled && (
                <Card className="border shadow-sm rounded-lg">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Social media usage</h2>
                      <p className="text-sm text-foreground/70">
                        Adaptive window based on usage entries.
                      </p>
                    </div>
                    <div className="h-60">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={socialSeries}>
                          <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                          <ReferenceLine
                            x={todayKey}
                            stroke="hsl(var(--muted-foreground))"
                            strokeOpacity={0.22}
                            strokeWidth={8}
                          />
                          <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                          <ChartYAxis tick={axisTick} width={36} domain={[0, 10]} />
                          <Tooltip {...tooltipBaseProps}
                            labelFormatter={(value) => formatDateTickWithToday(String(value))}
                          />
                          <Line
                            type="monotone"
                            dataKey="socialMedia"
                            stroke="hsl(var(--magenta))"
                            strokeWidth={2}
                            dot={false}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>
              )}

              {showVacationDaysChart ? (
                <Card className="border shadow-sm rounded-lg">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Vacation days</h2>
                      <p className="text-sm text-foreground/70">
                        Based on vacation-tagged places or a vacation event.
                      </p>
                    </div>
                    {vacationSeries.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No vacation days in this range yet.</p>
                    ) : (
                      <div className="h-60">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={vacationSeries}>
                            <defs>
                              <linearGradient id="vacationFill" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="hsl(var(--magenta))" stopOpacity={0.5} />
                                <stop offset="95%" stopColor="hsl(var(--magenta))" stopOpacity={0} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                            <ReferenceLine
                              x={todayKey}
                              stroke="hsl(var(--muted-foreground))"
                              strokeOpacity={0.22}
                              strokeWidth={8}
                            />
                            <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                            <ChartYAxis
                              tick={axisTick}
                              width={36}
                              domain={[0, 1]}
                              ticks={[0, 1]}
                              tickFormatter={(value) => (Number(value) === 1 ? "Yes" : "No")}
                            />
                            <Tooltip {...tooltipBaseProps}
                              labelFormatter={(value) => formatDateTickWithToday(String(value))}
                              formatter={(value) => [Number(value) === 1 ? "Yes" : "No", "Vacation"]}
                            />
                            <Area
                              type="stepAfter"
                              dataKey="vacation"
                              stroke="hsl(var(--magenta))"
                              fill="url(#vacationFill)"
                              strokeWidth={2}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ) : null}

              <Card className="border shadow-sm rounded-lg lg:col-span-2">
                <CardContent className="p-4 sm:p-6 space-y-4">
                  <div>
                    <h2 className="text-base font-semibold">Data completeness</h2>
                    <p className="text-sm text-foreground/70">
                      Completion percentage per logged day.
                    </p>
                  </div>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={completionSeries}>
                        <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                        <ReferenceLine
                          x={todayKey}
                          stroke="hsl(var(--muted-foreground))"
                          strokeOpacity={0.22}
                          strokeWidth={8}
                        />
                        <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                        <ChartYAxis tick={axisTick} width={36} domain={[0, 100]} />
                        <Tooltip {...tooltipBaseProps}
                          labelFormatter={(value) => formatDateTickWithToday(String(value))}
                        />
                        <Line type="monotone" dataKey="completion" stroke="hsl(var(--magenta))" strokeWidth={2} dot={{ r: 3 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-3 sm:p-4 space-y-3">
                <div>
                  <h2 className="text-sm font-semibold">Consistency heatmap</h2>
                  <p className="text-xs text-foreground/70">
                    Calendar intensity based on completion percentage.
                  </p>
                </div>
                <div className="grid gap-2 text-xs sm:grid-cols-2">
                  <div className="rounded-md border border-border/60 p-2">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Logged days</p>
                    <p className="text-sm font-semibold">{consistencyStats.loggedDays}</p>
                  </div>
                  <div className="rounded-md border border-border/60 p-2">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Avg completion</p>
                    <p className="text-sm font-semibold">
                      {consistencyStats.avgCompletion !== null ? `${consistencyStats.avgCompletion}%` : "—"}
                    </p>
                  </div>
                  <div className="rounded-md border border-border/60 p-2">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Current streak</p>
                    <p className="text-sm font-semibold">{consistencyStats.currentStreak} days</p>
                  </div>
                  <div className="rounded-md border border-border/60 p-2">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Longest streak</p>
                    <p className="text-sm font-semibold">{consistencyStats.longestStreak} days</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-sm bg-fuchsia-500" />
                    80-100% ({consistencyStats.buckets.high})
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-sm bg-fuchsia-500/70" />
                    60-79% ({consistencyStats.buckets.mid})
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-sm bg-fuchsia-500/40" />
                    30-59% ({consistencyStats.buckets.low})
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-sm bg-fuchsia-500/20" />
                    0-29% ({consistencyStats.buckets.veryLow})
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" />
                    Vacation
                  </span>
                  {consistencyStats.lastLoggedDate && (
                    <span className="text-muted-foreground/70">
                      Last logged {formatDateTick(consistencyStats.lastLoggedDate)}
                    </span>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <div className="grid grid-rows-7 grid-flow-col gap-0.5 min-w-max">
                    {heatmapWeeks.map((week) => (
                      <div key={week.week} className="grid grid-rows-7 gap-0.5">
                        {week.days.map((day, index) => {
                          if (!day) {
                            return <div key={`${week.week}-${index}`} className="h-2.5 w-2.5 rounded-sm bg-muted/20" />
                          }
                          const completion = day.completion ?? 0
                          const tone = day.isVacation
                            ? "bg-sky-400"
                            : !day.hasEntry
                              ? "bg-muted/20"
                              : completion >= 80
                                ? "bg-fuchsia-500"
                                : completion >= 60
                                  ? "bg-fuchsia-500/70"
                                  : completion >= 30
                                    ? "bg-fuchsia-500/40"
                                    : "bg-fuchsia-500/20"
                          return (
                            <div
                              key={day.date}
                              className={cn("h-2.5 w-2.5 rounded-sm", tone)}
                              title={`${day.date} • ${day.isVacation ? "Vacation" : `${Math.round(completion)}%`}`}
                            />
                          )
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </>
        )}

        {!isLoading && !loadError && activeTab === "body_mind" && bodyMindSubTab === "body" && (
          <div className="grid gap-4 lg:grid-cols-2">
            {socialMediaTrackingEnabled && (
              <Card className="border shadow-sm rounded-lg">
                <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-sm bg-fuchsia-500/70" />
                    <h2 className="text-base font-semibold">Weight trend</h2>
                  </div>
                  <p className="text-sm text-foreground/70">
                    Daily weight with 7-day rolling average (lb).
                  </p>
                </div>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={weightSeriesWithAvg}>
                      <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                      <ReferenceLine
                        x={todayKey}
                        stroke="hsl(var(--muted-foreground))"
                        strokeOpacity={0.22}
                        strokeWidth={8}
                      />
                      <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                      <ChartYAxis
                        tick={axisTick}
                        width={36}
                        domain={([min, max]) => {
                          if (min === undefined || max === undefined) return [0, 1]
                          const pad = Math.max(2, (max - min) * 0.08)
                          return [Math.max(0, min - pad), max + pad]
                        }}
                      />
                      <Tooltip {...tooltipBaseProps}
                        labelFormatter={(value) => formatDateTick(String(value))}
                      />
                      <Line
                        type="monotone"
                        dataKey="weight"
                        stroke="hsl(var(--magenta))"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="weightAvg7"
                        stroke="hsl(var(--muted-foreground))"
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                </CardContent>
              </Card>
            )}

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Sleep duration</h2>
                  <p className="text-sm text-foreground/70">
                    Nightly sleep with rolling average (hours).
                  </p>
                </div>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={sleepSeriesWithAvg}>
                      <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                      <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                      <ChartYAxis
                        tick={axisTick}
                        width={36}
                        domain={[4, 10]}
                        ticks={[4, 5, 6, 7, 8, 9, 10]}
                        allowDecimals={false}
                      />
                      <Tooltip {...tooltipBaseProps}
                        labelFormatter={(value) => formatDateTick(String(value))}
                      />
                      <Line
                        type="monotone"
                        dataKey="sleepHours"
                        stroke="hsl(var(--magenta))"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="sleepAvg7"
                        stroke="hsl(var(--muted-foreground))"
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {socialMediaTrackingEnabled && (
              <Card className="border shadow-sm rounded-lg lg:col-span-2">
                <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Sleep window timeline</h2>
                  <p className="text-sm text-foreground/70">
                    Bedtime to wake time by night. Red = outside preferred window.
                  </p>
                </div>
                <div className="h-72">
                  {sleepWindowSeries.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                      No Oura sleep windows in this range.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={sleepWindowSeries} layout="vertical" barCategoryGap={4} barSize={6} margin={{ left: 0, right: 72 }}>
                        <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                        <ChartXAxis
                          type="number"
                          tick={axisTickSmall}
                          domain={[0, sleepTimelineSpan]}
                          ticks={sleepTimelineTicksRelative}
                          tickFormatter={(value) => formatClockTick(Number(value) + sleepTimelineOrigin)}
                          padding={{ left: 0, right: 0 }}
                        />
                        <ChartYAxis
                          type="category"
                          dataKey="date"
                          width={70}
                          tick={axisTickSmall}
                          tickFormatter={formatDateTick}
                        />
                        <ReferenceLine
                          x={PREFERRED_SLEEP_START_MIN - sleepTimelineOrigin}
                          stroke="hsl(var(--muted-foreground))"
                          strokeDasharray="4 4"
                        />
                        <ReferenceLine
                          x={PREFERRED_SLEEP_END_MIN + MINUTES_PER_DAY - sleepTimelineOrigin}
                          stroke="hsl(var(--muted-foreground))"
                          strokeDasharray="4 4"
                        />
                        <Tooltip {...tooltipBaseProps} content={SleepWindowTooltip} />
                        <Bar dataKey="offset" stackId="sleep" fill="transparent" isAnimationActive={false} />
                        <Bar dataKey="duration" stackId="sleep" radius={[2, 2, 2, 2]} isAnimationActive={false}>
                          {sleepWindowSeries.map((entry) => (
                            <Cell
                              key={entry.date}
                              fill={entry.outsideWindow ? CHART_COLORS.negative : CHART_COLORS.positive}
                            />
                          ))}
                        </Bar>
                        {sleepWindowSeries.length > 14 && (
                          <Brush
                            dataKey="date"
                            height={22}
                            stroke="hsl(var(--muted-foreground))"
                            travellerWidth={8}
                            tickFormatter={formatDateTick}
                            fill="hsl(var(--muted))"
                            padding={{ left: 8, right: 36, top: 0, bottom: 0 }}
                          />
                        )}
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
                </CardContent>
              </Card>
            )}

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Sleep duration box plot</h2>
                  <p className="text-sm text-foreground/70">
                    Median and spread of sleep hours by weekday.
                  </p>
                </div>
                <div className="h-60">
                  {sleepDurationBoxPlot.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                      No sleep duration data in this range.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <ScatterChart margin={{ left: 8, right: 8, bottom: 16 }}>
                        <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                        <ChartXAxis
                          type="number"
                          dataKey="dayIndex"
                          tick={axisTickSmall}
                          domain={[-0.5, 6.5]}
                          ticks={[0, 1, 2, 3, 4, 5, 6]}
                          tickFormatter={(value) => WEEKDAY_LABELS[Number(value)] ?? ""}
                        />
                        <ChartYAxis
                          type="number"
                          dataKey="value"
                          tick={axisTickSmall}
                          domain={[3.5, 10.5]}
                          ticks={[4, 5, 6, 7, 8, 9, 10]}
                        />
                        <Tooltip {...tooltipBaseProps} content={BoxPlotTooltip} />
                        <Scatter data={sleepDurationBoxPlot} fill="transparent" stroke="transparent" />
                        <Scatter data={sleepDurationOutliers} fill={CHART_COLORS.negative} />
                        {sleepDurationBoxPlot.map((entry) => (
                          <ReferenceLine
                            key={`${entry.day}-whisker`}
                            segment={[
                              { x: entry.dayIndex, y: entry.min },
                              { x: entry.dayIndex, y: entry.max },
                            ]}
                            stroke="hsl(var(--muted-foreground))"
                            strokeWidth={1.5}
                          />
                        ))}
                        {sleepDurationBoxPlot.map((entry) => (
                          <ReferenceLine
                            key={`${entry.day}-cap-min`}
                            segment={[
                              { x: entry.dayIndex - 0.12, y: entry.min },
                              { x: entry.dayIndex + 0.12, y: entry.min },
                            ]}
                            stroke="hsl(var(--muted-foreground))"
                            strokeWidth={1.5}
                          />
                        ))}
                        {sleepDurationBoxPlot.map((entry) => (
                          <ReferenceLine
                            key={`${entry.day}-cap-max`}
                            segment={[
                              { x: entry.dayIndex - 0.12, y: entry.max },
                              { x: entry.dayIndex + 0.12, y: entry.max },
                            ]}
                            stroke="hsl(var(--muted-foreground))"
                            strokeWidth={1.5}
                          />
                        ))}
                        {sleepDurationBoxPlot.map((entry) => (
                          <ReferenceArea
                            key={`${entry.day}-box`}
                            x1={entry.dayIndex - 0.25}
                            x2={entry.dayIndex + 0.25}
                            y1={entry.q1}
                            y2={entry.q3}
                            fill="hsl(var(--muted))"
                            fillOpacity={0.4}
                            stroke="hsl(var(--magenta))"
                            strokeWidth={1.5}
                          />
                        ))}
                        {sleepDurationBoxPlot.map((entry) => (
                          <ReferenceLine
                            key={`${entry.day}-median`}
                            segment={[
                              { x: entry.dayIndex - 0.25, y: entry.median },
                              { x: entry.dayIndex + 0.25, y: entry.median },
                            ]}
                            stroke="hsl(var(--magenta))"
                            strokeWidth={2}
                          />
                        ))}
                      </ScatterChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Sleep consistency</h2>
                  <p className="text-sm text-foreground/70">
                    Weekly variability in bed and wake times (hours).
                  </p>
                </div>
                <div className="h-60">
                  {sleepConsistencySeries.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                      Not enough sleep timing data yet.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={sleepConsistencySeries}>
                        <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                        <ChartXAxis dataKey="week" tick={axisTickSmall} tickFormatter={formatWeekRangeLabel} />
                        <ChartYAxis tick={axisTickSmall} width={36} domain={[0, "auto"]} />
                        <Tooltip
                          {...tooltipBaseProps}
                          labelFormatter={(value) => formatWeekRangeLabel(String(value))}
                          formatter={(value) =>
                            typeof value === "number" ? [`${value.toFixed(2)} hrs`, "Consistency"] : [value, "Consistency"]
                          }
                        />
                        <Line
                          type="monotone"
                          dataKey="consistencyHours"
                          stroke={CHART_COLORS.info}
                          strokeWidth={2}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Sleep score trend</h2>
                  <p className="text-sm text-foreground/70">
                    Oura sleep score with 7-day rolling average.
                  </p>
                </div>
                <div className="h-60">
                  {ouraSleepScoreSeriesWithAvg.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                      No sleep score data in this range.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={ouraSleepScoreSeriesWithAvg}>
                        <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                        <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                        <ChartYAxis tick={axisTick} width={36} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} />
                        <Tooltip {...tooltipBaseProps}
                          labelFormatter={(value) => formatDateTick(String(value))}
                        />
                        <Line
                          type="monotone"
                          dataKey="ouraSleepScore"
                          stroke={CHART_COLORS.primary}
                          strokeWidth={2}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="sleepScoreAvg7"
                          stroke="hsl(var(--muted-foreground))"
                          strokeWidth={2}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Sleep score vs bedtime</h2>
                  <p className="text-sm text-foreground/70">
                    Preferred-window coverage with outlier bedtime detection.
                  </p>
                </div>
                {sleepScoreBedtimeSeries.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-lg border border-border/60 p-3">
                      <p className="uppercase tracking-wide text-muted-foreground">Median bedtime</p>
                      <p className="mt-1 text-sm font-semibold">
                        {isNumber(sleepScoreBedtimeStats.medianBedtime)
                          ? formatClockTime(Math.round(sleepScoreBedtimeStats.medianBedtime * 60))
                          : "—"}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border/60 p-3">
                      <p className="uppercase tracking-wide text-muted-foreground">Outlier nights</p>
                      <p className="mt-1 text-sm font-semibold">
                        {sleepScoreBedtimeStats.outlierCount}/{sleepScoreBedtimeSeries.length}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border/60 p-3">
                      <p className="uppercase tracking-wide text-muted-foreground">Avg score in-window</p>
                      <p className="mt-1 text-sm font-semibold">
                        {isNumber(sleepScoreBedtimeStats.averageScoreInWindow)
                          ? sleepScoreBedtimeStats.averageScoreInWindow.toFixed(1)
                          : "—"}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border/60 p-3">
                      <p className="uppercase tracking-wide text-muted-foreground">Avg score late-window</p>
                      <p className="mt-1 text-sm font-semibold">
                        {isNumber(sleepScoreBedtimeStats.averageScoreOutsideWindow)
                          ? sleepScoreBedtimeStats.averageScoreOutsideWindow.toFixed(1)
                          : "—"}
                      </p>
                    </div>
                  </div>
                )}
                <div className="h-60">
                  {sleepScoreBedtimeSeries.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                      No bedtime timing data in this range.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <ScatterChart margin={{ left: 8, right: 8, bottom: 16 }}>
                        <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                        <ReferenceArea
                          x1={PREFERRED_SLEEP_START_MIN / 60}
                          x2={(PREFERRED_SLEEP_END_MIN + MINUTES_PER_DAY) / 60}
                          fill="hsl(var(--chart-positive))"
                          fillOpacity={0.07}
                        />
                        <ReferenceLine
                          x={PREFERRED_SLEEP_START_MIN / 60}
                          stroke="hsl(var(--muted-foreground))"
                          strokeDasharray="4 4"
                        />
                        <ReferenceLine
                          x={(PREFERRED_SLEEP_END_MIN + MINUTES_PER_DAY) / 60}
                          stroke="hsl(var(--muted-foreground))"
                          strokeDasharray="4 4"
                        />
                        <ChartXAxis
                          type="number"
                          dataKey="bedtimeHour"
                          tick={axisTickSmall}
                          domain={[sleepTimelineDomain[0] / 60, sleepTimelineDomain[1] / 60]}
                          ticks={sleepTimelineTicks.map((tick) => tick / 60)}
                          tickFormatter={(value) => formatClockTick(Number(value) * 60)}
                        />
                        <ChartYAxis
                          type="number"
                          dataKey="sleepScore"
                          tick={axisTickSmall}
                          domain={[0, 100]}
                          ticks={[0, 25, 50, 75, 100]}
                        />
                        <Tooltip
                          {...tooltipBaseProps}
                          content={SleepScoreBedtimeTooltip}
                        />
                        <Scatter data={sleepScoreBedtimeSeries}>
                          {sleepScoreBedtimeSeries.map((point, index) => (
                            <Cell key={`${point.date}-${index}`} fill={point.color} />
                          ))}
                        </Scatter>
                      </ScatterChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Activity score trend</h2>
                  <p className="text-sm text-foreground/70">
                    Oura activity score with 7-day rolling average.
                  </p>
                </div>
                <div className="h-60">
                  {ouraActivitySeriesWithAvg.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                      No activity score data in this range.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={ouraActivitySeriesWithAvg}>
                        <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                        <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                        <ChartYAxis tick={axisTick} width={36} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} />
                        <Tooltip {...tooltipBaseProps}
                          labelFormatter={(value) => formatDateTick(String(value))}
                        />
                        <Line
                          type="monotone"
                          dataKey="ouraActivityScore"
                          stroke={CHART_COLORS.info}
                          strokeWidth={2}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="activityAvg7"
                          stroke="hsl(var(--muted-foreground))"
                          strokeWidth={2}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Activity vs sleep score</h2>
                  <p className="text-sm text-foreground/70">
                    Do higher activity scores improve sleep?
                  </p>
                </div>
                <div className="h-60">
                  {activityVsSleepScore.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                      Need both activity and sleep scores.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <ScatterChart margin={{ left: 8, right: 8, bottom: 16 }}>
                        <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                        <ChartXAxis
                          type="number"
                          dataKey="sleepScore"
                          tick={axisTickSmall}
                          domain={[0, 100]}
                          ticks={[0, 25, 50, 75, 100]}
                        />
                        <ChartYAxis
                          type="number"
                          dataKey="activity"
                          tick={axisTickSmall}
                          domain={[0, 100]}
                          ticks={[0, 25, 50, 75, 100]}
                        />
                        <Tooltip {...tooltipBaseProps} />
                        <Scatter data={activityVsSleepScore} fill={CHART_COLORS.primary} />
                      </ScatterChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm rounded-lg lg:col-span-2">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Steps by week</h2>
                  <p className="text-sm text-foreground/70">
                    Daily steps stacked with weekly total overlay and healthy-range guidance.
                  </p>
                </div>
                <div className="h-72">
                  {stepsWeeklySeries.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                      No steps data in this range.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={stepsWeeklySeries}>
                        <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                        <ChartXAxis dataKey="week" tick={axisTickSmall} tickFormatter={formatWeekRangeLabel} />
                        <ChartYAxis tick={axisTickSmall} width={36} domain={[0, weeklyStepsYAxisMax]} />
                        <ReferenceArea
                          y1={WEEKLY_STEPS_GUIDANCE.min}
                          y2={WEEKLY_STEPS_GUIDANCE.max}
                          fill={CHART_COLORS.positive}
                          fillOpacity={0.08}
                          strokeOpacity={0}
                        />
                        <ReferenceLine
                          y={WEEKLY_STEPS_GUIDANCE.target}
                          stroke={CHART_COLORS.positive}
                          strokeOpacity={0.55}
                          strokeDasharray="4 4"
                        />
                        <Tooltip
                          {...tooltipBaseProps}
                          labelFormatter={(value) => formatWeekRangeLabel(String(value))}
                          formatter={(value, name) => {
                            const formatted =
                              typeof value === "number" ? value.toLocaleString() : value
                            return [formatted, formatLegendLabel(String(name))]
                          }}
                        />
                        <Legend {...legendBaseProps} formatter={formatLegendLabel} />
                        {WEEKDAY_KEYS.map((key, index) => (
                          <Bar
                            key={key}
                            dataKey={key}
                            stackId="steps"
                            fill={CATEGORICAL_COLORS[index] ?? CHART_COLORS.primary}
                          />
                        ))}
                        <Line
                          type="monotone"
                          dataKey="total"
                          stroke="hsl(var(--magenta))"
                          strokeWidth={2}
                          dot={false}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Weekly weight change</h2>
                  <p className="text-sm text-foreground/70">
                    Net change each week.
                  </p>
                </div>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weightChangeByWeek}>
                      <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                      <ChartXAxis dataKey="period" tick={axisTick} tickFormatter={formatWeekRangeLabel} />
                      <ChartYAxis tick={axisTick} width={36} />
                      <ReferenceLine y={0} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
                      <Tooltip {...tooltipBaseProps}
                        labelFormatter={(value) => formatWeekRangeLabel(String(value))}
                      />
                      <Bar dataKey="change" radius={[6, 6, 6, 6]}>
                        {weightChangeByWeek.map((entry) => (
                          <Cell
                            key={entry.period}
                            fill={(entry.change ?? 0) >= 0 ? CHART_COLORS.positive : CHART_COLORS.negative}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Monthly weight change</h2>
                  <p className="text-sm text-foreground/70">
                    Net change each month.
                  </p>
                </div>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weightChangeByMonth}>
                      <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                      <ChartXAxis dataKey="period" tick={axisTick} tickFormatter={formatDateTick} />
                      <ChartYAxis tick={axisTick} width={36} />
                      <ReferenceLine y={0} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
                      <Tooltip {...tooltipBaseProps}
                        labelFormatter={(value) => formatDateTick(String(value))}
                      />
                      <Bar dataKey="change" radius={[6, 6, 6, 6]}>
                        {weightChangeByMonth.map((entry) => (
                          <Cell
                            key={entry.period}
                            fill={(entry.change ?? 0) >= 0 ? CHART_COLORS.positive : CHART_COLORS.negative}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {calorieTrackingEnabled && (
              <Card className="border shadow-sm rounded-lg">
                <CardContent className="p-4 sm:p-6 space-y-4">
                  <div>
                    <h2 className="text-base font-semibold">Protein intake</h2>
                    <p className="text-sm text-foreground/70">
                      Daily grams with 7-day rolling average.
                    </p>
                  </div>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={proteinSeriesWithAvg}>
                        <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                        <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                        <ChartYAxis tick={axisTick} width={36} />
                        <Tooltip {...tooltipBaseProps}
                          labelFormatter={(value) => formatDateTick(String(value))}
                        />
                        <Line type="monotone" dataKey="protein" stroke="hsl(var(--magenta))" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="proteinAvg7" stroke="hsl(var(--muted-foreground))" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            )}

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Supplements breakdown</h2>
                  <p className="text-sm text-foreground/70">
                    Most frequent supplements in this range.
                  </p>
                </div>
                <div className="h-60">
                  {supplementCounts.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                      No supplements logged in this range.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart margin={{ bottom: 24 }}>
                        <Tooltip {...tooltipBaseProps} />
                        <Legend {...legendBaseProps} />
                        <Pie
                          data={supplementShare}
                          dataKey="count"
                          nameKey="name"
                          innerRadius={60}
                          outerRadius={90}
                          paddingAngle={4}
                        >
                          <Label content={makeCenterLabel(String(supplementShareTotal), "takes")} />
                          {supplementShare.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>

            {calorieTrackingEnabled && (
              <Card className="border shadow-sm rounded-lg lg:col-span-2">
                <CardContent className="p-4 sm:p-6 space-y-4">
                  <div>
                    <h2 className="text-base font-semibold">Calories in vs out</h2>
                    <p className="text-sm text-foreground/70">
                      Intake and burn over this range.
                    </p>
                  </div>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={calorieSeries}>
                        <defs>
                          <linearGradient id="bodyCalIn" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="hsl(var(--magenta))" stopOpacity={0.5} />
                            <stop offset="95%" stopColor="hsl(var(--magenta))" stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="bodyCalOut" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="hsl(var(--muted-foreground))" stopOpacity={0.4} />
                            <stop offset="95%" stopColor="hsl(var(--muted-foreground))" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                        <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                        <YAxis
                          tick={axisTick}
                          width={36}
                          domain={([min, max]) => {
                            if (min === undefined || max === undefined) return [0, 1]
                            const pad = Math.max(150, (max - min) * 0.12)
                            return [Math.max(0, min - pad), max + pad]
                          }}
                        />
                        <Tooltip {...tooltipBaseProps}
                          labelFormatter={(value) => formatDateTick(String(value))}
                        />
                        <Area type="monotone" dataKey="caloriesIn" stroke="hsl(var(--magenta))" fill="url(#bodyCalIn)" strokeWidth={2} />
                        <Area type="monotone" dataKey="caloriesOut" stroke="hsl(var(--muted-foreground))" fill="url(#bodyCalOut)" strokeWidth={2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            )}

            {calorieTrackingEnabled && (
              <Card className="border shadow-sm rounded-lg lg:col-span-2">
                <CardContent className="p-4 sm:p-6 space-y-4">
                  <div>
                    <h2 className="text-base font-semibold">Calorie delta</h2>
                    <p className="text-sm text-foreground/70">
                      Daily surplus or deficit (kcal).
                    </p>
                  </div>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={calorieDeltaSplitSeries}>
                        <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                        <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                        <ChartYAxis
                          tick={axisTick}
                          width={36}
                          domain={[-500, 600]}
                          ticks={[-500, -250, 0, 250, 500, 600]}
                          allowDecimals={false}
                        />
                        <ReferenceLine y={0} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
                        <Tooltip {...tooltipBaseProps}
                          labelFormatter={(value) => formatDateTick(String(value))}
                        />
                        <Line type="monotone" dataKey="deltaPositive" stroke={CHART_COLORS.positive} strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="deltaNegative" stroke={CHART_COLORS.negative} strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            )}

            {hasSupplementSpotlightAnalytics && (
            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Supplement streaks</h2>
                  <p className="text-sm text-foreground/70">
                    {showMinoxidilAnalytics
                      ? `Any logged dose keeps the streak for ${minoxidilLabel}.`
                      : "Current and longest streaks for your active supplement spotlights."}
                  </p>
                  {showCreatineAnalytics && !creatineStats.takenToday && (
                    <p className="text-xs text-amber-400">* {creatineLabel} not logged today.</p>
                  )}
                  {showMinoxidilAnalytics && !minoxidilStats.takenToday && (
                    <p className="text-xs text-amber-400">* {minoxidilLabel} not logged today.</p>
                  )}
                </div>
                <div className="space-y-3">
                  {showCreatineAnalytics && (
                  <div className="rounded-lg border border-border/60 p-4 space-y-2">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">{creatineLabel}</p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <p className="text-xs text-muted-foreground">Current</p>
                        <p className="text-xl font-semibold">{creatineStats.currentStreak} days</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Longest</p>
                        <p className="text-xl font-semibold">{creatineStats.longestStreak} days</p>
                      </div>
                    </div>
                  </div>
                  )}
                  {showMinoxidilAnalytics && (
                  <div className="rounded-lg border border-border/60 p-4 space-y-2">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">{minoxidilLabel}</p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <p className="text-xs text-muted-foreground">Current</p>
                        <p className="text-xl font-semibold">{minoxidilStats.currentStreak} days</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">Longest</p>
                        <p className="text-xl font-semibold">{minoxidilStats.longestStreak} days</p>
                      </div>
                    </div>
                  </div>
                  )}
                </div>
              </CardContent>
            </Card>
            )}

            {hasSupplementSpotlightAnalytics && (
            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Supplement consistency</h2>
                  <p className="text-sm text-foreground/70">
                    {showMinoxidilAnalytics
                      ? `${minoxidilLabel} scores 100% when all scheduled doses are logged and partial credit when only part of the schedule is completed.`
                      : "Consistency across the selected range."}
                  </p>
                </div>
                <div className={cn("grid gap-3", showCreatineAnalytics && showMinoxidilAnalytics ? "sm:grid-cols-2" : "sm:grid-cols-1")}>
                  {showCreatineAnalytics && (
                  <div className="rounded-lg border border-border/60 p-4 space-y-2">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">{creatineLabel}</p>
                    <p className={cn("text-2xl font-semibold", creatineConsistencyClass)}>
                      {creatineConsistencyPercent !== null ? `${creatineConsistencyPercent}%` : "—"}
                    </p>
                    <p className="text-xs text-muted-foreground">{creatineConsistencyLabel}</p>
                    <p className="text-xs text-muted-foreground">
                      Avg {creatineStats.avgAmount !== null ? `${creatineStats.avgAmount.toFixed(1)}${creatineDefinition?.unit ?? ""}` : "—"}
                    </p>
                  </div>
                  )}
                  {showMinoxidilAnalytics && (
                  <div className="rounded-lg border border-border/60 p-4 space-y-2">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">{minoxidilLabel}</p>
                    <p className={cn("text-2xl font-semibold", minoxidilConsistencyClass)}>
                      {minoxidilStats.consistencyPercent !== null ? `${minoxidilStats.consistencyPercent}%` : "—"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Full doses {minoxidilStats.fullDoseDays}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      One dose {minoxidilStats.partialDoseDays}
                    </p>
                  </div>
                  )}
                </div>
              </CardContent>
            </Card>
            )}

            {showCreatineAnalytics && (
            <Card className="border shadow-sm rounded-lg lg:col-span-2">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">{creatineLabel} consistency heatmap</h2>
                  <p className="text-sm text-foreground/70">
                    Daily {creatineLabel.toLowerCase()} taken across the range.
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-lg border border-border/60 p-3 text-sm">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Taken days</p>
                    <p className="text-lg font-semibold">
                      {creatineStats.totalDays > 0
                        ? `${creatineStats.daysTaken} of ${creatineStats.totalDays}`
                        : "—"}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/60 p-3 text-sm">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Current streak</p>
                    <p className="text-lg font-semibold">{creatineStats.currentStreak} days</p>
                  </div>
                  <div className="rounded-lg border border-border/60 p-3 text-sm">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Longest streak</p>
                    <p className="text-lg font-semibold">{creatineStats.longestStreak} days</p>
                  </div>
                  <div className="rounded-lg border border-border/60 p-3 text-sm">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Last taken</p>
                    <p className="text-lg font-semibold">
                      {creatineStats.lastTakenDate ? formatDateTick(creatineStats.lastTakenDate) : "—"}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/80" />
                    Taken
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-sm bg-muted/30" />
                    Not taken
                  </span>
                  <span className="text-muted-foreground/70">
                    Streaks exclude today.
                  </span>
                </div>
                {creatineHeatmapWeeks.length === 0 ? (
                  <div className="text-sm text-muted-foreground">
                    No {creatineLabel.toLowerCase()} entries logged in this range.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <div className="grid grid-rows-7 grid-flow-col gap-0.5 min-w-max">
                      {creatineHeatmapWeeks.map((week) => (
                        <div key={week.week} className="grid grid-rows-7 gap-0.5">
                          {week.days.map((day, index) => {
                            if (!day) {
                              return <div key={`${week.week}-${index}`} className="h-2.5 w-2.5 rounded-sm bg-muted/20" />
                            }
                            return (
                              <div
                                key={day.date}
                                className={cn(
                                  "h-2.5 w-2.5 rounded-sm",
                                  day.taken ? "bg-emerald-500/80" : "bg-muted/30"
                                )}
                                title={`${day.date} • ${day.taken ? "Taken" : "Not taken"}`}
                              />
                            )
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
            )}
          </div>
        )}

        {!isLoading && !loadError && activeTab === "body_mind" && bodyMindSubTab === "mind" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Mood score</h2>
                  <p className="text-sm text-foreground/70">
                    Adaptive window based on mood entries.
                  </p>
                </div>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={moodSeries}>
                      <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                      <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                      <ChartYAxis tick={axisTick} width={36} domain={[0, 10]} />
                      <Tooltip {...tooltipBaseProps}
                        labelFormatter={(value) => formatDateTick(String(value))}
                      />
                      <Line
                        type="monotone"
                        dataKey="moodScore"
                        stroke="hsl(var(--magenta))"
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Mood composite contract</h2>
                  <p className="text-sm text-foreground/70">
                    Weighted score inputs, fallback behavior, and confidence coverage.
                  </p>
                </div>
                {!moodCompositeBreakdown || moodCompositeBreakdown.scoredDays === 0 ? (
                  <div className="text-sm text-muted-foreground">
                    Not enough mood inputs to score this range.
                  </div>
                ) : (
                  <>
                    <div className="grid gap-3 grid-cols-3 text-sm">
                      <div className="rounded-lg border border-border/60 p-3">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Scored days</p>
                        <p className="text-lg font-semibold">
                          {moodCompositeBreakdown.scoredDays}/{moodCompositeBreakdown.totalDays}
                        </p>
                      </div>
                      <div className="rounded-lg border border-border/60 p-3">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Average score</p>
                        <p className="text-lg font-semibold">
                          {moodCompositeBreakdown.averageScore?.toFixed(1) ?? "—"}
                        </p>
                      </div>
                      <div className="rounded-lg border border-border/60 p-3">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Confidence</p>
                        <p className="text-lg font-semibold">
                          {Math.round(moodCompositeBreakdown.averageConfidence * 100)}%
                        </p>
                      </div>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Bands: good {MOOD_COMPOSITE_BAND_THRESHOLDS.goodMin}+ • neutral{" "}
                      {MOOD_COMPOSITE_BAND_THRESHOLDS.neutralMin}–{(MOOD_COMPOSITE_BAND_THRESHOLDS.goodMin - 0.1).toFixed(1)} • poor
                      {" <"}{MOOD_COMPOSITE_BAND_THRESHOLDS.neutralMin}
                    </div>
                    <div className="space-y-3">
                      {moodCompositeBreakdown.components.map((component) => (
                        <div key={component.key} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-3">
                            <p className="text-sm text-foreground">{component.label}</p>
                            <p className="text-xs text-muted-foreground">
                              w{component.weight.toFixed(2)} • {component.coverage}% coverage
                            </p>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-fuchsia-400"
                              style={{
                                width: `${Math.max(
                                  6,
                                  Math.min(100, component.average !== null ? Math.round((component.average / 10) * 100) : 6)
                                )}%`,
                              }}
                            />
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            Avg: {component.average !== null ? component.average.toFixed(1) : "—"} • {component.fallback}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="rounded-md border border-emerald-500/35 bg-emerald-500/12 px-2 py-1 text-emerald-200">
                        Good {moodCompositeBreakdown.bandCounts.good}
                      </span>
                      <span className="rounded-md border border-amber-500/35 bg-amber-500/12 px-2 py-1 text-amber-200">
                        Neutral {moodCompositeBreakdown.bandCounts.neutral}
                      </span>
                      <span className="rounded-md border border-rose-500/35 bg-rose-500/12 px-2 py-1 text-rose-200">
                        Poor {moodCompositeBreakdown.bandCounts.poor}
                      </span>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            {socialMediaTrackingEnabled && (
              <Card className="border shadow-sm rounded-lg">
                <CardContent className="p-4 sm:p-6 space-y-4">
                  <div>
                    <h2 className="text-base font-semibold">Social media usage</h2>
                    <p className="text-sm text-foreground/70">
                      Daily 0-10 usage score.
                    </p>
                  </div>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={socialSeries}>
                        <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                        <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                        <ChartYAxis tick={axisTick} width={36} domain={[0, 10]} />
                        <Tooltip {...tooltipBaseProps}
                          labelFormatter={(value) => formatDateTick(String(value))}
                        />
                        <Line type="monotone" dataKey="socialMedia" stroke="hsl(var(--magenta))" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            )}

            <Card className="border shadow-sm rounded-lg lg:col-span-2">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Mood mix</h2>
                  <p className="text-sm text-muted-foreground">
                    Daily counts of happy, neutral, and negative tags.
                  </p>
                </div>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={moodCategorySeries} stackOffset="expand">
                      <defs>
                        <linearGradient id="happyFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={CHART_COLORS.positive} stopOpacity={0.4} />
                          <stop offset="95%" stopColor={CHART_COLORS.positive} stopOpacity={0.05} />
                        </linearGradient>
                        <linearGradient id="neutralFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={CHART_COLORS.neutral} stopOpacity={0.35} />
                          <stop offset="95%" stopColor={CHART_COLORS.neutral} stopOpacity={0.05} />
                        </linearGradient>
                        <linearGradient id="badFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={CHART_COLORS.negative} stopOpacity={0.4} />
                          <stop offset="95%" stopColor={CHART_COLORS.negative} stopOpacity={0.05} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                      <ReferenceLine
                        x={todayKey}
                        stroke="hsl(var(--muted-foreground))"
                        strokeOpacity={0.22}
                        strokeWidth={8}
                      />
                      <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                      <ChartYAxis tick={axisTick} width={36} />
                      <Tooltip {...tooltipBaseProps}
                        labelFormatter={(value) => formatDateTick(String(value))}
                      />
                      <Area type="monotone" dataKey="happy" stackId="1" stroke={CHART_COLORS.positive} fill="url(#happyFill)" />
                      <Area type="monotone" dataKey="neutral" stackId="1" stroke={CHART_COLORS.neutral} fill="url(#neutralFill)" />
                      <Area type="monotone" dataKey="bad" stackId="1" stroke={CHART_COLORS.negative} fill="url(#badFill)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Top positive moods</h2>
                  <p className="text-sm text-muted-foreground">
                    Most frequent positive tags in this range.
                  </p>
                </div>
                <div className="h-60">
                  {positiveMoodCounts.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                      No positive moods logged in this range.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={positiveMoodCounts} layout="vertical">
                        <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                        <ChartXAxis type="number" tick={axisTick} allowDecimals={false} />
                        <ChartYAxis dataKey="tag" type="category" width={100} tick={axisTick} />
                        <Tooltip {...tooltipBaseProps} />
                        <Bar dataKey="count" fill={CHART_COLORS.positive} radius={[6, 6, 6, 6]}>
                          <LabelList dataKey="count" {...barLabelPropsVertical} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Top neutral moods</h2>
                  <p className="text-sm text-muted-foreground">
                    Most frequent neutral tags in this range.
                  </p>
                </div>
                <div className="h-60">
                  {neutralMoodCounts.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                      No neutral moods logged in this range.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={neutralMoodCounts} layout="vertical">
                        <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                        <ChartXAxis type="number" tick={axisTick} allowDecimals={false} />
                        <ChartYAxis dataKey="tag" type="category" width={100} tick={axisTick} />
                        <Tooltip {...tooltipBaseProps} />
                        <Bar dataKey="count" fill={CHART_COLORS.neutral} radius={[6, 6, 6, 6]}>
                          <LabelList dataKey="count" {...barLabelPropsVertical} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Top negative moods</h2>
                  <p className="text-sm text-muted-foreground">
                    Most frequent negative tags in this range.
                  </p>
                </div>
                <div className="h-60">
                  {negativeMoodCounts.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                      No negative moods logged in this range.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={negativeMoodCounts} layout="vertical">
                        <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                        <ChartXAxis type="number" tick={axisTick} allowDecimals={false} />
                        <ChartYAxis dataKey="tag" type="category" width={100} tick={axisTick} />
                        <Tooltip {...tooltipBaseProps} />
                        <Bar dataKey="count" fill={CHART_COLORS.negative} radius={[6, 6, 6, 6]}>
                          <LabelList dataKey="count" {...barLabelPropsVertical} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Top thoughts</h2>
                  <p className="text-sm text-foreground/70">
                    Most frequently repeated thoughts.
                  </p>
                </div>
                <div className="h-60">
                  {topThoughts.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                      No thoughts logged in this range.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={topThoughts} layout="vertical">
                        <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                        <ChartXAxis type="number" tick={axisTick} allowDecimals={false} />
                        <ChartYAxis dataKey="thought" type="category" width={200} tick={axisTick} />
                        <Tooltip {...tooltipBaseProps} />
                        <Bar dataKey="count" fill={CHART_COLORS.primary} radius={[6, 6, 6, 6]}>
                          <LabelList dataKey="count" {...barLabelPropsVertical} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Top thought share</h2>
                  <p className="text-sm text-foreground/70">
                    How dominant your top 3 thoughts are.
                  </p>
                </div>
                <div className="h-60">
                  {thoughtSummary.total === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                      No thoughts logged in this range.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart margin={{ bottom: 24 }}>
                        <Tooltip {...tooltipBaseProps} />
                        <Legend {...legendBaseProps} />
                        <Pie
                          data={thoughtShare}
                          dataKey="count"
                          nameKey="label"
                          innerRadius={60}
                          outerRadius={90}
                          paddingAngle={4}
                        >
                          <Label content={makeCenterLabel(String(thoughtSummary.total), "thoughts")} />
                          {thoughtShare.map((entry) => (
                            <Cell key={entry.label} fill={entry.color} />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Thought + mood correlation</h2>
                  <p className="text-sm text-foreground/70">
                    Avg mood on days each top thought shows up.
                  </p>
                </div>
                {thoughtMoodCorrelation.length === 0 ? (
                  <div className="text-sm text-muted-foreground">
                    No thought and mood overlap yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {thoughtMoodCorrelation.map((item, index) => (
                      <div key={`${item.thought}-${index}`} className="flex items-start gap-3">
                        <div className="mt-1 h-2 w-2 rounded-full bg-fuchsia-400" />
                        <div className="flex-1">
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-sm text-foreground truncate">{item.thought}</span>
                            <span className="text-xs text-muted-foreground">
                              {item.avgMood !== null ? `Mood avg ${item.avgMood.toFixed(1)}` : "Mood avg —"}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {item.count} mentions
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border shadow-sm rounded-lg lg:col-span-2">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Mood vs recovery</h2>
                  <p className="text-sm text-foreground/70">
                    How mood tracks sleep duration, readiness, and activity.
                  </p>
                </div>
                {renderCorrelationSummary(moodVsSleepSummary, {
                  positive: "High mood + high sleep",
                  neutral: "High mood + low sleep",
                  info: "Low mood + high sleep",
                  negative: "Low mood + low sleep",
                })}
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-border/60 p-3 space-y-2">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Sleep duration</p>
                    <div className="h-40">
                      {moodVsSleep.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                          No overlap yet.
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <ScatterChart margin={{ left: 8, right: 8, bottom: 8 }}>
                            <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                            <ChartXAxis
                              type="number"
                              dataKey="sleep"
                              tick={axisTickSmall}
                              domain={[3.5, 10.5]}
                              ticks={[4, 5, 6, 7, 8, 9, 10]}
                            />
                            <ChartYAxis
                              type="number"
                              dataKey="mood"
                              tick={axisTickSmall}
                              domain={[-0.5, 10.5]}
                              ticks={[0, 2, 4, 6, 8, 10]}
                            />
                            <Tooltip {...tooltipBaseProps} />
                            <Scatter data={moodVsSleep}>
                              {moodVsSleep.map((point, index) => (
                                <Cell key={`${point.sleep}-${point.mood}-${index}`} fill={point.color} />
                              ))}
                            </Scatter>
                          </ScatterChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border/60 p-3 space-y-2">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Readiness</p>
                    <div className="h-40">
                      {moodVsReadiness.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                          No Oura readiness yet.
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <ScatterChart margin={{ left: 8, right: 8, bottom: 8 }}>
                            <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                            <ChartXAxis
                              type="number"
                              dataKey="readiness"
                              tick={axisTickSmall}
                              domain={[0, 100]}
                              ticks={[0, 25, 50, 75, 100]}
                            />
                            <ChartYAxis
                              type="number"
                              dataKey="mood"
                              tick={axisTickSmall}
                              domain={[-0.5, 10.5]}
                              ticks={[0, 2, 4, 6, 8, 10]}
                            />
                            <Tooltip {...tooltipBaseProps} />
                            <Scatter data={moodVsReadiness} fill={CHART_COLORS.info} />
                          </ScatterChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border/60 p-3 space-y-2">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Activity</p>
                    <div className="h-40">
                      {moodVsActivity.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                          No Oura activity yet.
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <ScatterChart margin={{ left: 8, right: 8, bottom: 8 }}>
                            <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                            <ChartXAxis
                              type="number"
                              dataKey="activity"
                              tick={axisTickSmall}
                              domain={[0, 100]}
                              ticks={[0, 25, 50, 75, 100]}
                            />
                            <ChartYAxis
                              type="number"
                              dataKey="mood"
                              tick={axisTickSmall}
                              domain={[-0.5, 10.5]}
                              ticks={[0, 2, 4, 6, 8, 10]}
                            />
                            <Tooltip {...tooltipBaseProps} />
                            <Scatter data={moodVsActivity} fill={CHART_COLORS.primary} />
                          </ScatterChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm rounded-lg lg:col-span-2">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Social media vs Oura recovery</h2>
                  <p className="text-sm text-foreground/70">
                    Compare daily usage with sleep score and readiness.
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-border/60 p-3 space-y-2">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Sleep score</p>
                    <div className="h-40">
                      {socialVsSleepScore.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                          No overlap yet.
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <ScatterChart margin={{ left: 8, right: 8, bottom: 8 }}>
                            <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                            <ChartXAxis
                              type="number"
                              dataKey="sleepScore"
                              tick={axisTickSmall}
                              domain={[0, 100]}
                              ticks={[0, 25, 50, 75, 100]}
                            />
                            <ChartYAxis
                              type="number"
                              dataKey="social"
                              tick={axisTickSmall}
                              domain={[-0.5, 10.5]}
                              ticks={[0, 2, 4, 6, 8, 10]}
                            />
                            <Tooltip {...tooltipBaseProps} />
                            <Scatter data={socialVsSleepScore} fill={CHART_COLORS.primary} />
                            {socialVsSleepScoreTrend.length > 1 && (
                              <Scatter
                                data={socialVsSleepScoreTrend.map((point) => ({
                                  sleepScore: point.x,
                                  social: point.y,
                                }))}
                                line={{ stroke: CHART_COLORS.info, strokeWidth: 2 }}
                                shape={() => null}
                              />
                            )}
                          </ScatterChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border/60 p-3 space-y-2">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Readiness</p>
                    <div className="h-40">
                      {socialVsReadiness.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                          No overlap yet.
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <ScatterChart margin={{ left: 8, right: 8, bottom: 8 }}>
                            <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                            <ChartXAxis
                              type="number"
                              dataKey="readiness"
                              tick={axisTickSmall}
                              domain={[0, 100]}
                              ticks={[0, 25, 50, 75, 100]}
                            />
                            <ChartYAxis
                              type="number"
                              dataKey="social"
                              tick={axisTickSmall}
                              domain={[-0.5, 10.5]}
                              ticks={[0, 2, 4, 6, 8, 10]}
                            />
                            <Tooltip {...tooltipBaseProps} />
                            <Scatter data={socialVsReadiness} fill={CHART_COLORS.neutral} />
                            {socialVsReadinessTrend.length > 1 && (
                              <Scatter
                                data={socialVsReadinessTrend.map((point) => ({
                                  readiness: point.x,
                                  social: point.y,
                                }))}
                                line={{ stroke: CHART_COLORS.info, strokeWidth: 2 }}
                                shape={() => null}
                              />
                            )}
                          </ScatterChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Mood vs social usage</h2>
                  <p className="text-sm text-foreground/70">
                    Guided split first, raw scatter available on demand.
                  </p>
                </div>
                {renderCorrelationSummary(moodVsSocialSummary, {
                  positive: "High mood + low usage",
                  neutral: "High mood + high usage",
                  info: "Low mood + low usage",
                  negative: "Low mood + high usage",
                })}
                <details className="rounded-lg border border-border/60 bg-background/40 p-2.5">
                  <summary className="cursor-pointer select-none text-xs text-muted-foreground">
                    Show raw scatter plot
                  </summary>
                  <div className="mt-3 h-56 sm:h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <ScatterChart margin={{ bottom: 20, left: 8, right: 8 }}>
                        <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                        <ReferenceLine x={6} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
                        <ReferenceLine y={6} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
                        <ChartXAxis
                          type="number"
                          dataKey="social"
                          name="Social"
                          tick={axisTick}
                          domain={[-0.5, 10.5]}
                          ticks={[0, 2, 4, 6, 8, 10]}
                          label={{ value: "Social usage (0-10)", position: "insideBottom", offset: -6, ...axisLabel }}
                        />
                        <ChartYAxis
                          type="number"
                          dataKey="mood"
                          name="Mood"
                          tick={axisTick}
                          domain={[-0.5, 10.5]}
                          ticks={[0, 2, 4, 6, 8, 10]}
                          label={{ value: "Mood (0-10)", angle: -90, position: "insideLeft", ...axisLabel }}
                        />
                        <Tooltip {...tooltipBaseProps} />
                        <Scatter data={moodVsSocial}>
                          {moodVsSocial.map((point, index) => (
                            <Cell key={`${point.social}-${point.mood}-${index}`} fill={point.color} />
                          ))}
                        </Scatter>
                      </ScatterChart>
                    </ResponsiveContainer>
                  </div>
                </details>
              </CardContent>
            </Card>

            {calorieTrackingEnabled && (
              <Card className="border shadow-sm rounded-lg">
                <CardContent className="p-4 sm:p-6 space-y-4">
                  <div>
                    <h2 className="text-base font-semibold">Mood vs calorie delta</h2>
                    <p className="text-sm text-foreground/70">
                      Guided split first, raw scatter available on demand.
                    </p>
                  </div>
                  {renderCorrelationSummary(moodVsCaloriesSummary, {
                    positive: "High mood + surplus",
                    neutral: "High mood + deficit",
                    info: "Low mood + surplus",
                    negative: "Low mood + deficit",
                  })}
                  <details className="rounded-lg border border-border/60 bg-background/40 p-2.5">
                    <summary className="cursor-pointer select-none text-xs text-muted-foreground">
                      Show raw scatter plot
                    </summary>
                    <div className="mt-3 h-56 sm:h-72">
                      <ResponsiveContainer width="100%" height="100%">
                        <ScatterChart margin={{ bottom: 20, left: 8, right: 8 }}>
                          <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                          <ReferenceLine x={0} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
                          <ReferenceLine y={6} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
                          <ChartXAxis
                            type="number"
                            dataKey="delta"
                            name="Delta"
                            tick={axisTick}
                            domain={[-520, 620]}
                            ticks={[-500, -250, 0, 250, 500, 600]}
                            label={{ value: "Calorie delta (kcal)", position: "insideBottom", offset: -6, ...axisLabel }}
                          />
                          <ChartYAxis
                            type="number"
                            dataKey="mood"
                            name="Mood"
                            tick={axisTick}
                            domain={[-0.5, 10.5]}
                            ticks={[0, 2, 4, 6, 8, 10]}
                            label={{ value: "Mood (0-10)", angle: -90, position: "insideLeft", ...axisLabel }}
                          />
                          <Tooltip {...tooltipBaseProps} />
                          <Scatter data={moodVsCalories}>
                            {moodVsCalories.map((point, index) => (
                              <Cell key={`${point.delta}-${point.mood}-${index}`} fill={point.color} />
                            ))}
                          </Scatter>
                        </ScatterChart>
                      </ResponsiveContainer>
                    </div>
                  </details>
                </CardContent>
              </Card>
            )}

            {viceModeEnabled && (
              <>
                <Card className="border shadow-sm rounded-lg">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Mood vs weed usage</h2>
                      <p className="text-sm text-foreground/70">
                        Guided split first, raw scatter available on demand.
                      </p>
                    </div>
                    {renderCorrelationSummary(moodVsWeedSummary, {
                      positive: "High mood + low weed",
                      neutral: "High mood + high weed",
                      info: "Low mood + low weed",
                      negative: "Low mood + high weed",
                    })}
                    <details className="rounded-lg border border-border/60 bg-background/40 p-2.5">
                      <summary className="cursor-pointer select-none text-xs text-muted-foreground">
                        Show raw scatter plot
                      </summary>
                      <div className="mt-3 h-56 sm:h-72">
                        <ResponsiveContainer width="100%" height="100%">
                          <ScatterChart margin={{ bottom: 20, left: 8, right: 8 }}>
                            <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                            <ReferenceLine x={3} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
                            <ReferenceLine y={6} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
                            <ChartXAxis
                              type="number"
                              dataKey="weed"
                              name="Weed"
                              tick={axisTick}
                              domain={[-0.2, 7.2]}
                              ticks={[0, 1, 3, 5, 7]}
                              label={{ value: "Weed score (0-7)", position: "insideBottom", offset: -6, ...axisLabel }}
                            />
                            <ChartYAxis
                              type="number"
                              dataKey="mood"
                              name="Mood"
                              tick={axisTick}
                              domain={[-0.5, 10.5]}
                              ticks={[0, 2, 4, 6, 8, 10]}
                              label={{ value: "Mood (0-10)", angle: -90, position: "insideLeft", ...axisLabel }}
                            />
                            <Tooltip {...tooltipBaseProps} />
                            <Scatter data={moodVsWeed}>
                              {moodVsWeed.map((point, index) => (
                                <Cell key={`${point.weed}-${point.mood}-${index}`} fill={point.color} />
                              ))}
                            </Scatter>
                          </ScatterChart>
                        </ResponsiveContainer>
                      </div>
                    </details>
                  </CardContent>
                </Card>

                <Card className="border shadow-sm rounded-lg">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Weed usage vs sleep</h2>
                      <p className="text-sm text-foreground/70">
                        Guided split first, raw scatter available on demand.
                      </p>
                    </div>
                    {renderCorrelationSummary(weedVsSleepSummary, {
                      positive: "Low weed + high sleep",
                      neutral: "Low weed + low sleep",
                      info: "High weed + high sleep",
                      negative: "High weed + low sleep",
                    })}
                    <details className="rounded-lg border border-border/60 bg-background/40 p-2.5">
                      <summary className="cursor-pointer select-none text-xs text-muted-foreground">
                        Show raw scatter plot
                      </summary>
                      <div className="mt-3 h-56 sm:h-72">
                        <ResponsiveContainer width="100%" height="100%">
                          <ScatterChart margin={{ bottom: 20, left: 8, right: 8 }}>
                            <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                            <ReferenceLine x={3} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
                            <ReferenceLine y={7} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
                            <ChartXAxis
                              type="number"
                              dataKey="weed"
                              name="Weed"
                              tick={axisTick}
                              domain={[-0.2, 7.2]}
                              ticks={[0, 1, 3, 5, 7]}
                              label={{ value: "Weed score (0-7)", position: "insideBottom", offset: -6, ...axisLabel }}
                            />
                            <ChartYAxis
                              type="number"
                              dataKey="sleep"
                              name="Sleep"
                              tick={axisTick}
                              domain={[3.5, 10.5]}
                              ticks={[4, 5, 6, 7, 8, 9, 10]}
                              label={{ value: "Sleep (hrs)", angle: -90, position: "insideLeft", ...axisLabel }}
                            />
                            <Tooltip {...tooltipBaseProps} />
                            <Scatter data={weedVsSleep}>
                              {weedVsSleep.map((point, index) => (
                                <Cell key={`${point.weed}-${point.sleep}-${index}`} fill={point.color} />
                              ))}
                            </Scatter>
                          </ScatterChart>
                        </ResponsiveContainer>
                      </div>
                    </details>
                  </CardContent>
                </Card>
              </>
            )}
          </div>
        )}

        {!isLoading &&
          !loadError &&
          activeTab !== "overview" &&
          activeTab !== "body_mind" &&
          activeTab !== "training" &&
          activeTab !== "lifestyle" &&
          activeTab !== "snapshots" &&
          activeTab !== "supercalendar" && (
          <Card className="border shadow-sm rounded-lg">
            <CardContent className="p-4 sm:p-6 space-y-2">
              <h2 className="text-base sm:text-lg font-semibold">{activeLabel}</h2>
              <p className="text-sm text-muted-foreground">
                Chart sets are coming next. We&apos;ll keep this tab minimal and data-forward.
              </p>
            </CardContent>
          </Card>
        )}

        {!isLoading && !loadError && activeTab === "training" && (
          <div className="grid gap-4 lg:grid-cols-2">
            {analyticsSessions.length === 0 ? (
              <Card className="border shadow-sm rounded-lg lg:col-span-2">
                <CardContent className="p-4 sm:p-6 text-sm text-muted-foreground">
                  No fitness sessions logged in this range.
                </CardContent>
              </Card>
            ) : (
              <>
                <Card className="border shadow-sm rounded-lg">
                  <CardContent className="p-4 sm:p-6 space-y-3">
                    <h2 className="text-base font-semibold">Lift week streak</h2>
                    <p className="text-sm text-foreground/70">
                      Weeks with at least {weeklyLiftTarget} lift days (Mon–Sun). Current week excluded.
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-lg border border-border/60 p-4">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Current streak</p>
                        <p className="text-2xl font-semibold">{liftWeekStreak.current} weeks</p>
                      </div>
                      <div className="rounded-lg border border-border/60 p-4">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Longest streak</p>
                        <p className="text-2xl font-semibold">{liftWeekStreak.longest} weeks</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border shadow-sm rounded-lg">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Weekly lift days</h2>
                      <p className="text-sm text-foreground/70">
                        Days with a logged lift session.
                      </p>
                    </div>
                    <div className="h-52">
                      {weeklyLiftCounts.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                          No lift weeks logged yet.
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={weeklyLiftCounts}>
                            <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                            <ChartXAxis dataKey="week" tick={axisTick} tickFormatter={formatDateTick} />
                            <ChartYAxis tick={axisTick} width={36} allowDecimals={false} domain={[0, 7]} />
                            <ReferenceLine y={weeklyLiftTarget} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
                            <Tooltip {...tooltipBaseProps}
                              labelFormatter={(value) => formatDateTick(String(value))}
                            />
                            <Bar dataKey="liftDays" fill={CHART_COLORS.primary} radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <Card className="border shadow-sm rounded-lg lg:col-span-2">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Primary lift progression</h2>
                      <p className="text-sm text-foreground/70">
                        Best logged load per week for your most-used lifts.
                      </p>
                    </div>
                    <div className="h-60">
                      {primaryLiftWeeklySeries.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                          No primary lift data yet.
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={primaryLiftWeeklySeries}>
                            <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                            <ChartXAxis dataKey="week" tick={axisTick} tickFormatter={formatDateTick} />
                            <ChartYAxis tick={axisTick} width={36} />
                            <Tooltip {...tooltipBaseProps}
                              labelFormatter={(value) => formatDateTick(String(value))}
                            />
                            {primaryLiftSeriesConfig.map((series) => (
                              <Line
                                key={series.key}
                                type="monotone"
                                dataKey={series.key}
                                name={series.label}
                                stroke={series.color}
                                strokeWidth={2}
                                dot={false}
                              />
                            ))}
                          </LineChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <Card className="border shadow-sm rounded-lg">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Favorite gyms</h2>
                      <p className="text-sm text-foreground/70">
                        Where your training and legacy-tag sessions happen.
                      </p>
                    </div>
                    <div className="h-56">
                      {trainingGymShare.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                          No gym data logged yet.
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart margin={{ bottom: 24 }}>
                            <Tooltip {...tooltipBaseProps} />
                            <Legend {...legendBaseProps} />
                            <Pie
                              data={trainingGymShare}
                              dataKey="visits"
                              nameKey="label"
                              innerRadius={55}
                              outerRadius={90}
                              paddingAngle={4}
                            >
                              <Label content={makeCenterLabel(String(trainingGymShareTotal), "visits")} />
                              {trainingGymShare.map((entry, index) => (
                                <Cell key={entry.gymId} fill={GYM_SHARE_COLORS[index % GYM_SHARE_COLORS.length]} />
                              ))}
                            </Pie>
                          </PieChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <Card className="border shadow-sm rounded-lg">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Gym usage by day type</h2>
                      <p className="text-sm text-foreground/70">
                        Where each training day type gets logged.
                      </p>
                    </div>
                    <div className="h-60">
                      {trainingGymByProgramDay.data.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                          No gym sessions logged yet.
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={trainingGymByProgramDay.data}>
                            <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                            <ChartXAxis
                              dataKey="programDay"
                              tick={axisTick}
                              tickFormatter={(value) => formatProgramDayLabel(String(value))}
                            />
                            <ChartYAxis tick={axisTick} width={36} allowDecimals={false} />
                            <Tooltip {...tooltipBaseProps} formatter={(value, name) => {
                              const label = trainingGymByProgramDay.legend.get(String(name)) ?? name
                              return [value as number, label]
                            }} />
                            <Legend {...legendBaseProps} formatter={(value) => trainingGymByProgramDay.legend.get(String(value)) ?? value} />
                            {trainingGymByProgramDay.stacks.map((stack) => (
                              <Bar key={stack.key} dataKey={stack.key} stackId="gyms" fill={stack.color} />
                            ))}
                            <Bar dataKey={trainingGymByProgramDay.otherKey} stackId="gyms" fill={CHART_COLORS.muted} />
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <Card className="border shadow-sm rounded-lg">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Active recovery mix</h2>
                      <p className="text-sm text-foreground/70">
                        Active recovery types and how often they pair with lift days.
                      </p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-lg border border-border/60 p-3">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Recovery sessions</p>
                        <p className="text-lg font-semibold">{recoverySummary.total}</p>
                      </div>
                      <div className="rounded-lg border border-border/60 p-3">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Tied to lift day</p>
                        <p className="text-lg font-semibold">{recoverySummary.tiedToWorkout}</p>
                      </div>
                    </div>
                    <div className="h-44">
                      {recoverySummary.typeCounts.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                          No recovery sessions logged.
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={recoverySummary.typeCounts} layout="vertical">
                            <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                            <ChartXAxis type="number" tick={axisTick} allowDecimals={false} />
                            <ChartYAxis dataKey="label" type="category" width={120} tick={axisTick} />
                            <Tooltip {...tooltipBaseProps} />
                            <Bar dataKey="count" fill={CHART_COLORS.info} radius={[6, 6, 6, 6]} />
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <Card className="border shadow-sm rounded-lg">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Wellness recovery mix</h2>
                      <p className="text-sm text-foreground/70">
                        Sauna, hot tub, and steam room days.
                      </p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-lg border border-border/60 p-3">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Days</p>
                        <p className="text-lg font-semibold">{wellnessRecoverySummary.total}</p>
                      </div>
                      <div className="rounded-lg border border-border/60 p-3">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Tied to lift day</p>
                        <p className="text-lg font-semibold">{wellnessRecoverySummary.tiedToWorkout}</p>
                      </div>
                    </div>
                    <div className="h-44">
                      {wellnessRecoverySummary.typeCounts.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                          No wellness recovery logged.
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={wellnessRecoverySummary.typeCounts} layout="vertical">
                            <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                            <ChartXAxis type="number" tick={axisTick} allowDecimals={false} />
                            <ChartYAxis dataKey="label" type="category" width={120} tick={axisTick} />
                            <Tooltip {...tooltipBaseProps} />
                            <Bar dataKey="count" fill={CHART_COLORS.info} radius={[6, 6, 6, 6]} />
                          </BarChart>
                        </ResponsiveContainer>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <Card className="border shadow-sm rounded-lg lg:col-span-2">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Routine consistency calendar</h2>
                      <p className="text-sm text-foreground/70">
                        Day-level completion from session logs (routine-aware).
                      </p>
                    </div>
                    {trainingSeries.length === 0 ? (
                      <div className="text-sm text-muted-foreground">
                        No lift sessions logged yet.
                      </div>
                    ) : (
                      <>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                          <div className="rounded-lg border border-border/60 p-3">
                            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Lift days</p>
                            <p className="text-sm font-semibold">{trainingConsistencyStats.loggedDays}</p>
                          </div>
                          <div className="rounded-lg border border-border/60 p-3">
                            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Avg completion</p>
                            <p className="text-sm font-semibold">
                              {trainingConsistencyStats.avgCompletion !== null
                                ? `${trainingConsistencyStats.avgCompletion}%`
                                : "—"}
                            </p>
                          </div>
                          <div className="rounded-lg border border-border/60 p-3">
                            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Current streak</p>
                            <p className="text-sm font-semibold">{trainingConsistencyStats.currentStreak} days</p>
                          </div>
                          <div className="rounded-lg border border-border/60 p-3">
                            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Longest streak</p>
                            <p className="text-sm font-semibold">{trainingConsistencyStats.longestStreak} days</p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                          <span className="inline-flex items-center gap-2">
                            <span className="h-2.5 w-2.5 rounded-sm bg-fuchsia-500" />
                            80-100% ({trainingConsistencyStats.buckets.high})
                          </span>
                          <span className="inline-flex items-center gap-2">
                            <span className="h-2.5 w-2.5 rounded-sm bg-fuchsia-500/70" />
                            60-79% ({trainingConsistencyStats.buckets.mid})
                          </span>
                          <span className="inline-flex items-center gap-2">
                            <span className="h-2.5 w-2.5 rounded-sm bg-fuchsia-500/40" />
                            30-59% ({trainingConsistencyStats.buckets.low})
                          </span>
                          <span className="inline-flex items-center gap-2">
                            <span className="h-2.5 w-2.5 rounded-sm bg-fuchsia-500/20" />
                            0-29% ({trainingConsistencyStats.buckets.veryLow})
                          </span>
                          {trainingConsistencyStats.lastLoggedDate && (
                            <span className="text-muted-foreground/70">
                              Last lift {formatDateTick(trainingConsistencyStats.lastLoggedDate)}
                            </span>
                          )}
                        </div>
                        <div className="overflow-x-auto">
                          <div className="grid grid-rows-7 grid-flow-col gap-0.5 min-w-max">
                            {trainingHeatmapWeeks.map((week) => (
                              <div key={week.week} className="grid grid-rows-7 gap-0.5">
                                {week.days.map((day, index) => {
                                  if (!day) {
                                    return <div key={`${week.week}-${index}`} className="h-2.5 w-2.5 rounded-sm bg-muted/20" />
                                  }
                                  const completion = day.completion ?? 0
                                  const tone = !day.hasEntry
                                    ? "bg-muted/20"
                                    : completion >= 80
                                      ? "bg-fuchsia-500"
                                      : completion >= 60
                                        ? "bg-fuchsia-500/70"
                                        : completion >= 30
                                          ? "bg-fuchsia-500/40"
                                          : "bg-fuchsia-500/20"
                                  return (
                                    <div
                                      key={day.date}
                                      className={cn("h-2.5 w-2.5 rounded-sm", tone)}
                                      title={
                                        day.hasEntry
                                          ? `${day.date} • ${Math.round(completion)}%`
                                          : `${day.date} • No lift`
                                      }
                                    />
                                  )
                                })}
                              </div>
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>
              </>
            )}
          </div>
        )}

        {!isLoading && !loadError && activeTab === "snapshots" && snapshotSubTab === "weekly" && (
          <div className="grid gap-4 lg:grid-cols-2">
            {weeklySnapshotWeeks.length === 0 || !weeklySummary ? (
              <Card className="border shadow-sm rounded-lg lg:col-span-2">
                <CardContent className="p-4 sm:p-6 text-sm text-muted-foreground">
                  Not enough data to build a weekly snapshot yet.
                </CardContent>
              </Card>
            ) : (
              <>
                <Card className="border shadow-sm rounded-lg lg:col-span-2">
                  <CardContent className="p-4 sm:p-6 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Week of</p>
                        <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                          {weeklySummary.current.start.toLocaleDateString(undefined, { month: "short", day: "numeric" })} –{" "}
                          {weeklySummary.current.end.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                        </h2>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setActiveWeekIndex((index) => Math.max(0, index - 1))}
                          disabled={activeWeekIndex === 0}
                        >
                          Prev
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setActiveWeekIndex((index) => Math.min(weeklySnapshotWeeks.length - 1, index + 1))
                          }
                          disabled={activeWeekIndex === weeklySnapshotWeeks.length - 1}
                        >
                          Next
                        </Button>
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                      <div
                        className={cn(
                          "rounded-lg border p-4",
                          toneClasses[getLoggedTone(weeklySummary.current.loggedDays, weeklySummary.loggedTarget)]
                        )}
                      >
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Logged days</p>
                        <p className="text-2xl font-semibold">
                          {weeklySummary.current.loggedDays}
                        </p>
                      </div>
                      <div
                        className={cn(
                          "rounded-lg border p-4",
                          toneClasses[getDeltaTone(weeklySummary.current.weightDelta)]
                        )}
                      >
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Weight delta</p>
                        <p className="text-2xl font-semibold">
                          {weeklySummary.current.weightDelta === null
                            ? "Not enough data"
                            : `${weeklySummary.current.weightDelta > 0 ? "+" : ""}${weeklySummary.current.weightDelta.toFixed(1)} lb`}
                        </p>
                      </div>
                      <div
                        className={cn(
                          "rounded-lg border p-4",
                          toneClasses[getSleepTone(weeklySummary.current.avgSleep)]
                        )}
                      >
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Avg sleep</p>
                        <p className="text-2xl font-semibold">
                          {weeklySummary.current.avgSleep === null
                            ? "Not enough data"
                            : `${weeklySummary.current.avgSleep.toFixed(1)} hr`}
                        </p>
                      </div>
                      <div
                        className={cn(
                          "rounded-lg border p-4",
                          toneClasses[getMoodTone(weeklySummary.current.avgMood)]
                        )}
                      >
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Mood score</p>
                        <p className="text-2xl font-semibold">
                          {weeklySummary.current.avgMood === null
                            ? "Not enough data"
                            : weeklySummary.current.avgMood.toFixed(1)}
                        </p>
                      </div>
                      {viceModeEnabled && (
                        <div
                          className={cn(
                            "rounded-lg border p-4",
                            toneClasses[getWeedTone(weeklySummary.current.weedBand)]
                          )}
                        >
                          <p className="text-xs uppercase tracking-wide text-muted-foreground">Weed usage</p>
                          <p className="text-2xl font-semibold">
                            {weeklySummary.current.weedBand?.label ?? "Not enough data"}
                          </p>
                        </div>
                      )}
                    </div>
                    {weeklySummary.bullets.length > 0 && (
                      <div className="rounded-lg border border-border/60 p-4 space-y-2 bg-muted/30">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Highlights</p>
                        <ul className="text-sm text-foreground/90 space-y-1">
                          {weeklySummary.bullets.map((bullet) => (
                            <li key={bullet}>• {bullet}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="border shadow-sm rounded-lg lg:col-span-2">
                  <CardContent className="p-4 sm:p-6 text-sm text-muted-foreground">
                    Supercalendar has moved to its own tab for full-month navigation and richer day detail.
                  </CardContent>
                </Card>



                <Card className="border shadow-sm rounded-lg lg:col-span-2">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Thoughts snapshot</h2>
                      <p className="text-sm text-foreground/70">
                        Weekly totals, repeat rate, and top 3 thoughts.
                      </p>
                    </div>
                    {!weeklyThoughtSnapshot || weeklyThoughtSnapshot.total === 0 ? (
                      <div className="text-sm text-muted-foreground">
                        No thoughts logged this week.
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-3 gap-3 text-sm">
                          <div className="rounded-lg border border-border/60 p-3">
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">Total</p>
                            <p className="text-lg font-semibold">{weeklyThoughtSnapshot.total}</p>
                          </div>
                          <div className="rounded-lg border border-border/60 p-3">
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">Unique</p>
                            <p className="text-lg font-semibold">{weeklyThoughtSnapshot.unique}</p>
                          </div>
                          <div className="rounded-lg border border-border/60 p-3">
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">Repeat rate</p>
                            <p className="text-lg font-semibold">{weeklyThoughtSnapshot.repeatRate}%</p>
                          </div>
                        </div>
                        <div className="space-y-4">
                          {weeklyThoughtSnapshot.top3.map((item, index) => {
                            const max = Math.max(...item.trend, 1)
                            return (
                              <div key={`${item.thought}-${index}`} className="flex items-start gap-4">
                                <div className="text-xs font-semibold text-muted-foreground w-6">#{index + 1}</div>
                                <div className="flex-1 space-y-1">
                                  <div className="flex items-center justify-between gap-3">
                                    <span className="text-sm text-foreground break-words">{item.thought}</span>
                                    <span className="text-xs text-muted-foreground">{item.count}</span>
                                  </div>
                                  <div className="flex items-end gap-0.5 max-w-[200px] overflow-x-auto">
                                    {item.trend.map((value, idx) => (
                                      <span
                                        key={`${item.thought}-${idx}`}
                                        className="w-1.5 rounded-sm bg-muted-foreground/40"
                                        style={{ height: `${Math.max(2, Math.round((value / max) * 18))}px` }}
                                      />
                                    ))}
                                  </div>
                                  <div className="text-[11px] text-muted-foreground">
                                    Mood avg {item.avgMood !== null ? item.avgMood.toFixed(1) : "—"}
                                  </div>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>

                <Card className="border shadow-sm rounded-lg">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Weekly weight trend</h2>
                      <p className="text-sm text-foreground/70">Daily weight this week.</p>
                    </div>
                    <div className="h-56">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={weeklySnapshotSeries}>
                          <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                          <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                          <ChartYAxis tick={axisTick} width={36} />
                          <Tooltip {...tooltipBaseProps}
                            labelFormatter={(value) => formatDateTick(String(value))}
                          />
                          <Line type="monotone" dataKey="weight" stroke="hsl(var(--magenta))" strokeWidth={2} dot={{ r: 3 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border shadow-sm rounded-lg">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Sleep + mood</h2>
                      <p className="text-sm text-foreground/70">Daily sleep hours and mood score.</p>
                    </div>
                    <div className="h-56">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={weeklySnapshotSeries}>
                          <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                          <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                          <ChartYAxis yAxisId="left" tick={axisTick} width={36} />
                          <ChartYAxis yAxisId="right" orientation="right" tick={axisTick} width={36} domain={[0, 10]} />
                          <Tooltip {...tooltipBaseProps}
                            labelFormatter={(value) => formatDateTick(String(value))}
                          />
                          <Line yAxisId="left" type="monotone" dataKey="sleep" stroke="hsl(var(--magenta))" strokeWidth={2} dot={{ r: 3 }} />
                          <Line yAxisId="right" type="monotone" dataKey="mood" stroke={CHART_COLORS.positive} strokeWidth={2} dot={{ r: 3 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border shadow-sm rounded-lg">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Gym share</h2>
                      <p className="text-sm text-foreground/70">Gym choices logged this week.</p>
                    </div>
                    {weeklyGymShare.length === 0 ? (
                      <div className="h-56 flex items-center justify-center text-sm text-muted-foreground">
                        No gym visits logged this week.
                      </div>
                    ) : (
                      <div className="h-56">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart margin={{ bottom: 24 }}>
                            <Tooltip {...tooltipBaseProps}
                            />
                            <Legend {...legendBaseProps} />
                            <Pie
                              data={weeklyGymShare}
                              dataKey="visits"
                              nameKey="label"
                              innerRadius={55}
                              outerRadius={90}
                              paddingAngle={4}
                            >
                              <Label content={makeCenterLabel(String(weeklyGymTotal), "visits")} />
                              {weeklyGymShare.map((entry, index) => (
                                <Cell key={entry.gymId} fill={GYM_SHARE_COLORS[index % GYM_SHARE_COLORS.length]} />
                              ))}
                            </Pie>
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {viceModeEnabled && (
                  <Card className="border shadow-sm rounded-lg">
                    <CardContent className="p-4 sm:p-6 space-y-4">
                      <div>
                        <h2 className="text-base font-semibold">Weed usage score</h2>
                        <p className="text-sm text-foreground/70">
                          Daily score: low=1, medium=3, high=5, wake & bake=7.
                        </p>
                      </div>
                      <div className="h-56">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={weeklySnapshotSeries}>
                            <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                            <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                            <ChartYAxis tick={false} axisLine={false} width={12} domain={[0, 1]} />
                            <Tooltip {...tooltipBaseProps}
                              labelFormatter={(value) => formatDateTick(String(value))}
                              formatter={(_, __, item) => {
                                const score = typeof item.payload?.weedScore === "number" ? item.payload.weedScore : 0
                                const label =
                                  score === 0 ? "No usage" :
                                  score >= 6 ? "Very high" :
                                  score >= 4 ? "High" :
                                  score >= 2 ? "Moderate" :
                                  "Low"
                                return [
                                  <span key={label} style={{ color: getWeedTooltipColor(score) }}>{label}</span>,
                                  <span key="weed" style={{ color: "hsl(var(--foreground))" }}>Weed</span>,
                                ]
                              }}
                            />
                            <Bar dataKey="weedLevel" radius={[6, 6, 0, 0]}>
                              {weeklySnapshotSeries.map((entry) => {
                                const score = typeof entry.weedScore === "number" ? entry.weedScore : 0
                                const fill =
                                  score >= 6 ? CHART_COLORS.negative :
                                  score >= 4 ? CHART_COLORS.negative :
                                  score >= 2 ? CHART_COLORS.neutral :
                                  score > 0 ? CHART_COLORS.positive :
                                  "rgba(148, 163, 184, 0.35)"
                                return <Cell key={entry.date} fill={fill} />
                              })}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </>
            )}
          </div>
        )}

        {!isLoading && !loadError && activeTab === "snapshots" && snapshotSubTab === "monthly" && (
          <div className="grid gap-4 lg:grid-cols-2">
            {monthlySnapshotMonths.length === 0 || !monthlySummary || activeMonthEligibility?.eligible === false ? (
              <Card className="border shadow-sm rounded-lg lg:col-span-2">
                <CardContent className="p-4 sm:p-6 text-sm text-muted-foreground">
                  Not enough data to build a monthly snapshot yet.
                </CardContent>
              </Card>
            ) : (
              <>
                <Card className="border shadow-sm rounded-lg lg:col-span-2">
                  <CardContent className="p-4 sm:p-6 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Month of</p>
                        <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                          {monthlySummary.current.start.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
                        </h2>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setActiveMonthIndex((index) => Math.max(0, index - 1))}
                          disabled={activeMonthIndex === 0}
                        >
                          Prev
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setActiveMonthIndex((index) => Math.min(monthlySnapshotMonths.length - 1, index + 1))
                          }
                          disabled={activeMonthIndex === monthlySnapshotMonths.length - 1}
                        >
                          Next
                        </Button>
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                      <div
                        className={cn(
                          "rounded-lg border p-4",
                          toneClasses[getLoggedTone(monthlySummary.current.loggedDays, monthlySummary.loggedTarget)]
                        )}
                      >
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Logged days</p>
                        <p className="text-2xl font-semibold">
                          {monthlySummary.current.loggedDays}
                        </p>
                      </div>
                      <div
                        className={cn(
                          "rounded-lg border p-4",
                          toneClasses[getDeltaTone(monthlySummary.current.weightDelta)]
                        )}
                      >
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Weight delta</p>
                        <p className="text-2xl font-semibold">
                          {monthlySummary.current.weightDelta === null
                            ? "Not enough data"
                            : `${monthlySummary.current.weightDelta > 0 ? "+" : ""}${monthlySummary.current.weightDelta.toFixed(1)} lb`}
                        </p>
                      </div>
                      <div
                        className={cn(
                          "rounded-lg border p-4",
                          toneClasses[getSleepTone(monthlySummary.current.avgSleep)]
                        )}
                      >
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Avg sleep</p>
                        <p className="text-2xl font-semibold">
                          {monthlySummary.current.avgSleep === null
                            ? "Not enough data"
                            : `${monthlySummary.current.avgSleep.toFixed(1)} hr`}
                        </p>
                      </div>
                      <div
                        className={cn(
                          "rounded-lg border p-4",
                          toneClasses[getMoodTone(monthlySummary.current.avgMood)]
                        )}
                      >
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Mood score</p>
                        <p className="text-2xl font-semibold">
                          {monthlySummary.current.avgMood === null
                            ? "Not enough data"
                            : monthlySummary.current.avgMood.toFixed(1)}
                        </p>
                      </div>
                      {viceModeEnabled && (
                        <div
                          className={cn(
                            "rounded-lg border p-4",
                            toneClasses[getWeedTone(monthlySummary.current.weedBand)]
                          )}
                        >
                          <p className="text-xs uppercase tracking-wide text-muted-foreground">Weed usage</p>
                          <p className="text-2xl font-semibold">
                            {monthlySummary.current.weedBand?.label ?? "Not enough data"}
                          </p>
                        </div>
                      )}
                    </div>
                    {monthlySummary.bullets.length > 0 && (
                      <div className="rounded-lg border border-border/60 p-4 space-y-2 bg-muted/30">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">Highlights</p>
                        <ul className="text-sm text-foreground/90 space-y-1">
                          {monthlySummary.bullets.map((bullet) => (
                            <li key={bullet}>• {bullet}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="border shadow-sm rounded-lg lg:col-span-2">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Thoughts snapshot</h2>
                      <p className="text-sm text-foreground/70">
                        Monthly totals, repeat rate, and top 3 thoughts.
                      </p>
                    </div>
                    {!monthlyThoughtSnapshot || monthlyThoughtSnapshot.total === 0 ? (
                      <div className="text-sm text-muted-foreground">
                        No thoughts logged this month.
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-3 gap-3 text-sm">
                          <div className="rounded-lg border border-border/60 p-3">
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">Total</p>
                            <p className="text-lg font-semibold">{monthlyThoughtSnapshot.total}</p>
                          </div>
                          <div className="rounded-lg border border-border/60 p-3">
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">Unique</p>
                            <p className="text-lg font-semibold">{monthlyThoughtSnapshot.unique}</p>
                          </div>
                          <div className="rounded-lg border border-border/60 p-3">
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">Repeat rate</p>
                            <p className="text-lg font-semibold">{monthlyThoughtSnapshot.repeatRate}%</p>
                          </div>
                        </div>
                        <div className="space-y-4">
                          {monthlyThoughtSnapshot.top3.map((item, index) => {
                            const max = Math.max(...item.trend, 1)
                            return (
                              <div key={`${item.thought}-${index}`} className="flex items-start gap-4">
                                <div className="text-xs font-semibold text-muted-foreground w-6">#{index + 1}</div>
                                <div className="flex-1 space-y-1">
                                  <div className="flex items-center justify-between gap-3">
                                    <span className="text-sm text-foreground break-words">{item.thought}</span>
                                    <span className="text-xs text-muted-foreground">{item.count}</span>
                                  </div>
                                  <div className="flex items-end gap-0.5 max-w-[200px] overflow-x-auto">
                                    {item.trend.map((value, idx) => (
                                      <span
                                        key={`${item.thought}-${idx}`}
                                        className="w-1.5 rounded-sm bg-muted-foreground/40"
                                        style={{ height: `${Math.max(2, Math.round((value / max) * 18))}px` }}
                                      />
                                    ))}
                                  </div>
                                  <div className="text-[11px] text-muted-foreground">
                                    Mood avg {item.avgMood !== null ? item.avgMood.toFixed(1) : "—"}
                                  </div>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>

                <Card className="border shadow-sm rounded-lg">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Monthly weight trend</h2>
                      <p className="text-sm text-foreground/70">Daily weight this month.</p>
                    </div>
                    <div className="h-56">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={monthlySnapshotSeries}>
                          <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                          <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                          <ChartYAxis tick={axisTick} width={36} />
                          <Tooltip {...tooltipBaseProps}
                            labelFormatter={(value) => formatDateTick(String(value))}
                          />
                          <Line type="monotone" dataKey="weight" stroke="hsl(var(--magenta))" strokeWidth={2} dot={false} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border shadow-sm rounded-lg">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Sleep + mood</h2>
                      <p className="text-sm text-foreground/70">Daily sleep hours and mood score.</p>
                    </div>
                    <div className="h-56">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={monthlySnapshotSeries}>
                          <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                          <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                          <ChartYAxis yAxisId="left" tick={axisTick} width={36} />
                          <ChartYAxis yAxisId="right" orientation="right" tick={axisTick} width={36} domain={[0, 10]} />
                          <Tooltip {...tooltipBaseProps}
                            labelFormatter={(value) => formatDateTick(String(value))}
                          />
                          <Line yAxisId="left" type="monotone" dataKey="sleep" stroke="hsl(var(--magenta))" strokeWidth={2} dot={false} />
                          <Line yAxisId="right" type="monotone" dataKey="mood" stroke={CHART_COLORS.positive} strokeWidth={2} dot={false} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border shadow-sm rounded-lg">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Gym share</h2>
                      <p className="text-sm text-foreground/70">Gym choices logged this month.</p>
                    </div>
                    {monthlyGymShare.length === 0 ? (
                      <div className="h-56 flex items-center justify-center text-sm text-muted-foreground">
                        No gym visits logged this month.
                      </div>
                    ) : (
                      <div className="h-56">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart margin={{ bottom: 24 }}>
                            <Tooltip {...tooltipBaseProps}
                            />
                            <Legend {...legendBaseProps} />
                            <Pie
                              data={monthlyGymShare}
                              dataKey="visits"
                              nameKey="label"
                              innerRadius={55}
                              outerRadius={90}
                              paddingAngle={4}
                            >
                              <Label content={makeCenterLabel(String(monthlyGymTotal), "visits")} />
                              {monthlyGymShare.map((entry, index) => (
                                <Cell key={entry.gymId} fill={GYM_SHARE_COLORS[index % GYM_SHARE_COLORS.length]} />
                              ))}
                            </Pie>
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {viceModeEnabled && (
                  <Card className="border shadow-sm rounded-lg">
                    <CardContent className="p-4 sm:p-6 space-y-4">
                      <div>
                        <h2 className="text-base font-semibold">Weed usage score</h2>
                        <p className="text-sm text-foreground/70">
                          Daily score: low=1, medium=3, high=5, wake & bake=7.
                        </p>
                      </div>
                      <div className="h-56">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={monthlySnapshotSeries}>
                            <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                            <ChartXAxis dataKey="date" tick={axisTick} tickFormatter={formatDateTick} />
                            <ChartYAxis tick={false} axisLine={false} width={12} domain={[0, 1]} />
                            <Tooltip {...tooltipBaseProps}
                              labelFormatter={(value) => formatDateTick(String(value))}
                              formatter={(_, __, item) => {
                                const score = typeof item.payload?.weedScore === "number" ? item.payload.weedScore : 0
                                const label =
                                  score === 0 ? "No usage" :
                                  score >= 6 ? "Very high" :
                                  score >= 4 ? "High" :
                                  score >= 2 ? "Moderate" :
                                  "Low"
                                return [
                                  <span key={label} style={{ color: getWeedTooltipColor(score) }}>{label}</span>,
                                  <span key="weed" style={{ color: "hsl(var(--foreground))" }}>Weed</span>,
                                ]
                              }}
                            />
                            <Bar dataKey="weedLevel" radius={[6, 6, 0, 0]}>
                              {monthlySnapshotSeries.map((entry) => {
                                const score = typeof entry.weedScore === "number" ? entry.weedScore : 0
                                const fill =
                                  score >= 6 ? CHART_COLORS.negative :
                                  score >= 4 ? CHART_COLORS.negative :
                                  score >= 2 ? CHART_COLORS.neutral :
                                  score > 0 ? CHART_COLORS.positive :
                                  "rgba(148, 163, 184, 0.35)"
                                return <Cell key={entry.date} fill={fill} />
                              })}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </>
            )}
          </div>
        )}

        {!isLoading && !loadError && activeTab === "supercalendar" && (
          <div className="grid gap-4">
            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-semibold">Supercalendar</h2>
                    <p className="text-sm text-foreground/70">
                      Month-wide daily snapshots with tap-to-expand context.
                    </p>
                  </div>
                  <p className="text-[11px] text-muted-foreground">Tap any day for full detail.</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {SUPERCALENDAR_VIEW_OPTIONS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setSupercalendarView(option.id)}
                      className={cn(
                        "min-h-10 rounded-full border px-3 py-2 text-xs font-medium transition-colors touch-manipulation",
                        supercalendarView === option.id
                          ? "border-fuchsia-500/40 bg-fuchsia-500/15 text-fuchsia-300"
                          : "border-white/10 bg-white/[0.03] text-muted-foreground hover:bg-white/[0.08]"
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>

                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                  <div className="rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2.5">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Logged days</p>
                    <p className="mt-1 text-sm font-semibold">
                      {supercalendarMonthSummary.loggedDays}/{supercalendarMonthSummary.totalDays}
                    </p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2.5">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Avg completion</p>
                    <p className="mt-1 text-sm font-semibold">
                      {hasOverlayEnabled("daily_completion") && supercalendarMonthSummary.avgCompletion !== null
                        ? `${Math.round(supercalendarMonthSummary.avgCompletion)}%`
                        : "Hidden"}
                    </p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2.5">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Training days</p>
                    <p className="mt-1 text-sm font-semibold">{supercalendarMonthSummary.trainingDays}</p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2.5">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Avg sleep</p>
                    <p className="mt-1 text-sm font-semibold">
                      {supercalendarMonthSummary.avgSleepHours !== null
                        ? `${supercalendarMonthSummary.avgSleepHours.toFixed(1)}h`
                        : "No data"}
                    </p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2.5">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Avg mood</p>
                    <p className="mt-1 text-sm font-semibold">
                      {supercalendarMonthSummary.avgMood !== null ? supercalendarMonthSummary.avgMood.toFixed(1) : "No data"}
                    </p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2.5">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Longest streak</p>
                    <p className="mt-1 text-sm font-semibold">{supercalendarLongestLoggedStreak} days</p>
                  </div>
                </div>

                {supercalendarWorkoutMix.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-muted-foreground">Workout mix:</span>
                    {supercalendarWorkoutMix.map((item) => (
                      <span
                        key={item.label}
                        className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[11px] text-foreground/90"
                      >
                        {item.label}
                        <span className="text-muted-foreground">{item.count}</span>
                      </span>
                    ))}
                  </div>
                )}

                {enabledOverlayLabels.length > 0 && (
                  <p className="text-[11px] text-muted-foreground">
                    Active overlays: {enabledOverlayLabels.join(" • ")}
                  </p>
                )}
              </CardContent>
            </Card>

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-3 sm:p-4 space-y-3">
                <div className="sticky top-[calc(env(safe-area-inset-top)+0.35rem)] z-10 -mx-3 border-y border-white/10 bg-black/80 px-2 py-2 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      className={cn(
                        "inline-flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-muted-foreground transition-colors touch-manipulation",
                        canNavigateSupercalendarPrev ? "hover:bg-white/10 hover:text-foreground" : "opacity-40"
                      )}
                      onClick={() => shiftSupercalendarMonth(-1)}
                      disabled={!canNavigateSupercalendarPrev}
                      aria-label="Previous month"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <div className="min-w-0 flex-1 text-center">
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">Month</p>
                      <p className="truncate text-sm font-semibold">{activeSupercalendarMonthLabel}</p>
                    </div>
                    <button
                      type="button"
                      className={cn(
                        "inline-flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-muted-foreground transition-colors touch-manipulation",
                        canNavigateSupercalendarNext ? "hover:bg-white/10 hover:text-foreground" : "opacity-40"
                      )}
                      onClick={() => shiftSupercalendarMonth(1)}
                      disabled={!canNavigateSupercalendarNext}
                      aria-label="Next month"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={jumpSupercalendarToToday}
                      className={cn(
                        "ml-1 inline-flex h-10 items-center justify-center rounded-full border px-3 text-[11px] font-medium transition-colors touch-manipulation",
                        !isCurrentSupercalendarMonth
                          ? "border-fuchsia-500/45 bg-fuchsia-500/15 text-fuchsia-300 shadow-[0_0_12px_rgba(217,70,239,0.25)] hover:bg-fuchsia-500/20"
                          : "border-white/10 bg-white/[0.03] text-muted-foreground hover:bg-white/[0.08]"
                      )}
                    >
                      Today
                    </button>
                  </div>
                </div>
                <div className="overflow-x-visible sm:overflow-x-auto">
                  <div className="min-w-0 sm:min-w-[780px] space-y-2.5">
                    <div className="grid grid-cols-7 gap-1 sm:gap-2">
                      {WEEKDAY_LABELS.map((day) => (
                        <div
                          key={day}
                          className="rounded-md border border-white/10 bg-white/[0.02] px-1.5 py-1 text-center text-xs font-medium text-muted-foreground"
                        >
                          {day}
                        </div>
                      ))}
                    </div>

                    <div className="space-y-2">
                      {supercalendarMonthWeeks.map((week, weekIndex) => (
                        <div key={`${activeSupercalendarMonthKey}-${weekIndex}`} className="grid grid-cols-7 gap-1 sm:gap-2">
                          {week.map((row) => {
                            const completionTone = getCompletionTone(row.completion)
                            const isSelected = selectedSupercalendarDate === row.date
                            const showWorkout = supercalendarVisibility.showWorkout && hasOverlayEnabled("workout_type")
                            const showRecovery = supercalendarVisibility.showRecovery
                            const showContext = supercalendarVisibility.showContext
                            const showSleepScore =
                              showRecovery && hasOverlayEnabled("sleep_quality_band") && row.sleepScore !== null
                            const showSleepHours =
                              showRecovery && hasOverlayEnabled("total_sleep_hours") && row.sleepHours !== null
                            const showSteps = showRecovery && isNumber(row.dailySteps)
                            const showMood =
                              showContext && hasOverlayEnabled("mood_composite_band") && row.moodScore !== null
                            const showSauna = showContext && hasOverlayEnabled("sauna_badge") && row.hasSauna
                            const showTravel = showContext && hasOverlayEnabled("travel_marker") && row.hasTravel
                            const showWeed = showContext && viceModeEnabled && hasOverlayEnabled("weed_marker") && row.weedUsed
                            const showCompletion = hasOverlayEnabled("daily_completion")
                            const hasAnySignalForDay =
                              row.workoutBadge !== null ||
                              row.completion !== null ||
                              row.sleepScore !== null ||
                              row.sleepHours !== null ||
                              row.dailySteps !== null ||
                              row.moodScore !== null ||
                              row.hasSauna ||
                              row.hasTravel ||
                              (viceModeEnabled && row.weedUsed)
                            const isFutureEmpty = row.isFuture && !hasAnySignalForDay
                            const sleepScoreClass =
                              row.sleepBand === "good"
                                ? "text-emerald-300"
                                : row.sleepBand === "neutral"
                                  ? "text-amber-300"
                                  : row.sleepBand === "poor"
                                    ? "text-rose-300"
                                    : "text-muted-foreground"
                            const moodClass =
                              row.moodBand === "good"
                                ? "text-emerald-300"
                                : row.moodBand === "neutral"
                                  ? "text-amber-300"
                                  : row.moodBand === "poor"
                                    ? "text-rose-300"
                                    : "text-muted-foreground"

                            return (
                              <button
                                key={row.date}
                                type="button"
                                onClick={() => setSelectedSupercalendarDate(row.date)}
                                className={cn(
                                  "group flex min-h-[92px] flex-col gap-1.5 rounded-lg border p-1.5 text-left transition-all sm:min-h-[128px] sm:gap-2 sm:p-2",
                                  row.isOutsideMonth ? "opacity-45" : "opacity-100",
                                  row.isToday && "ring-1 ring-fuchsia-500/40",
                                  completionTone.frameClass,
                                  isFutureEmpty && "border-white/15 bg-white/[0.015]",
                                  isSelected && "border-white/60 shadow-[0_0_0_1px_rgba(255,255,255,0.18)]"
                                )}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{row.weekday}</div>
                                  <div className="text-sm font-semibold tabular-nums">{row.dayNumber}</div>
                                </div>

                                {isFutureEmpty ? (
                                  <div className="mt-1 flex flex-1 items-center justify-center rounded-md border border-dashed border-white/15 bg-white/[0.01] text-2xl leading-none text-white/30">
                                    —
                                  </div>
                                ) : (
                                  <>
                                    <div className="min-h-[1rem] sm:min-h-[1.25rem]">
                                      {showWorkout ? (
                                        row.workoutBadge ? (
                                          <span
                                            className={cn(
                                              "inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-medium",
                                              row.workoutBadge.toneClass
                                            )}
                                          >
                                            {row.workoutBadge.kind === "training" ? <Dumbbell className="mr-1 h-2.5 w-2.5" /> : null}
                                            {row.workoutBadge.label}
                                          </span>
                                        ) : (
                                          <span className="text-[12px] font-semibold leading-none text-rose-300">-</span>
                                        )
                                      ) : null}
                                    </div>

                                    <div className="min-h-[1rem] sm:min-h-[1.25rem]">
                                      {showRecovery ? (
                                        showSleepScore || showSleepHours || showSteps ? (
                                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                            {showSleepScore && (
                                              <span className={cn("inline-flex items-center gap-1", sleepScoreClass)}>
                                                <MoonStar className="h-3 w-3" />
                                                {Math.round(row.sleepScore ?? 0)}
                                              </span>
                                            )}
                                            {showSleepHours && (
                                              <span className="inline-flex items-center gap-1 text-cyan-200">
                                                <Clock3 className="h-3 w-3" />
                                                {row.sleepHours?.toFixed(1)}h
                                              </span>
                                            )}
                                            {showSteps && (
                                              <span className="inline-flex items-center gap-1 text-foreground/80">
                                                <span className="sm:hidden">
                                                  {row.dailySteps! >= 1000 ? `${(row.dailySteps! / 1000).toFixed(1)}k` : Math.round(row.dailySteps!)}
                                                </span>
                                                <span className="hidden sm:inline">
                                                  {row.dailySteps! >= 1000 ? `${(row.dailySteps! / 1000).toFixed(1)}k` : Math.round(row.dailySteps!)} steps
                                                </span>
                                              </span>
                                            )}
                                          </div>
                                        ) : (
                                          <span className="hidden text-[11px] text-muted-foreground sm:inline">No recovery data</span>
                                        )
                                      ) : null}
                                    </div>

                                    <div className="min-h-[1rem] sm:min-h-[1.25rem]">
                                      {showContext ? (
                                        showMood || showSauna || showTravel || showWeed ? (
                                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                            {showMood && (
                                              <span className={cn("inline-flex items-center gap-1", moodClass)}>
                                                <Smile className="h-3 w-3" />
                                                {row.moodScore?.toFixed(1)}
                                              </span>
                                            )}
                                            {showSauna && (
                                              <span className="inline-flex items-center gap-1 text-amber-300">
                                                <Flame className="h-3 w-3" />
                                              </span>
                                            )}
                                            {showTravel && (
                                              <span className="inline-flex items-center gap-1 text-sky-300">
                                                <Plane className="h-3 w-3" />
                                              </span>
                                            )}
                                            {showWeed && (
                                              <span className="inline-flex items-center gap-1 text-lime-300">
                                                <Leaf className="h-3 w-3" />
                                              </span>
                                            )}
                                          </div>
                                        ) : (
                                          <span className="hidden text-[11px] text-muted-foreground sm:inline">No context markers</span>
                                        )
                                      ) : null}
                                    </div>

                                    {showCompletion ? (
                                      <div className="mt-auto flex items-center gap-1.5">
                                        <div className="h-1.5 flex-1 rounded-full bg-white/10">
                                          <div
                                            className={cn("h-full rounded-full", completionTone.accentClass)}
                                            style={{ width: `${Math.max(6, Math.round(row.completion ?? 0))}%` }}
                                          />
                                        </div>
                                        <span className={cn("hidden text-[11px] tabular-nums sm:inline", completionTone.textClass)}>
                                          {completionTone.label}
                                        </span>
                                      </div>
                                    ) : null}
                                  </>
                                )}
                              </button>
                            )
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <SelectorSheet
              isOpen={!!selectedSupercalendarRow}
              onClose={() => setSelectedSupercalendarDate(null)}
              title={
                selectedSupercalendarRow
                  ? dateStringToDate(selectedSupercalendarRow.date).toLocaleDateString(undefined, {
                      weekday: "long",
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })
                  : "Day details"
              }
              subtitle={
                selectedSupercalendarRow
                  ? `${selectedSupercalendarRow.isToday ? "Today • " : ""}${activeSupercalendarMonthLabel}`
                  : undefined
              }
            >
              {selectedSupercalendarRow && (
                <div className="space-y-4">
                  <div className="grid gap-2 sm:grid-cols-3">
                    <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Workout</p>
                      <p className="mt-1 text-sm font-semibold">
                        {selectedSupercalendarRow.workoutBadge
                          ? `${selectedSupercalendarRow.workoutBadge.kind === "training" ? "Lift • " : ""}${selectedSupercalendarRow.workoutBadge.label}`
                          : "-"}
                      </p>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Recovery</p>
                      <p className="mt-1 text-sm font-semibold">
                        {selectedSupercalendarRow.sleepScore !== null ||
                        selectedSupercalendarRow.sleepHours !== null ||
                        isNumber(selectedSupercalendarRow.dailySteps)
                          ? `${selectedSupercalendarRow.sleepScore !== null ? `Score ${Math.round(selectedSupercalendarRow.sleepScore)}` : "No score"}${
                              selectedSupercalendarRow.sleepHours !== null
                                ? ` • ${selectedSupercalendarRow.sleepHours.toFixed(1)}h`
                                : ""
                            }${
                              isNumber(selectedSupercalendarRow.dailySteps)
                                ? ` • ${
                                    selectedSupercalendarRow.dailySteps >= 1000
                                      ? `${(selectedSupercalendarRow.dailySteps / 1000).toFixed(1)}k`
                                      : Math.round(selectedSupercalendarRow.dailySteps)
                                  } steps`
                                : ""
                            }`
                          : "No recovery data"}
                      </p>
                    </div>
                    <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Completion</p>
                      <p className="mt-1 text-sm font-semibold">
                        {selectedSupercalendarRow.completion !== null
                          ? `${Math.round(selectedSupercalendarRow.completion)}%`
                          : selectedSupercalendarRow.isFuture
                            ? "Future"
                            : "No log"}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Context markers</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      {selectedSupercalendarRow.moodScore !== null && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-white/10 px-2 py-1">
                          <Smile className="h-3 w-3" /> Mood {selectedSupercalendarRow.moodScore.toFixed(1)}
                        </span>
                      )}
                      {selectedSupercalendarRow.hasSauna && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-amber-200">
                          <Flame className="h-3 w-3" /> Sauna
                        </span>
                      )}
                      {selectedSupercalendarRow.hasTravel && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-sky-200">
                          <Plane className="h-3 w-3" /> Travel
                        </span>
                      )}
                      {viceModeEnabled && selectedSupercalendarRow.weedUsed && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-lime-500/30 bg-lime-500/10 px-2 py-1 text-lime-200">
                          <Leaf className="h-3 w-3" /> Weed
                        </span>
                      )}
                      {selectedSupercalendarRow.moodScore === null &&
                        !selectedSupercalendarRow.hasSauna &&
                        !selectedSupercalendarRow.hasTravel &&
                        !(viceModeEnabled && selectedSupercalendarRow.weedUsed) && (
                          <span className="text-muted-foreground">No context markers.</span>
                        )}
                    </div>
                  </div>

                  <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Fitness sessions</p>
                    {selectedSupercalendarSessions.length === 0 ? (
                      <p className="mt-2 text-sm text-muted-foreground">No fitness sessions logged.</p>
                    ) : (
                      <div className="mt-2 space-y-2">
                        {selectedSupercalendarSessions.map((session) => (
                          <div
                            key={session.id}
                            className="rounded-lg border border-white/10 bg-black/30 px-2.5 py-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium">{formatProgramDayLabel(session.dayKey)}</span>
                              <span className="text-muted-foreground">{formatLegendLabel(session.sessionType)}</span>
                            </div>
                            <p className="mt-1 text-muted-foreground">
                              {session.gymId ? gymLabelMap.get(session.gymId) ?? "Unknown gym" : "No gym"} •{" "}
                              {session.quality ? formatLegendLabel(session.quality) : "No quality"}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Event context</p>
                    {selectedSupercalendarEvents.length === 0 ? (
                      <p className="mt-2 text-sm text-muted-foreground">No events logged.</p>
                    ) : (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {selectedSupercalendarEvents.map((event, index) => (
                          <span
                            key={`${event.id}-${index}`}
                            className="rounded-full border border-white/10 bg-black/30 px-2 py-0.5 text-[11px]"
                          >
                            {formatLegendLabel(event.id)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </SelectorSheet>
          </div>
        )}

        {!isLoading && !loadError && activeTab === "lifestyle" && (
          <div className="grid gap-4 lg:grid-cols-2">
            {dailyEventCounts.length === 0 ? (
              <Card className="border shadow-sm rounded-lg lg:col-span-2">
                <CardContent className="p-4 sm:p-6 text-sm text-muted-foreground">
                  No events logged in this range.
                </CardContent>
              </Card>
            ) : (
              <>
                {showCategoryShareChart ? (
                  <Card className="border shadow-sm rounded-lg">
                    <CardContent className="p-4 sm:p-6 space-y-4">
                      <div>
                        <h2 className="text-base font-semibold">Category share</h2>
                        <p className="text-sm text-foreground/70">
                          Distribution of logged events in this range.
                        </p>
                      </div>
                      <div className="h-44">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart margin={{ bottom: 16 }}>
                            <Tooltip {...tooltipBaseProps}
                            />
                            <Legend {...legendBaseProps} formatter={formatLegendLabel} />
                            <Pie
                              data={categoryShare}
                              dataKey="count"
                              nameKey="category"
                              innerRadius={50}
                              outerRadius={75}
                              paddingAngle={4}
                            >
                              <Label content={makeCenterLabel(String(categoryShareTotal), "events")} />
                              {categoryShare.map((entry) => (
                                <Cell key={entry.category} fill={entry.color} />
                              ))}
                            </Pie>
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                ) : null}

                {topEventsByCategory.map((category) => (
                  <Card key={category.category} className="border shadow-sm rounded-lg">
                    <CardContent className="p-4 sm:p-6 space-y-4">
                      <div>
                        <h2 className="text-base font-semibold">Top {category.label}</h2>
                        <p className="text-sm text-foreground/70">
                          Most frequent events in this category.
                        </p>
                      </div>
                      <div className="h-56">
                        {category.items.length === 0 ? (
                          <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                            No events logged in this category.
                          </div>
                        ) : (
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={category.items} layout="vertical">
                              <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                              <ChartXAxis type="number" tick={axisTick} allowDecimals={false} />
                              <ChartYAxis dataKey="label" type="category" width={140} tick={axisTick} />
                              <Tooltip {...tooltipBaseProps} />
                              <Bar dataKey="count" fill={category.color} radius={[6, 6, 6, 6]}>
                                <LabelList dataKey="count" {...barLabelPropsVertical} />
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}

                {viceModeEnabled && (
                  <>
                    <Card className="border shadow-sm rounded-lg">
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Weed usage rate</h2>
                          <p className="text-sm text-foreground/70">
                            Share of days used in this range.
                          </p>
                        </div>
                        <div className="flex items-center justify-between rounded-lg border border-border/60 p-4">
                          <div>
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">Days used</p>
                            <p className="text-2xl font-semibold">
                              {weedUsageSummary.daysUsed} / {weedUsageSummary.totalDays}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">Usage rate</p>
                            <p className={cn("text-2xl font-semibold", weedUsageToneClass)}>
                              {weedUsageSummary.usageRate !== null ? `${weedUsageSummary.usageRate}%` : "—"}
                            </p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>

                    <Card className="border shadow-sm rounded-lg">
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Weed streaks</h2>
                          <p className="text-sm text-foreground/70">
                            Consecutive days with usage logged.
                          </p>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="rounded-lg border border-border/60 p-4">
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">Current streak</p>
                            <p className="text-2xl font-semibold">{weedStreaks.current} days</p>
                          </div>
                          <div className="rounded-lg border border-border/60 p-4">
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">Longest streak</p>
                            <p className="text-2xl font-semibold">{weedStreaks.longest} days</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>

                    <Card className="border shadow-sm rounded-lg">
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Weed usage</h2>
                          <p className="text-sm text-foreground/70">
                            Usage distribution in this range.
                          </p>
                        </div>
                        <div className="h-60">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={weedUsage}>
                              <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                              <ChartXAxis dataKey="level" tick={axisTick} tickFormatter={formatLegendLabel} />
                              <ChartYAxis tick={axisTick} width={36} allowDecimals={false} />
                              <Tooltip {...tooltipBaseProps}
                              />
                              <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                                {weedUsage.map((entry) => (
                                  <Cell
                                    key={entry.level}
                                    fill={weedUsageColorMap[entry.level as keyof typeof weedUsageColorMap] ?? CHART_COLORS.negative}
                                  />
                                ))}
                              </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                      </CardContent>
                    </Card>

                    <Card className="border shadow-sm rounded-lg">
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Weekly weed score</h2>
                          <p className="text-sm text-foreground/70">
                            Average score per logged day (low → very high).
                          </p>
                        </div>
                        <div className="h-60">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={weedWeeklyScores}>
                              <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                              <ChartXAxis dataKey="week" tick={axisTick} tickFormatter={formatDateTick} />
                              <ChartYAxis tick={axisTick} width={36} domain={[0, 7]} />
                              <Tooltip {...tooltipBaseProps}
                                labelFormatter={(value) => formatDateTick(String(value))}
                              />
                              <Bar dataKey="avg" radius={[6, 6, 0, 0]}>
                                {weedWeeklyScores.map((entry) => (
                                  <Cell key={entry.week} fill={getWeedScoreBarColor(entry.avg)} />
                                ))}
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </CardContent>
                    </Card>

                    <Card className="border shadow-sm rounded-lg">
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Libido distribution</h2>
                          <p className="text-sm text-foreground/70">
                            Logged libido levels this range.
                          </p>
                        </div>
                        <div className="h-60">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={libidoUsage}>
                              <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                              <ChartXAxis dataKey="level" tick={axisTick} tickFormatter={formatLegendLabel} />
                              <ChartYAxis tick={axisTick} width={36} allowDecimals={false} />
                              <Tooltip {...tooltipBaseProps}
                              />
                              <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                                {libidoUsage.map((entry) => {
                                  const fill =
                                    entry.level === "high"
                                      ? CHART_COLORS.positive
                                      : entry.level === "medium"
                                        ? CHART_COLORS.neutral
                                        : CHART_COLORS.negative
                                  return <Cell key={entry.level} fill={fill} />
                                })}
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </CardContent>
                    </Card>

                    <Card className="border shadow-sm rounded-lg">
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Sex cadence</h2>
                          <p className="text-sm text-foreground/70">
                            Frequency, recency, and interval trend for this range.
                          </p>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          <div className="rounded-lg border border-border/60 p-3">
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">Total events</p>
                            <p className="text-lg font-semibold">{sexStats.total}</p>
                          </div>
                          <div className="rounded-lg border border-border/60 p-3">
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">Weekly avg</p>
                            <p className="text-lg font-semibold">
                              {sexStats.weeklyAvg !== null ? sexStats.weeklyAvg : "—"}
                            </p>
                          </div>
                          <div className="rounded-lg border border-border/60 p-3">
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">Monthly avg</p>
                            <p className="text-lg font-semibold">
                              {sexStats.monthlyAvg !== null ? sexStats.monthlyAvg : "—"}
                            </p>
                          </div>
                          <div className="rounded-lg border border-border/60 p-3">
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">Weeks logged</p>
                            <p className="text-lg font-semibold">{sexStats.weeksWithSex}</p>
                          </div>
                          <div className="rounded-lg border border-border/60 p-3">
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">Median gap</p>
                            <p className="text-lg font-semibold">
                              {sexCadenceStats.medianGapDays !== null ? `${Math.round(sexCadenceStats.medianGapDays)} days` : "—"}
                            </p>
                          </div>
                          <div className="rounded-lg border border-border/60 p-3">
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">Days since last</p>
                            <p className="text-lg font-semibold">
                              {sexCadenceStats.daysSinceLast !== null ? sexCadenceStats.daysSinceLast : "—"}
                            </p>
                          </div>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="rounded-lg border border-border/60 p-3">
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">Current weekly streak</p>
                            <p className="text-lg font-semibold">{sexCadenceStats.currentWeeklyStreak}</p>
                          </div>
                          <div className="rounded-lg border border-border/60 p-3">
                            <p className="text-xs uppercase tracking-wide text-muted-foreground">Longest weekly streak</p>
                            <p className="text-lg font-semibold">{sexCadenceStats.longestWeeklyStreak}</p>
                          </div>
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {sexCadenceStats.lastLoggedDate
                            ? `Last logged ${formatDateTick(sexCadenceStats.lastLoggedDate)} • Avg gap ${
                                sexCadenceStats.averageGapDays !== null ? `${sexCadenceStats.averageGapDays.toFixed(1)} days` : "—"
                              } • Range ${
                                sexCadenceStats.shortestGapDays !== null && sexCadenceStats.longestGapDays !== null
                                  ? `${sexCadenceStats.shortestGapDays}-${sexCadenceStats.longestGapDays} days`
                                  : "—"
                              }`
                            : "No recent events logged."}
                        </div>
                      </CardContent>
                    </Card>

                    <Card className="border shadow-sm rounded-lg">
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Sex frequency by week</h2>
                          <p className="text-sm text-foreground/70">
                            Weekly count of logged events.
                          </p>
                        </div>
                        <div className="h-60">
                          {sexWeeklyCounts.length === 0 ? (
                            <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                              No sex events logged.
                            </div>
                          ) : (
                            <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={sexWeeklyCounts}>
                              <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                              <ChartXAxis dataKey="week" tick={axisTick} tickFormatter={formatWeekRangeLabel} />
                              <ChartYAxis tick={axisTick} width={36} allowDecimals={false} />
                              <Tooltip {...tooltipBaseProps}
                                  labelFormatter={(value) => formatWeekRangeLabel(String(value))}
                                />
                                <Bar dataKey="count" fill={CHART_COLORS.primary} radius={[6, 6, 0, 0]} />
                              </BarChart>
                            </ResponsiveContainer>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  </>
                )}

                {socialMediaTrackingEnabled && (
                  <Card className="border shadow-sm rounded-lg lg:col-span-2">
                    <CardContent className="p-4 sm:p-6 space-y-4">
                      <div>
                        <h2 className="text-base font-semibold">Social media buckets</h2>
                        <p className="text-sm text-foreground/70">
                          Frequency of daily usage scores.
                        </p>
                      </div>
                      <div className="h-60">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={socialUsageBuckets}>
                            <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                            <ChartXAxis dataKey="bucket" tick={axisTick} />
                            <ChartYAxis tick={axisTick} width={36} allowDecimals={false} />
                            <Tooltip {...tooltipBaseProps} />
                            <Bar dataKey="count" fill={CHART_COLORS.primary} radius={[6, 6, 0, 0]}>
                              <LabelList dataKey="count" {...barLabelPropsHorizontal} />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </main>
  )
}
