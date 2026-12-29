"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react"
import useSWR, { useSWRConfig } from "swr"
import { ChevronLeft } from "lucide-react"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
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
import { cn } from "@/lib/utils"
import { formatDateForDB } from "@/lib/calendar-utils"
import type { WeedUsageValue } from "@/lib/weed"
import { dateStringToDate } from "@/lib/date-utils"
import { getEntriesForRange } from "@/app/actions/data-entries"
import { getWorkoutEntriesForRange, type WorkoutEntryRow } from "@/app/actions/workout-entries"
import { getLocationTagsForRange } from "@/app/actions/location-tags"
import { getAllMetroLinks, getPlaces, type MetroLinkRow, type PlaceRow } from "@/app/actions/places"
import { getGyms, type GymRow } from "@/app/actions/gyms"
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
import { computeMoodComposite } from "@/lib/mood-composite"
import { CITY_TYPE_OPTIONS, POI_SUBTYPE_OPTIONS } from "@/lib/places"
import { APP_BRAND } from "@/lib/brand"

type DataTabId = "overview" | "body_mind" | "training" | "lifestyle" | "snapshots" | "locations"

const TABS: { id: DataTabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "body_mind", label: "Body + Mind" },
  { id: "training", label: "Fitness" },
  { id: "lifestyle", label: "Lifestyle" },
  { id: "snapshots", label: "Snapshots" },
  { id: "locations", label: "Locations" },
]

type BodyMindSubTabId = "body" | "mind"
type SnapshotSubTabId = "weekly" | "monthly"
type LocationSubTabId = "hub" | "vacation" | "scores" | "pois" | "metro"

const BODY_MIND_SUB_TABS: { id: BodyMindSubTabId; label: string }[] = [
  { id: "body", label: "Body" },
  { id: "mind", label: "Mind" },
]

const SNAPSHOT_SUB_TABS: { id: SnapshotSubTabId; label: string }[] = [
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
]

const LOCATION_SUB_TABS: { id: LocationSubTabId; label: string }[] = [
  { id: "hub", label: "Data hub + frequency & presence" },
  { id: "vacation", label: "Vacation + destination" },
  { id: "scores", label: "Scores + quality" },
  { id: "pois", label: "POIs" },
  { id: "metro", label: "Metro + principal cities + analysis" },
]

const CHART_COLORS = {
  primary: "hsl(var(--magenta))",
  muted: "hsl(var(--muted-foreground))",
  positive: "hsl(var(--chart-positive))",
  neutral: "hsl(var(--chart-neutral))",
  negative: "hsl(var(--chart-negative))",
  info: "hsl(var(--chart-info))",
}

const AMENITY_EVENT_IDS = ["sauna", "hot_tub", "steam_room"] as const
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

const METRO_LIST_CAPS = {
  linkedCities: 8,
  topPlaces: 8,
  cityTypeHighlights: 4,
  poiSubtypes: 8,
  topPois: 6,
  frequentPlaces: 6,
  overnightPlaces: 6,
  vacationPlaces: 6,
  airportUsage: 6,
  livedPlaces: 6,
  unscoredPlaces: 6,
  comparisons: 5,
}

const WEED_SCORES: Record<string, number> = {
  low: 1,
  medium: 3,
  high: 5,
  wake_and_bake: 7,
}

const LIVABILITY_GRADE_ORDER = ["F", "D", "D+", "C-", "C", "C+", "B-", "B", "B+", "A-", "A", "A+"] as const
const LIVABILITY_GRADE_VALUES = new Map(
  LIVABILITY_GRADE_ORDER.map((grade, index) => [grade, index + 1])
)
const LIVABILITY_GRADE_BY_VALUE = new Map(
  LIVABILITY_GRADE_ORDER.map((grade, index) => [index + 1, grade])
)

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

const getPlacePersonalScore = (place: PlaceRow) => {
  const ratings = [
    place.rating_aesthetics,
    place.rating_walkability,
    place.rating_car_feasibility,
    place.rating_safety,
    place.rating_transit,
    place.rating_vibes,
    place.rating_likeability,
    place.rating_affordability,
    place.rating_weather,
  ].filter((value): value is number => typeof value === "number")
  if (ratings.length === 0) return null
  const avg = ratings.reduce((sum, value) => sum + value, 0) / ratings.length
  return {
    average: avg,
    score: Math.round((avg / 5) * 100),
  }
}

const getPersonalTierLabel = (score: number) => {
  if (score >= 80) return "Very good"
  if (score >= 75) return "Good"
  if (score >= 68) return "Solid"
  if (score >= 56) return "Mixed"
  if (score >= 48) return "Needs work"
  return "Probably not it"
}

const getPersonalScoreTone = (score: number | null) => {
  if (score === null) return "text-muted-foreground"
  if (score >= 85) return "text-emerald-400"
  if (score >= 75) return "text-lime-300"
  if (score >= 65) return "text-amber-300"
  if (score >= 55) return "text-orange-400"
  return "text-red-500"
}

const getLivabilityToneByValue = (value: number | null) => {
  if (value === null) return "text-muted-foreground"
  const grade = LIVABILITY_GRADE_BY_VALUE.get(Math.round(value)) ?? ""
  if (grade.startsWith("A")) return "text-emerald-400"
  if (grade.startsWith("B")) return "text-lime-300"
  if (grade.startsWith("C")) return "text-amber-300"
  if (grade.startsWith("D")) return "text-orange-400"
  return "text-red-500"
}

const getVacationScoreTone = (score: number | null) => {
  if (score === null) return "text-muted-foreground"
  if (score >= 9) return "text-cyan-300"
  if (score >= 7) return "text-sky-300"
  if (score >= 5) return "text-amber-300"
  return "text-orange-400"
}

const formatProgramDayLabel = (value: string) => {
  const map: Record<string, string> = {
    upper_a: "Upper A",
    lower_a: "Lower A",
    upper_b: "Upper B",
    lower_b: "Lower B",
    active_recovery: "Recovery",
    rest: "Rest",
  }
  return map[value] ?? formatLegendLabel(value)
}

const isNumber = (value: unknown): value is number => typeof value === "number" && !Number.isNaN(value)

const axisStyle = {
  tickLine: false,
  axisLine: { stroke: "hsl(var(--border))" },
}

const ChartXAxis = (props: XAxisProps) => <XAxis {...axisStyle} {...props} />
const ChartYAxis = (props: YAxisProps) => <YAxis {...axisStyle} {...props} />

type LocationsAnalyticsProps = {
  wrapContainer?: boolean
}

type RangeOption = 90 | 180 | 365
const ADAPTIVE_MAX_DAYS = 365
const MIN_DATA_POINTS = 7

export default function LocationsAnalytics({ wrapContainer = false }: LocationsAnalyticsProps) {
  const { moods, events } = useConfig()
  const { viceModeEnabled, calorieTrackingEnabled, appetiteTrackingEnabled, socialMediaTrackingEnabled } = useUserSettings()
  const searchParams = useSearchParams()
  const tabParam = searchParams.get("tab")
  const normalizedTabParam = tabParam?.toLowerCase()
  const [activeTab, setActiveTab] = useState<DataTabId>(() => {
    if (normalizedTabParam && TABS.some((tab) => tab.id === normalizedTabParam)) {
      return normalizedTabParam as DataTabId
    }
    return "locations"
  })
  const [bodyMindSubTab, setBodyMindSubTab] = useState<BodyMindSubTabId>("body")
  const [snapshotSubTab, setSnapshotSubTab] = useState<SnapshotSubTabId>("weekly")
  const [locationSubTab, setLocationSubTab] = useState<LocationSubTabId>("hub")
  const [rangeDays, setRangeDays] = useState<RangeOption>(90)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [ratingStateFilter, setRatingStateFilter] = useState<string>("all")
  const [ratingCityTypeFilter, setRatingCityTypeFilter] = useState<string>("all")
  const [metroAnalysisPrincipalId, setMetroAnalysisPrincipalId] = useState<string | null>(null)
  const [metroRatingCityTypeFilter, setMetroRatingCityTypeFilter] = useState<string>("all")
  const [metroShowAll, setMetroShowAll] = useState<Record<string, boolean>>({})
  const [principalCityOverrides, setPrincipalCityOverrides] = useState<string[]>([])
  const { mutate } = useSWRConfig()
  const hideLayout = !wrapContainer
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

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true)
    try {
      await Promise.all([
        mutate(["entries", fetchWindow.start, fetchWindow.end]),
        mutate(["workouts", fetchWindow.start, fetchWindow.end]),
        mutate(["location-tags", fetchWindow.start, fetchWindow.end]),
        mutate("places"),
        mutate("metro-links"),
        mutate("gyms"),
      ])
    } finally {
      setIsRefreshing(false)
    }
  }, [fetchWindow.end, fetchWindow.start, mutate])

  const toggleMetroShowAll = useCallback((key: string) => {
    setMetroShowAll((prev) => ({ ...prev, [key]: !prev[key] }))
  }, [])

  useEffect(() => {
    if (typeof window === "undefined") return
    const stored = window.localStorage.getItem("principalCityOverrides")
    if (!stored) return
    try {
      const parsed = JSON.parse(stored) as Record<string, boolean>
      const ids = Object.keys(parsed).filter((id) => parsed[id])
      setPrincipalCityOverrides(ids)
    } catch (error) {
      console.error("Failed to parse principal city overrides:", error)
    }
  }, [])

  const {
    data: entriesData,
    error: entriesError,
    isLoading: entriesLoading,
  } = useSWR(
    ["entries", fetchWindow.start, fetchWindow.end],
    () => getEntriesForRange(fetchWindow.start, fetchWindow.end),
    { revalidateOnFocus: false, dedupingInterval: 120000, keepPreviousData: true }
  )

  const {
    data: workoutData,
    error: workoutError,
    isLoading: workoutsLoading,
  } = useSWR(
    ["workouts", fetchWindow.start, fetchWindow.end],
    () => getWorkoutEntriesForRange(fetchWindow.start, fetchWindow.end),
    { revalidateOnFocus: false, dedupingInterval: 120000, keepPreviousData: true }
  )

  const {
    data: locationTagData,
    error: locationTagError,
    isLoading: locationTagsLoading,
  } = useSWR(
    ["location-tags", fetchWindow.start, fetchWindow.end],
    () => getLocationTagsForRange(fetchWindow.start, fetchWindow.end),
    { revalidateOnFocus: false, dedupingInterval: 120000, keepPreviousData: true }
  )

  const {
    data: placesData,
    error: placesError,
    isLoading: placesLoading,
  } = useSWR("places", () => getPlaces(), {
    revalidateOnFocus: false,
    dedupingInterval: 120000,
    keepPreviousData: true,
  })

  const {
    data: metroLinksData,
    error: metroLinksError,
    isLoading: metroLinksLoading,
  } = useSWR<MetroLinkRow[]>("metro-links", () => getAllMetroLinks(), {
    revalidateOnFocus: false,
    dedupingInterval: 120000,
    keepPreviousData: true,
  })

  const {
    data: gymsData,
    error: gymsError,
    isLoading: gymsLoading,
  } = useSWR("gyms", () => getGyms(), {
    revalidateOnFocus: false,
    dedupingInterval: 120000,
    keepPreviousData: true,
  })

  const entries = useMemo(() => entriesData ?? [], [entriesData])
  const workoutEntries = useMemo(() => workoutData ?? [], [workoutData])
  const locationTags = useMemo(() => locationTagData ?? [], [locationTagData])
  const locationCountByDate = useMemo(() => {
    const map = new Map<string, number>()
    locationTags.forEach((tag) => {
      if (!tag.date) return
      map.set(tag.date, (map.get(tag.date) ?? 0) + 1)
    })
    return map
  }, [locationTags])
  const places = useMemo(() => placesData ?? [], [placesData])
  const metroLinks = useMemo(
    () => (metroLinksData ?? []).filter((link) => link.city_id !== link.principal_city_id),
    [metroLinksData]
  )
  const gyms = useMemo(() => gymsData ?? [], [gymsData])
  const isLoading =
    entriesLoading ||
    workoutsLoading ||
    locationTagsLoading ||
    placesLoading ||
    metroLinksLoading ||
    gymsLoading
  const loadError =
    entriesError || workoutError || locationTagError || placesError || metroLinksError || gymsError
      ? "Unable to load data."
      : null

  const tabs = useMemo(
    () => (viceModeEnabled ? TABS : TABS.filter((tab) => tab.id !== "lifestyle")),
    [viceModeEnabled]
  )

  useEffect(() => {
    if (normalizedTabParam && TABS.some((tab) => tab.id === normalizedTabParam)) {
      setActiveTab(normalizedTabParam as DataTabId)
    }
  }, [normalizedTabParam])

  useEffect(() => {
    if (!tabs.find((tab) => tab.id === activeTab)) {
      setActiveTab("overview")
    }
  }, [activeTab, tabs])

  useEffect(() => {
    if (entriesError || workoutError || locationTagError || placesError || metroLinksError || gymsError) {
      console.error(
        "Failed to load data entries:",
        entriesError ?? workoutError ?? locationTagError ?? placesError ?? metroLinksError ?? gymsError
      )
    }
  }, [entriesError, workoutError, locationTagError, placesError, metroLinksError, gymsError])

  const activeLabel = useMemo(
    () => TABS.find((tab) => tab.id === activeTab)?.label ?? "Overview",
    [activeTab]
  )

  const moodCategoryMap = useMemo(() => {
    const map = new Map<string, "happy" | "neutral" | "bad">()
    moods.forEach((mood) => map.set(mood.id, mood.category))
    return map
  }, [moods])

  const placeMap = useMemo(() => {
    const map = new Map<string, PlaceRow>()
    places.forEach((place) => map.set(place.id, place))
    return map
  }, [places])

  const formatPlaceLabel = useCallback(
    (placeId: string) => {
      const chain: PlaceRow[] = []
      let cursor = placeMap.get(placeId)
      const visited = new Set<string>()
      while (cursor && !visited.has(cursor.id)) {
        chain.unshift(cursor)
        visited.add(cursor.id)
        cursor = cursor.parent_id ? placeMap.get(cursor.parent_id) : undefined
      }
      const state = [...chain].reverse().find((item) => item.place_type === "state")
      const city = [...chain].reverse().find((item) => item.place_type === "city")
      const borough = [...chain].reverse().find((item) => item.place_type === "borough")
      const current = chain[chain.length - 1]
      if (!current) return placeId
      if (current.place_type === "city") {
        return state ? `${current.name}, ${state.name}` : current.name
      }
      const pieces = [current.name]
      if (borough) pieces.push(borough.name)
      if (city) pieces.push(city.name)
      if (state) pieces.push(state.name)
      return pieces.join(", ")
    },
    [placeMap]
  )

  const ancestorChainMap = useMemo(() => {
    const map = new Map<string, PlaceRow[]>()
    const buildChain = (placeId: string) => {
      if (map.has(placeId)) return map.get(placeId) ?? []
      const chain: PlaceRow[] = []
      let cursor = placeMap.get(placeId)
      const visited = new Set<string>()
      while (cursor && !visited.has(cursor.id)) {
        chain.unshift(cursor)
        visited.add(cursor.id)
        cursor = cursor.parent_id ? placeMap.get(cursor.parent_id) : undefined
      }
      map.set(placeId, chain)
      return chain
    }
    places.forEach((place) => buildChain(place.id))
    return map
  }, [placeMap, places])

  const getAncestorChain = useCallback(
    (placeId: string) => ancestorChainMap.get(placeId) ?? [],
    [ancestorChainMap]
  )

  const vacationPlaceLookup = useMemo(() => {
    const lookup = new Map<string, boolean>()
    places.forEach((place) => {
      const chain = ancestorChainMap.get(place.id) ?? []
      lookup.set(place.id, chain.some((item) => item.is_vacation))
    })
    return lookup
  }, [ancestorChainMap, places])

  const vacationDatesFromLocations = useMemo(() => {
    const dates = new Set<string>()
    locationTags.forEach((tag) => {
      if (!tag.date) return
      if (vacationPlaceLookup.get(tag.place_id)) {
        dates.add(tag.date)
      }
    })
    return dates
  }, [locationTags, vacationPlaceLookup])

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
    vacationDatesFromLocations.forEach((date) => dates.add(date))
    vacationDatesFromEvents.forEach((date) => dates.add(date))
    return dates
  }, [vacationDatesFromLocations, vacationDatesFromEvents])

  const locationStats = useMemo(() => {
    if (locationTags.length === 0 || places.length === 0) {
      return {
        topPoiVisits: [] as { placeId: string; label: string; days: number }[],
        livedCityDays: [] as { placeId: string; label: string; days: number }[],
        nonHomeCityDays: [] as { placeId: string; label: string; days: number }[],
        homeBaseShare: [] as { label: string; count: number; color: string }[],
      }
    }

    const placeById = new Map<string, PlaceRow>()
    places.forEach((place) => placeById.set(place.id, place))
    const ancestorCache = new Map<string, PlaceRow[]>()
    const getAncestors = (placeId: string) => {
      const cached = ancestorCache.get(placeId)
      if (cached) return cached
      const chain: PlaceRow[] = []
      let cursor = placeById.get(placeId)
      const visited = new Set<string>()
      while (cursor && !visited.has(cursor.id)) {
        chain.push(cursor)
        visited.add(cursor.id)
        cursor = cursor.parent_id ? placeById.get(cursor.parent_id) : undefined
      }
      ancestorCache.set(placeId, chain)
      return chain
    }

    const dayMap = new Map<string, Set<string>>()
    const rangeStart = new Date()
    rangeStart.setDate(rangeStart.getDate() - (rangeDays - 1))
    const rangeStartKey = formatDateForDB(rangeStart)
    const rangeEndKey = todayKey
    locationTags.forEach((tag) => {
      if (!tag.date) return
      if (tag.date < rangeStartKey || tag.date > rangeEndKey) return
      if (!dayMap.has(tag.date)) {
        dayMap.set(tag.date, new Set())
      }
      dayMap.get(tag.date)?.add(tag.place_id)
    })

    const poiCounts = new Map<string, number>()
    const livedCityCounts = new Map<string, number>()
    const nonHomeCityCounts = new Map<string, number>()
    const homeBaseCounts = new Map<string, number>()

    dayMap.forEach((placeIds) => {
      const poiSet = new Set<string>()
      const livedCitySet = new Set<string>()
      const nonHomeCitySet = new Set<string>()
      const currentResidencySet = new Set<string>()

      placeIds.forEach((placeId) => {
        const place = placeById.get(placeId)
        if (!place) return
        if (place.place_type === "poi" && place.residency_status !== "current") {
          poiSet.add(place.id)
        }
        const chain = getAncestors(placeId)
        const city = chain.find(
          (item) => item.place_type === "borough" || item.place_type === "city"
        )
        const residency = chain.find((item) => item.residency_status)
        const currentResidency = chain.find((item) => item.residency_status === "current")
        if (city) {
          if (residency) {
            livedCitySet.add(city.id)
          } else {
            nonHomeCitySet.add(city.id)
          }
        }
        if (currentResidency) {
          currentResidencySet.add(currentResidency.id)
        }
      })

      poiSet.forEach((placeId) => poiCounts.set(placeId, (poiCounts.get(placeId) ?? 0) + 1))
      livedCitySet.forEach((placeId) => livedCityCounts.set(placeId, (livedCityCounts.get(placeId) ?? 0) + 1))
      nonHomeCitySet.forEach((placeId) => nonHomeCityCounts.set(placeId, (nonHomeCityCounts.get(placeId) ?? 0) + 1))

      if (currentResidencySet.size === 0) {
        homeBaseCounts.set("none", (homeBaseCounts.get("none") ?? 0) + 1)
      } else if (currentResidencySet.size === 1) {
        const [placeId] = Array.from(currentResidencySet)
        homeBaseCounts.set(placeId, (homeBaseCounts.get(placeId) ?? 0) + 1)
      } else {
        homeBaseCounts.set("multiple", (homeBaseCounts.get("multiple") ?? 0) + 1)
      }
    })

    const topPoiVisits = Array.from(poiCounts.entries())
      .map(([placeId, days]) => ({
        placeId,
        label: placeById.get(placeId)?.name ?? formatPlaceLabel(placeId),
        days,
      }))
      .sort((a, b) => b.days - a.days)
      .slice(0, 10)

    const livedCityDays = Array.from(livedCityCounts.entries())
      .map(([placeId, days]) => ({
        placeId,
        label: formatPlaceLabel(placeId),
        days,
      }))
      .sort((a, b) => b.days - a.days)
      .slice(0, 10)

    const nonHomeCityDays = Array.from(nonHomeCityCounts.entries())
      .map(([placeId, days]) => ({
        placeId,
        label: formatPlaceLabel(placeId),
        days,
      }))
      .sort((a, b) => b.days - a.days)
      .slice(0, 10)

    const palette = CATEGORICAL_COLORS
    let colorIndex = 0
    const homeBaseShare = Array.from(homeBaseCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([key, count]) => {
        if (key === "none") {
          return { label: "No home tagged", count, color: CHART_COLORS.muted }
        }
        if (key === "multiple") {
          return { label: "Multiple homes tagged", count, color: CHART_COLORS.neutral }
        }
        const color = palette[colorIndex % palette.length]
        colorIndex += 1
        return { label: formatPlaceLabel(key), count, color }
      })

    return {
      topPoiVisits,
      livedCityDays,
      nonHomeCityDays,
      homeBaseShare,
    }
  }, [formatPlaceLabel, locationTags, places, rangeDays, todayKey])

  const locationDateRange = useMemo(() => {
    const end = new Date()
    const start = new Date()
    start.setDate(end.getDate() - (rangeDays - 1))
    const days: string[] = []
    const cursor = new Date(start)
    while (cursor <= end) {
      days.push(formatDateForDB(cursor))
      cursor.setDate(cursor.getDate() + 1)
    }
    return days
  }, [rangeDays])

  const locationDayPlaceMap = useMemo(() => {
    const map = new Map<string, Set<string>>()
    if (locationTags.length === 0 || locationDateRange.length === 0) return map
    const startKey = locationDateRange[0]
    const endKey = locationDateRange[locationDateRange.length - 1]
    locationTags.forEach((tag) => {
      if (!tag.date) return
      if (tag.date < startKey || tag.date > endKey) return
      if (!map.has(tag.date)) {
        map.set(tag.date, new Set())
      }
      map.get(tag.date)?.add(tag.place_id)
    })
    return map
  }, [locationDateRange, locationTags])

  const dayTagSeries = useMemo(
    () =>
      locationDateRange.map((date) => ({
        date,
        count: locationDayPlaceMap.get(date)?.size ?? 0,
      })),
    [locationDateRange, locationDayPlaceMap]
  )

  const locationHeatmap = useMemo(() => {
    if (locationDateRange.length === 0) return { cells: [] as Array<{ date: string | null; count: number }> }
    const startOffset = (dateStringToDate(locationDateRange[0]).getDay() + 6) % 7
    const countByDate = new Map(dayTagSeries.map((entry) => [entry.date, entry.count]))
    const cells: Array<{ date: string | null; count: number }> = Array.from(
      { length: startOffset },
      () => ({ date: null, count: 0 })
    )
    locationDateRange.forEach((date) => {
      cells.push({ date, count: countByDate.get(date) ?? 0 })
    })
    return { cells }
  }, [dayTagSeries, locationDateRange])

  const maxDayTagCount = useMemo(
    () => dayTagSeries.reduce((max, item) => Math.max(max, item.count), 0),
    [dayTagSeries]
  )
  const totalTagCount = useMemo(
    () => dayTagSeries.reduce((sum, item) => sum + item.count, 0),
    [dayTagSeries]
  )
  const daysTaggedCount = useMemo(
    () => dayTagSeries.filter((item) => item.count > 0).length,
    [dayTagSeries]
  )

  const weekdayTagStats = useMemo(() => {
    const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    const totals = new Array(7).fill(0)
    const days = new Array(7).fill(0)
    const countByDate = new Map(dayTagSeries.map((entry) => [entry.date, entry.count]))
    locationDateRange.forEach((date) => {
      const dayIndex = (dateStringToDate(date).getDay() + 6) % 7
      days[dayIndex] += 1
      totals[dayIndex] += countByDate.get(date) ?? 0
    })
    return labels.map((label, index) => ({
      label,
      avg: days[index] ? Number((totals[index] / days[index]).toFixed(2)) : 0,
      total: totals[index],
      days: days[index],
    }))
  }, [dayTagSeries, locationDateRange])

  const placeVisitDays = useMemo(() => {
    const map = new Map<string, Set<string>>()
    locationDayPlaceMap.forEach((placeIds, date) => {
      placeIds.forEach((placeId) => {
        if (!map.has(placeId)) {
          map.set(placeId, new Set())
        }
        map.get(placeId)?.add(date)
      })
    })
    return map
  }, [locationDayPlaceMap])

  const placeVisitCounts = useMemo(() => {
    if (places.length === 0) return []
    return places.map((place) => {
      const days = placeVisitDays.get(place.id)?.size ?? 0
      const personal = getPlacePersonalScore(place)
      const grade = place.livability_grade as (typeof LIVABILITY_GRADE_ORDER)[number] | null
      const livabilityValue = grade ? LIVABILITY_GRADE_VALUES.get(grade) ?? null : null
      return {
        id: place.id,
        name: place.name,
        label: formatPlaceLabel(place.id),
        days,
        placeType: place.place_type,
        poiSubtype: place.poi_subtype ?? null,
        airportCode: place.airport_code ?? null,
        isVacation: Boolean(place.is_vacation),
        isDestination: Boolean(place.is_destination),
        isFrequent: Boolean(place.is_frequent),
        isOvernight: Boolean(place.is_overnight),
        personalScore: personal?.score ?? null,
        livabilityGrade: grade,
        livabilityValue,
        vacationScore: typeof place.vacation_score === "number" ? place.vacation_score : null,
      }
    })
  }, [formatPlaceLabel, placeVisitDays, places])

  const maxPlaceVisitDays = useMemo(
    () => placeVisitCounts.reduce((max, item) => Math.max(max, item.days), 0),
    [placeVisitCounts]
  )

  const topVisitedPlaces = useMemo(() => {
    return placeVisitCounts
      .filter((place) => place.days > 0)
      .sort((a, b) => b.days - a.days)
      .slice(0, 8)
  }, [placeVisitCounts])

  const locationNewRepeatStats = useMemo(() => {
    if (placeVisitDays.size === 0) {
      return { daysWithTags: 0, daysWithNew: 0, uniquePlaces: 0 }
    }
    const firstVisitDates = new Set<string>()
    placeVisitDays.forEach((dates) => {
      const sorted = Array.from(dates).sort()
      if (sorted[0]) firstVisitDates.add(sorted[0])
    })
    const daysWithTags = dayTagSeries.filter((item) => item.count > 0).length
    const daysWithNew = locationDateRange.filter((date) => firstVisitDates.has(date)).length
    return {
      daysWithTags,
      daysWithNew,
      uniquePlaces: placeVisitDays.size,
    }
  }, [dayTagSeries, locationDateRange, placeVisitDays])

  const vacationMonthlySeries = useMemo(() => {
    if (locationDateRange.length === 0) return []
    const map = new Map<string, { month: string; vacationDays: number; taggedDays: number }>()
    const tagCountMap = new Map(dayTagSeries.map((entry) => [entry.date, entry.count]))
    locationDateRange.forEach((date) => {
      const monthKey = date.slice(0, 7)
      const entry = map.get(monthKey) ?? { month: monthKey, vacationDays: 0, taggedDays: 0 }
      if ((tagCountMap.get(date) ?? 0) > 0) entry.taggedDays += 1
      if (vacationDates.has(date)) entry.vacationDays += 1
      map.set(monthKey, entry)
    })
    return Array.from(map.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((entry) => ({
        ...entry,
        label: formatMonthLabel(entry.month),
      }))
  }, [dayTagSeries, locationDateRange, vacationDates])

  const vacationDayCount = useMemo(
    () => locationDateRange.filter((date) => vacationDates.has(date)).length,
    [locationDateRange, vacationDates]
  )

  const uniqueTaggedPlacesCount = useMemo(() => placeVisitDays.size, [placeVisitDays])

  const vacationPlaceVisits = useMemo(() => {
    return placeVisitCounts
      .filter((place) => place.isVacation && place.days > 0)
      .sort((a, b) => b.days - a.days)
      .slice(0, 6)
  }, [placeVisitCounts])

  const cityTypeLabelMap = useMemo(() => {
    const map = new Map<string, string>()
    CITY_TYPE_OPTIONS.forEach((option) => map.set(option.value, option.label))
    return map
  }, [])

  const poiSubtypeLabelMap = useMemo(() => {
    const map = new Map<string, string>()
    POI_SUBTYPE_OPTIONS.forEach((option) => map.set(option.value, option.label))
    return map
  }, [])

  const poiSubtypeStats = useMemo(() => {
    const map = new Map<string, { subtype: string; label: string; count: number; days: number }>()
    places
      .filter((place) => place.place_type === "poi")
      .forEach((place) => {
        const subtype = place.poi_subtype ?? "other"
        const label = poiSubtypeLabelMap.get(subtype) ?? "Other"
        const entry = map.get(subtype) ?? { subtype, label, count: 0, days: 0 }
        entry.count += 1
        entry.days += placeVisitDays.get(place.id)?.size ?? 0
        map.set(subtype, entry)
      })
    return Array.from(map.values())
      .filter((entry) => entry.days > 0)
      .sort((a, b) => b.days - a.days)
  }, [placeVisitDays, places, poiSubtypeLabelMap])

  const maxPoiSubtypeDays = useMemo(
    () => poiSubtypeStats.reduce((max, entry) => Math.max(max, entry.days), 0),
    [poiSubtypeStats]
  )

  const poiUtilityDistribution = useMemo(() => {
    return LIVABILITY_GRADE_ORDER.slice()
      .reverse()
      .map((grade) => ({
        label: grade,
        count: places.filter(
          (place) => place.place_type === "poi" && place.livability_grade === grade
        ).length,
      }))
      .filter((entry) => entry.count > 0)
  }, [places])

  const airportUsage = useMemo(() => {
    return places
      .filter((place) => place.place_type === "poi" && place.poi_subtype === "airport")
      .map((place) => {
        const days = placeVisitDays.get(place.id)?.size ?? 0
        const label = place.airport_code ? `${place.airport_code} ${place.name}` : place.name
        return { id: place.id, label, days }
      })
      .filter((entry) => entry.days > 0)
      .sort((a, b) => b.days - a.days)
      .slice(0, 8)
  }, [placeVisitDays, places])

  const missingScoreCounts = useMemo(() => {
    const missingCityType = places.filter(
      (place) => ["city", "borough"].includes(place.place_type) && !place.city_type
    ).length
    const missingLivability = places.filter(
      (place) =>
        ["city", "borough", "neighborhood"].includes(place.place_type) && !place.livability_grade
    ).length
    return { missingCityType, missingLivability }
  }, [places])

  const unscoredVisitedPlaces = useMemo(() => {
    return places
      .filter((place) => ["city", "borough", "neighborhood"].includes(place.place_type))
      .map((place) => {
        const days = placeVisitDays.get(place.id)?.size ?? 0
        if (days === 0) return null
        const personal = getPlacePersonalScore(place)
        const hasLivability = Boolean(place.livability_grade)
        if (personal && hasLivability) return null
        return {
          id: place.id,
          label: formatPlaceLabel(place.id),
          days,
          placeType: place.place_type,
        }
      })
      .filter(
        (place): place is { id: string; label: string; days: number; placeType: PlaceRow["place_type"] } =>
          Boolean(place)
      )
      .sort((a, b) => b.days - a.days)
      .slice(0, 6)
  }, [formatPlaceLabel, placeVisitDays, places])

  const placeScorePoints = useMemo(() => {
    return places
      .filter((place) => ["city", "borough", "neighborhood"].includes(place.place_type))
      .map((place) => {
        const personal = getPlacePersonalScore(place)
        const grade = place.livability_grade as (typeof LIVABILITY_GRADE_ORDER)[number] | null
        const livabilityValue = grade ? LIVABILITY_GRADE_VALUES.get(grade) ?? null : null
        if (!personal || !livabilityValue) return null
        const chain = getAncestorChain(place.id)
        const cityAncestor = chain.find((item) => item.place_type === "city" || item.place_type === "borough")
        const stateAncestor = chain.find((item) => item.place_type === "state")
        const resolvedCityType = place.city_type ?? cityAncestor?.city_type ?? "unknown"
        const highPersonal = personal.score >= 75
        const highLivability = livabilityValue >= 8
        const color = highPersonal && highLivability
          ? CHART_COLORS.positive
          : highPersonal && !highLivability
            ? CHART_COLORS.neutral
            : !highPersonal && highLivability
              ? CHART_COLORS.info
              : CHART_COLORS.negative
        return {
          id: place.id,
          name: place.name,
          label: formatPlaceLabel(place.id),
          personal: personal.score,
          personalLabel: getPersonalTierLabel(personal.score),
          livability: livabilityValue,
          livabilityLabel: grade,
          cityType: resolvedCityType,
          placeType: place.place_type,
          stateId: stateAncestor?.id ?? null,
          stateLabel: stateAncestor?.name ?? "Unknown",
          color,
        }
      })
      .filter(Boolean) as {
      id: string
      name: string
      label: string
      personal: number
      personalLabel: string
      livability: number
      livabilityLabel: string
      cityType: string
      placeType: string
      stateId: string | null
      stateLabel: string
      color: string
    }[]
  }, [getAncestorChain, places])

  const placeScoreBubblePoints = useMemo(() => {
    return placeScorePoints.map((point) => {
      const days = placeVisitDays.get(point.id)?.size ?? 0
      return {
        ...point,
        days,
        size: Math.max(1, days),
      }
    })
  }, [placeScorePoints, placeVisitDays])

  const weightedScoreSummary = useMemo(() => {
    if (placeScorePoints.length === 0) return { personal: null, livability: null, weight: 0 }
    let personalTotal = 0
    let livabilityTotal = 0
    let weightTotal = 0
    placeScorePoints.forEach((point) => {
      const weight = placeVisitDays.get(point.id)?.size ?? 0
      if (weight === 0) return
      personalTotal += point.personal * weight
      livabilityTotal += point.livability * weight
      weightTotal += weight
    })
    if (weightTotal === 0) {
      const personalAvg = placeScorePoints.reduce((sum, point) => sum + point.personal, 0) / placeScorePoints.length
      const livAvg = placeScorePoints.reduce((sum, point) => sum + point.livability, 0) / placeScorePoints.length
      return {
        personal: Number(personalAvg.toFixed(1)),
        livability: Number(livAvg.toFixed(2)),
        weight: 0,
      }
    }
    return {
      personal: Number((personalTotal / weightTotal).toFixed(1)),
      livability: Number((livabilityTotal / weightTotal).toFixed(2)),
      weight: weightTotal,
    }
  }, [placeScorePoints, placeVisitDays])

  const cityTypeLadder = useMemo(() => {
    const map = new Map<string, { personalTotal: number; livabilityTotal: number; weight: number; count: number }>()
    placeScorePoints.forEach((point) => {
      if (point.cityType === "unknown") return
      const weight = placeVisitDays.get(point.id)?.size ?? 0
      if (weight === 0) return
      const entry = map.get(point.cityType) ?? { personalTotal: 0, livabilityTotal: 0, weight: 0, count: 0 }
      entry.personalTotal += point.personal * weight
      entry.livabilityTotal += point.livability * weight
      entry.weight += weight
      entry.count += 1
      map.set(point.cityType, entry)
    })
    return Array.from(map.entries())
      .map(([cityType, entry]) => ({
        cityType,
        label: cityTypeLabelMap.get(cityType) ?? "Unknown",
        avgPersonal: entry.weight ? Number((entry.personalTotal / entry.weight).toFixed(1)) : 0,
        avgLivability: entry.weight ? Number((entry.livabilityTotal / entry.weight).toFixed(2)) : 0,
        days: entry.weight,
        count: entry.count,
      }))
      .sort((a, b) => b.avgPersonal - a.avgPersonal)
  }, [cityTypeLabelMap, placeScorePoints, placeVisitDays])

  const topScoredPlaces = useMemo(() => {
    return placeScoreBubblePoints
      .slice()
      .sort((a, b) => b.personal - a.personal)
      .slice(0, 6)
  }, [placeScoreBubblePoints])

  const stateScoreRollups = useMemo(() => {
    const map = new Map<string, { personalTotal: number; livabilityTotal: number; weight: number; count: number }>()
    placeScorePoints.forEach((point) => {
      const chain = getAncestorChain(point.id)
      const state = chain.find((item) => item.place_type === "state")
      if (!state) return
      const weight = placeVisitDays.get(point.id)?.size ?? 0
      if (weight === 0) return
      const entry = map.get(state.id) ?? { personalTotal: 0, livabilityTotal: 0, weight: 0, count: 0 }
      entry.personalTotal += point.personal * weight
      entry.livabilityTotal += point.livability * weight
      entry.weight += weight
      entry.count += 1
      map.set(state.id, entry)
    })
    return Array.from(map.entries())
      .map(([stateId, entry]) => ({
        id: stateId,
        label: formatPlaceLabel(stateId),
        avgPersonal: entry.weight ? Number((entry.personalTotal / entry.weight).toFixed(1)) : 0,
        avgLivability: entry.weight ? Number((entry.livabilityTotal / entry.weight).toFixed(2)) : 0,
        days: entry.weight,
        count: entry.count,
      }))
      .sort((a, b) => (b.days - a.days) || (b.avgPersonal - a.avgPersonal))
      .slice(0, 6)
  }, [formatPlaceLabel, getAncestorChain, placeScorePoints, placeVisitDays])

  const maxStateRollupDays = useMemo(
    () => stateScoreRollups.reduce((max, entry) => Math.max(max, entry.days), 0),
    [stateScoreRollups]
  )

  const countyScoreRollups = useMemo(() => {
    const map = new Map<string, { personalTotal: number; livabilityTotal: number; weight: number; count: number }>()
    placeScorePoints.forEach((point) => {
      const chain = getAncestorChain(point.id)
      const county = chain.find((item) => item.place_type === "county")
      if (!county) return
      const weight = placeVisitDays.get(point.id)?.size ?? 0
      if (weight === 0) return
      const entry = map.get(county.id) ?? { personalTotal: 0, livabilityTotal: 0, weight: 0, count: 0 }
      entry.personalTotal += point.personal * weight
      entry.livabilityTotal += point.livability * weight
      entry.weight += weight
      entry.count += 1
      map.set(county.id, entry)
    })
    return Array.from(map.entries())
      .map(([countyId, entry]) => ({
        id: countyId,
        label: formatPlaceLabel(countyId),
        avgPersonal: entry.weight ? Number((entry.personalTotal / entry.weight).toFixed(1)) : 0,
        avgLivability: entry.weight ? Number((entry.livabilityTotal / entry.weight).toFixed(2)) : 0,
        days: entry.weight,
        count: entry.count,
      }))
      .sort((a, b) => (b.days - a.days) || (b.avgPersonal - a.avgPersonal))
      .slice(0, 6)
  }, [formatPlaceLabel, getAncestorChain, placeScorePoints, placeVisitDays])

  const maxCountyRollupDays = useMemo(
    () => countyScoreRollups.reduce((max, entry) => Math.max(max, entry.days), 0),
    [countyScoreRollups]
  )

  const metroLinkMap = useMemo(() => {
    const map = new Map<string, MetroLinkRow[]>()
    metroLinks.forEach((link) => {
      if (!map.has(link.city_id)) {
        map.set(link.city_id, [])
      }
      map.get(link.city_id)?.push(link)
    })
    return map
  }, [metroLinks])

  const metroPrincipalIds = useMemo(() => {
    const ids = new Set(metroLinks.map((link) => link.principal_city_id))
    principalCityOverrides.forEach((id) => ids.add(id))
    return ids
  }, [metroLinks, principalCityOverrides])

  const getNearestMetroLinks = useCallback(
    (placeId: string) => {
      const chain = getAncestorChain(placeId)
      for (let index = chain.length - 1; index >= 0; index -= 1) {
        const links = metroLinkMap.get(chain[index].id)
        if (links && links.length > 0) return links
      }
      return [] as MetroLinkRow[]
    },
    [getAncestorChain, metroLinkMap]
  )

  const resolveMetroPrincipals = useCallback(
    (placeId: string) => {
      const principals = new Set<string>()
      const chain = getAncestorChain(placeId)
      chain.forEach((item) => {
        if (metroPrincipalIds.has(item.id)) {
          principals.add(item.id)
        }
      })
      const queue: string[] = []
      getNearestMetroLinks(placeId).forEach((link) => {
        if (link.principal_city_id) queue.push(link.principal_city_id)
      })
      const visited = new Set<string>()
      while (queue.length > 0) {
        const current = queue.shift()
        if (!current || visited.has(current)) continue
        visited.add(current)
        principals.add(current)
        getNearestMetroLinks(current).forEach((link) => {
          if (link.principal_city_id && !visited.has(link.principal_city_id)) {
            queue.push(link.principal_city_id)
          }
        })
      }
      return principals
    },
    [getAncestorChain, getNearestMetroLinks, metroPrincipalIds]
  )

  const isInPrincipalCore = useCallback(
    (placeId: string, principalId: string) =>
      getAncestorChain(placeId).some((item) => item.id === principalId),
    [getAncestorChain]
  )

  const getPlaceCityAnchor = useCallback(
    (placeId: string) => {
      const chain = getAncestorChain(placeId)
      for (let index = chain.length - 1; index >= 0; index -= 1) {
        const item = chain[index]
        if (item.place_type === "city" || item.place_type === "borough") return item
      }
      for (let index = chain.length - 1; index >= 0; index -= 1) {
        const item = chain[index]
        if (item.place_type === "county") return item
      }
      return chain[chain.length - 1] ?? null
    },
    [getAncestorChain]
  )

  const metroPrincipalsByScoredPlace = useMemo(() => {
    const map = new Map<string, Set<string>>()
    placeScorePoints.forEach((point) => {
      map.set(point.id, resolveMetroPrincipals(point.id))
    })
    return map
  }, [placeScorePoints, resolveMetroPrincipals])

  const metroPlaceMembership = useMemo(() => {
    const map = new Map<string, { principals: Set<string>; corePrincipals: Set<string> }>()
    places.forEach((place) => {
      const principals = resolveMetroPrincipals(place.id)
      const corePrincipals = new Set<string>()
      principals.forEach((principalId) => {
        if (isInPrincipalCore(place.id, principalId)) {
          corePrincipals.add(principalId)
        }
      })
      map.set(place.id, { principals, corePrincipals })
    })
    return map
  }, [isInPrincipalCore, places, resolveMetroPrincipals])

  const metroPrincipalStats = useMemo(() => {
    if (metroLinks.length === 0) return []
    const map = new Map<string, { principalId: string; suburbCount: number; satelliteCount: number; totalCount: number }>()
    metroLinks.forEach((link) => {
      const entry = map.get(link.principal_city_id) ?? {
        principalId: link.principal_city_id,
        suburbCount: 0,
        satelliteCount: 0,
        totalCount: 0,
      }
      if (link.relation_type === "suburb") {
        entry.suburbCount += 1
      } else {
        entry.satelliteCount += 1
      }
      entry.totalCount += 1
      map.set(link.principal_city_id, entry)
    })
    return Array.from(map.values())
      .map((entry) => ({
        ...entry,
        label: formatPlaceLabel(entry.principalId),
        suburbShare: entry.totalCount ? entry.suburbCount / entry.totalCount : 0,
        satelliteShare: entry.totalCount ? entry.satelliteCount / entry.totalCount : 0,
      }))
      .sort((a, b) => b.totalCount - a.totalCount)
      .slice(0, 6)
  }, [formatPlaceLabel, metroLinks])

  const metroCoverageAll = useMemo(() => {
    if (metroLinks.length === 0 || locationDayPlaceMap.size === 0) return []
    const coverageMap = new Map<
      string,
      { coreDays: Set<string>; linkedDays: Set<string>; totalDays: Set<string> }
    >()
    const ensureEntry = (principalId: string) => {
      if (!coverageMap.has(principalId)) {
        coverageMap.set(principalId, {
          coreDays: new Set<string>(),
          linkedDays: new Set<string>(),
          totalDays: new Set<string>(),
        })
      }
      return coverageMap.get(principalId)!
    }
    locationDayPlaceMap.forEach((placeIds, date) => {
      placeIds.forEach((placeId) => {
        const principals = resolveMetroPrincipals(placeId)
        if (principals.size === 0) return
        principals.forEach((principalId) => {
          const entry = ensureEntry(principalId)
          const isCore = isInPrincipalCore(placeId, principalId)
          if (isCore) {
            entry.coreDays.add(date)
          } else {
            entry.linkedDays.add(date)
          }
          entry.totalDays.add(date)
        })
      })
    })
    return Array.from(coverageMap.entries())
      .map(([principalId, entry]) => {
        let linkedDays = 0
        entry.linkedDays.forEach((date) => {
          if (!entry.coreDays.has(date)) linkedDays += 1
        })
        const totalDays = entry.totalDays.size
        return {
          principalId,
          label: formatPlaceLabel(principalId),
          totalDays,
          coreDays: entry.coreDays.size,
          linkedDays,
          share: daysTaggedCount ? Number(((totalDays / daysTaggedCount) * 100).toFixed(1)) : 0,
        }
      })
      .sort((a, b) => b.totalDays - a.totalDays)
  }, [
    daysTaggedCount,
    formatPlaceLabel,
    isInPrincipalCore,
    locationDayPlaceMap,
    metroLinks,
    resolveMetroPrincipals,
  ])

  const metroCoverageStats = useMemo(() => metroCoverageAll.slice(0, 6), [metroCoverageAll])

  const metroScoreBreakdown = useMemo(() => {
    if (metroLinks.length === 0) return []
    const scoreById = new Map(placeScorePoints.map((point) => [point.id, point]))
    const coverageMap = new Map(metroCoverageAll.map((entry) => [entry.principalId, entry]))
    const principalIds = new Set(metroLinks.map((link) => link.principal_city_id))
    const results: Array<{
      principalId: string
      label: string
      corePersonal: number | null
      coreLivability: number | null
      coreScoreDays: number
      linkedPersonal: number | null
      linkedLivability: number | null
      linkedScoreDays: number
      coreTagDays: number
      linkedTagDays: number
      totalTagDays: number
      cityPersonal: number | null
      cityLivability: number | null
    }> = []
    principalIds.forEach((principalId) => {
      const principalScore = scoreById.get(principalId) ?? null
      let corePersonalTotal = 0
      let coreLivabilityTotal = 0
      let coreWeightTotal = 0
      let linkedPersonalTotal = 0
      let linkedLivabilityTotal = 0
      let linkedWeightTotal = 0
      placeScorePoints.forEach((point) => {
        const principals = metroPrincipalsByScoredPlace.get(point.id)
        if (!principals?.has(principalId)) return
        const weight = placeVisitDays.get(point.id)?.size ?? 0
        if (weight === 0) return
        const isCore = isInPrincipalCore(point.id, principalId)
        if (isCore) {
          corePersonalTotal += point.personal * weight
          coreLivabilityTotal += point.livability * weight
          coreWeightTotal += weight
        } else {
          linkedPersonalTotal += point.personal * weight
          linkedLivabilityTotal += point.livability * weight
          linkedWeightTotal += weight
        }
      })
      const coverage = coverageMap.get(principalId)
      const coreTagDays = coverage?.coreDays ?? 0
      const linkedTagDays = coverage?.linkedDays ?? 0
      const totalTagDays = coverage?.totalDays ?? coreTagDays + linkedTagDays
      if (coreTagDays === 0 && linkedTagDays === 0 && coreWeightTotal === 0 && linkedWeightTotal === 0) {
        return
      }
      results.push({
        principalId,
        label: formatPlaceLabel(principalId),
        corePersonal: coreWeightTotal
          ? Number((corePersonalTotal / coreWeightTotal).toFixed(1))
          : (principalScore?.personal ?? null),
        coreLivability: coreWeightTotal
          ? Number((coreLivabilityTotal / coreWeightTotal).toFixed(2))
          : (principalScore?.livability ?? null),
        coreScoreDays: coreWeightTotal,
        linkedPersonal: linkedWeightTotal ? Number((linkedPersonalTotal / linkedWeightTotal).toFixed(1)) : null,
        linkedLivability: linkedWeightTotal ? Number((linkedLivabilityTotal / linkedWeightTotal).toFixed(2)) : null,
        linkedScoreDays: linkedWeightTotal,
        coreTagDays,
        linkedTagDays,
        totalTagDays,
        cityPersonal: principalScore?.personal ?? null,
        cityLivability: principalScore?.livability ?? null,
      })
    })
    return results.sort((a, b) => b.totalTagDays - a.totalTagDays)
  }, [
    formatPlaceLabel,
    isInPrincipalCore,
    metroCoverageAll,
    metroLinks,
    metroPrincipalsByScoredPlace,
    placeScorePoints,
    placeVisitDays,
  ])

  const metroScoreBreakdownTop = useMemo(() => metroScoreBreakdown.slice(0, 6), [metroScoreBreakdown])

  const metroScoreBreakdownMap = useMemo(() => {
    const map = new Map<string, (typeof metroScoreBreakdown)[number]>()
    metroScoreBreakdown.forEach((entry) => map.set(entry.principalId, entry))
    return map
  }, [metroScoreBreakdown])

  const metroAnalysisMap = useMemo(() => {
    const analysis = new Map<
      string,
      {
        principalId: string
        label: string
        coreDaySet: Set<string>
        linkedDaySet: Set<string>
        totalDaySet: Set<string>
        dayTagCounts: Map<string, number>
        uniquePlaceIds: Set<string>
        uniqueCityIds: Set<string>
        linkedCityDayMap: Map<string, Set<string>>
      }
    >()
    const principalIds = Array.from(metroPrincipalIds)
    const ensureEntry = (principalId: string) => {
      if (!analysis.has(principalId)) {
        analysis.set(principalId, {
          principalId,
          label: formatPlaceLabel(principalId),
          coreDaySet: new Set<string>(),
          linkedDaySet: new Set<string>(),
          totalDaySet: new Set<string>(),
          dayTagCounts: new Map<string, number>(),
          uniquePlaceIds: new Set<string>(),
          uniqueCityIds: new Set<string>(),
          linkedCityDayMap: new Map<string, Set<string>>(),
        })
      }
      return analysis.get(principalId)!
    }

    principalIds.forEach((principalId) => ensureEntry(principalId))

    locationDayPlaceMap.forEach((placeIds, date) => {
      placeIds.forEach((placeId) => {
        const membership = metroPlaceMembership.get(placeId)
        if (!membership || membership.principals.size === 0) return
        const anchor = getPlaceCityAnchor(placeId)
        const anchorId = anchor?.id ?? placeId
        membership.principals.forEach((principalId) => {
          const entry = ensureEntry(principalId)
          entry.totalDaySet.add(date)
          entry.dayTagCounts.set(date, (entry.dayTagCounts.get(date) ?? 0) + 1)
          const isCore = membership.corePrincipals.has(principalId)
          if (isCore) {
            entry.coreDaySet.add(date)
          } else {
            entry.linkedDaySet.add(date)
            const cityDays = entry.linkedCityDayMap.get(anchorId) ?? new Set<string>()
            cityDays.add(date)
            entry.linkedCityDayMap.set(anchorId, cityDays)
          }
          entry.uniquePlaceIds.add(placeId)
          entry.uniqueCityIds.add(anchorId)
        })
      })
    })

    return analysis
  }, [
    formatPlaceLabel,
    getPlaceCityAnchor,
    locationDayPlaceMap,
    metroPlaceMembership,
    metroPrincipalIds,
  ])

  const metroPrincipalList = useMemo(() => {
    if (metroLinks.length === 0) return []
    const map = new Map<string, string>()
    metroLinks.forEach((link) => {
      map.set(link.principal_city_id, formatPlaceLabel(link.principal_city_id))
    })
    return Array.from(map.entries())
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label))
  }, [formatPlaceLabel, metroLinks])

  useEffect(() => {
    if (metroPrincipalList.length === 0) {
      if (metroAnalysisPrincipalId) setMetroAnalysisPrincipalId(null)
      return
    }
    const exists = metroAnalysisPrincipalId
      ? metroPrincipalList.some((entry) => entry.id === metroAnalysisPrincipalId)
      : false
    if (exists) return
    const fallback = metroCoverageStats[0]?.principalId ?? metroPrincipalList[0].id
    setMetroAnalysisPrincipalId(fallback)
  }, [metroAnalysisPrincipalId, metroCoverageStats, metroPrincipalList])

  const selectedMetroAnalysis = useMemo(() => {
    if (!metroAnalysisPrincipalId) return null
    return metroAnalysisMap.get(metroAnalysisPrincipalId) ?? null
  }, [metroAnalysisMap, metroAnalysisPrincipalId])

  const selectedMetroScore = useMemo(() => {
    if (!metroAnalysisPrincipalId) return null
    return metroScoreBreakdownMap.get(metroAnalysisPrincipalId) ?? null
  }, [metroAnalysisPrincipalId, metroScoreBreakdownMap])

  const selectedMetroSummary = useMemo(() => {
    if (!selectedMetroAnalysis) return null
    let linkedDays = 0
    selectedMetroAnalysis.linkedDaySet.forEach((date) => {
      if (!selectedMetroAnalysis.coreDaySet.has(date)) linkedDays += 1
    })
    const totalDays = selectedMetroAnalysis.totalDaySet.size
    return {
      totalDays,
      coreDays: selectedMetroAnalysis.coreDaySet.size,
      linkedDays,
      uniquePlaces: selectedMetroAnalysis.uniquePlaceIds.size,
      uniqueCities: selectedMetroAnalysis.uniqueCityIds.size,
    }
  }, [selectedMetroAnalysis])

  const selectedMetroWeekdayStats = useMemo(() => {
    if (!selectedMetroAnalysis) return []
    const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    const totals = new Array(7).fill(0)
    const days = new Array(7).fill(0)
    locationDateRange.forEach((date) => {
      const dayIndex = (dateStringToDate(date).getDay() + 6) % 7
      days[dayIndex] += 1
      totals[dayIndex] += selectedMetroAnalysis.dayTagCounts.get(date) ?? 0
    })
    return labels.map((label, index) => ({
      label,
      avg: days[index] ? Number((totals[index] / days[index]).toFixed(2)) : 0,
      total: totals[index],
      days: days[index],
    }))
  }, [locationDateRange, selectedMetroAnalysis])

  const selectedMetroMonthlySeries = useMemo(() => {
    if (!selectedMetroAnalysis) return []
    const map = new Map<string, { month: string; coreDays: number; linkedDays: number; totalDays: number }>()
    locationDateRange.forEach((date) => {
      const monthKey = date.slice(0, 7)
      const entry = map.get(monthKey) ?? { month: monthKey, coreDays: 0, linkedDays: 0, totalDays: 0 }
      if (selectedMetroAnalysis.totalDaySet.has(date)) {
        entry.totalDays += 1
      }
      if (selectedMetroAnalysis.coreDaySet.has(date)) {
        entry.coreDays += 1
      }
      if (selectedMetroAnalysis.linkedDaySet.has(date) && !selectedMetroAnalysis.coreDaySet.has(date)) {
        entry.linkedDays += 1
      }
      map.set(monthKey, entry)
    })
    return Array.from(map.values())
      .filter((entry) => entry.totalDays > 0)
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((entry) => ({
        ...entry,
        label: formatMonthLabel(entry.month),
      }))
  }, [locationDateRange, selectedMetroAnalysis])

  const selectedMetroNewRepeatStats = useMemo(() => {
    if (!selectedMetroAnalysis || !metroAnalysisPrincipalId) {
      return { daysWithTags: 0, daysWithNew: 0 }
    }
    const firstVisitDates = new Set<string>()
    placeVisitDays.forEach((dates, placeId) => {
      const membership = metroPlaceMembership.get(placeId)
      if (!membership?.principals.has(metroAnalysisPrincipalId)) return
      const sorted = Array.from(dates).sort()
      if (sorted[0]) firstVisitDates.add(sorted[0])
    })
    let daysWithNew = 0
    selectedMetroAnalysis.totalDaySet.forEach((date) => {
      if (firstVisitDates.has(date)) daysWithNew += 1
    })
    return {
      daysWithTags: selectedMetroAnalysis.totalDaySet.size,
      daysWithNew,
    }
  }, [metroAnalysisPrincipalId, metroPlaceMembership, placeVisitDays, selectedMetroAnalysis])

  const selectedMetroPlaceSets = useMemo(() => {
    const core = new Set<string>()
    const linked = new Set<string>()
    if (!metroAnalysisPrincipalId) return { core, linked, all: new Set<string>() }
    places.forEach((place) => {
      const membership = metroPlaceMembership.get(place.id)
      if (!membership) return
      if (membership.corePrincipals.has(metroAnalysisPrincipalId)) {
        core.add(place.id)
      } else if (membership.principals.has(metroAnalysisPrincipalId)) {
        linked.add(place.id)
      }
    })
    return { core, linked, all: new Set<string>([...core, ...linked]) }
  }, [metroAnalysisPrincipalId, metroPlaceMembership, places])

  const selectedMetroCorePlaces = useMemo(
    () => places.filter((place) => selectedMetroPlaceSets.core.has(place.id)),
    [places, selectedMetroPlaceSets]
  )

  const selectedMetroLinkedPlaces = useMemo(
    () => places.filter((place) => selectedMetroPlaceSets.linked.has(place.id)),
    [places, selectedMetroPlaceSets]
  )

  const selectedMetroTopPlaces = useMemo(() => {
    if (!metroAnalysisPrincipalId) return []
    return placeVisitCounts
      .filter((place) => selectedMetroPlaceSets.all.has(place.id))
      .map((place) => ({
        ...place,
        isCore: selectedMetroPlaceSets.core.has(place.id),
      }))
      .sort((a, b) => (b.days - a.days) || a.label.localeCompare(b.label))
  }, [metroAnalysisPrincipalId, placeVisitCounts, selectedMetroPlaceSets])

  const selectedMetroLinkedCityNetworkCount = useMemo(() => {
    if (!metroAnalysisPrincipalId) return 0
    return places.filter((place) => {
      if (!["city", "borough"].includes(place.place_type)) return false
      const membership = metroPlaceMembership.get(place.id)
      return Boolean(
        membership?.principals.has(metroAnalysisPrincipalId) &&
          !membership.corePrincipals.has(metroAnalysisPrincipalId)
      )
    }).length
  }, [metroAnalysisPrincipalId, metroPlaceMembership, places])

  const selectedMetroLinkedCities = useMemo(() => {
    if (!metroAnalysisPrincipalId) return []
    const principalId = metroAnalysisPrincipalId
    const dayMap = selectedMetroAnalysis?.linkedCityDayMap ?? new Map<string, Set<string>>()
    return places
      .filter((place) => ["city", "borough"].includes(place.place_type))
      .filter((place) => {
        if (place.id === principalId) return false
        const membership = metroPlaceMembership.get(place.id)
        return Boolean(
          membership?.principals.has(principalId) && !membership.corePrincipals.has(principalId)
        )
      })
      .map((place) => {
        const resolveCountyLabel = (placeId: string) => {
          const chain = getAncestorChain(placeId)
          const county = chain.find((item) => item.place_type === "county")
          const state = chain.find((item) => item.place_type === "state")
          if (!county) return null
          return `${county.name} County${state ? `, ${state.name}` : ""}`
        }
        const nearestLinks = getNearestMetroLinks(place.id)
        const directLink = nearestLinks.find(
          (link) => link.principal_city_id === principalId && link.city_id === place.id
        )
        const fallbackLink = nearestLinks.find((link) => link.principal_city_id === principalId)
        const immediateLink = nearestLinks[0]
        let countyLabel = resolveCountyLabel(place.id)
        if (!countyLabel && fallbackLink?.city_id) {
          countyLabel = resolveCountyLabel(fallbackLink.city_id)
        }
        if (!countyLabel && immediateLink?.city_id) {
          countyLabel = resolveCountyLabel(immediateLink.city_id)
        }
        const relationType = directLink?.relation_type ?? immediateLink?.relation_type ?? "suburb"
        let viaLabel: string | null = null
        let linkType: "direct" | "fallback" | "chained" = "direct"
        if (directLink) {
          viaLabel = "Direct link"
        } else if (fallbackLink && fallbackLink.city_id !== place.id) {
          viaLabel = `Link via ${formatPlaceLabel(fallbackLink.city_id)}`
          linkType = "fallback"
        } else if (immediateLink?.principal_city_id && immediateLink.principal_city_id !== principalId) {
          viaLabel = `Link via ${formatPlaceLabel(immediateLink.principal_city_id)}`
          linkType = "chained"
        }
        return {
          id: place.id,
          label: formatPlaceLabel(place.id),
          days: dayMap.get(place.id)?.size ?? 0,
          relationType,
          viaLabel,
          linkType,
          countyLabel,
        }
      })
      .sort((a, b) => (b.days - a.days) || a.label.localeCompare(b.label))
  }, [
    formatPlaceLabel,
    getAncestorChain,
    getNearestMetroLinks,
    metroAnalysisPrincipalId,
    metroPlaceMembership,
    places,
    selectedMetroAnalysis,
  ])

  const selectedMetroNetworkCounts = useMemo(() => {
    const counts = {
      boroughs: 0,
      neighborhoods: 0,
      pois: 0,
      cities: 0,
    }
    selectedMetroCorePlaces.forEach((place) => {
      if (place.place_type === "borough") counts.boroughs += 1
      if (place.place_type === "neighborhood") counts.neighborhoods += 1
      if (place.place_type === "poi") counts.pois += 1
      if (place.place_type === "city") counts.cities += 1
    })
    return counts
  }, [selectedMetroCorePlaces])

  const selectedMetroRatingSeries = useMemo(() => {
    if (!metroAnalysisPrincipalId) return []
    const keys: { key: keyof PlaceRow; label: string }[] = [
      { key: "rating_aesthetics", label: "Aesthetics" },
      { key: "rating_walkability", label: "Walkability" },
      { key: "rating_car_feasibility", label: "Car feasibility" },
      { key: "rating_safety", label: "Safety" },
      { key: "rating_transit", label: "Public transportation" },
      { key: "rating_vibes", label: "Vibes" },
      { key: "rating_likeability", label: "Likeability" },
      { key: "rating_affordability", label: "Affordability" },
      { key: "rating_weather", label: "Weather" },
    ]
    const coreTotals = keys.map(() => ({ sum: 0, weight: 0 }))
    const linkedTotals = keys.map(() => ({ sum: 0, weight: 0 }))
    places.forEach((place) => {
      if (!["city", "borough", "neighborhood"].includes(place.place_type)) return
      const membership = metroPlaceMembership.get(place.id)
      if (!membership?.principals.has(metroAnalysisPrincipalId)) return
      const weight = placeVisitDays.get(place.id)?.size ?? 0
      if (weight === 0) return
      const isCore = membership.corePrincipals.has(metroAnalysisPrincipalId)
      keys.forEach((item, index) => {
        const value = place[item.key]
        if (typeof value !== "number") return
        if (isCore) {
          coreTotals[index].sum += value * weight
          coreTotals[index].weight += weight
        } else {
          linkedTotals[index].sum += value * weight
          linkedTotals[index].weight += weight
        }
      })
    })
    return keys.map((item, index) => ({
      label: item.label,
      core: coreTotals[index].weight ? Number((coreTotals[index].sum / coreTotals[index].weight).toFixed(2)) : 0,
      linked: linkedTotals[index].weight
        ? Number((linkedTotals[index].sum / linkedTotals[index].weight).toFixed(2))
        : 0,
      hasCore: coreTotals[index].weight > 0,
      hasLinked: linkedTotals[index].weight > 0,
    }))
  }, [metroAnalysisPrincipalId, metroPlaceMembership, placeVisitDays, places])

  const metroRatingComponentAverages = useMemo(() => {
    if (!metroAnalysisPrincipalId) return []
    const keys: { key: keyof PlaceRow; label: string }[] = [
      { key: "rating_aesthetics", label: "Aesthetics" },
      { key: "rating_walkability", label: "Walkability" },
      { key: "rating_car_feasibility", label: "Car feasibility" },
      { key: "rating_safety", label: "Safety" },
      { key: "rating_transit", label: "Public transportation" },
      { key: "rating_vibes", label: "Vibes" },
      { key: "rating_likeability", label: "Likeability" },
      { key: "rating_affordability", label: "Affordability" },
      { key: "rating_weather", label: "Weather" },
    ]
    const filteredPlaces = places.filter((place) => {
      if (!["city", "borough", "neighborhood"].includes(place.place_type)) return false
      if (!selectedMetroPlaceSets.all.has(place.id)) return false
      const chain = getAncestorChain(place.id)
      const cityAncestor = chain.find((item) => item.place_type === "city" || item.place_type === "borough")
      const resolvedCityType = place.city_type ?? cityAncestor?.city_type ?? "unknown"
      if (metroRatingCityTypeFilter !== "all" && resolvedCityType !== metroRatingCityTypeFilter) return false
      return true
    })
    return keys.map((item) => {
      const values = filteredPlaces
        .map((place) => place[item.key])
        .filter((value): value is number => typeof value === "number")
      const avg = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0
      return {
        label: item.label,
        avg: Number(avg.toFixed(2)),
      }
    })
  }, [
    getAncestorChain,
    metroAnalysisPrincipalId,
    metroRatingCityTypeFilter,
    places,
    selectedMetroPlaceSets,
  ])

  const metroCityTypeOptions = useMemo(() => {
    if (!metroAnalysisPrincipalId) return []
    const set = new Set<string>()
    places.forEach((place) => {
      if (!["city", "borough", "neighborhood"].includes(place.place_type)) return
      if (!selectedMetroPlaceSets.all.has(place.id)) return
      const chain = getAncestorChain(place.id)
      const cityAncestor = chain.find((item) => item.place_type === "city" || item.place_type === "borough")
      const resolvedCityType = place.city_type ?? cityAncestor?.city_type ?? "unknown"
      if (resolvedCityType !== "unknown") {
        set.add(resolvedCityType)
      }
    })
    return CITY_TYPE_OPTIONS.filter((option) => set.has(option.value))
  }, [getAncestorChain, metroAnalysisPrincipalId, places, selectedMetroPlaceSets])

  useEffect(() => {
    if (metroRatingCityTypeFilter === "all") return
    const exists = metroCityTypeOptions.some((option) => option.value === metroRatingCityTypeFilter)
    if (!exists) setMetroRatingCityTypeFilter("all")
  }, [metroCityTypeOptions, metroRatingCityTypeFilter])

  const metroCityTypeHighlights = useMemo(() => {
    if (!metroAnalysisPrincipalId) return []
    const map = new Map<
      string,
      {
        cityType: string
        label: string
        places: Array<{
          id: string
          label: string
          placeType: string
          personal: number | null
          livability: number | null
          livabilityLabel: string
          days: number
          isCore: boolean
          countyLabel: string | null
        }>
        totalDays: number
      }
    >()
    places.forEach((place) => {
      if (!["city", "borough", "neighborhood"].includes(place.place_type)) return
      if (!selectedMetroPlaceSets.all.has(place.id)) return
      const chain = getAncestorChain(place.id)
      const cityAncestor = chain.find((item) => item.place_type === "city" || item.place_type === "borough")
      const resolvedCityType = place.city_type ?? cityAncestor?.city_type ?? "unknown"
      if (resolvedCityType === "unknown") return
      const personal = getPlacePersonalScore(place)
      const grade = place.livability_grade as (typeof LIVABILITY_GRADE_ORDER)[number] | null
      const livabilityValue = grade ? LIVABILITY_GRADE_VALUES.get(grade) ?? null : null
      if (!personal && !grade) return
      const days = placeVisitDays.get(place.id)?.size ?? 0
      const county = chain.find((item) => item.place_type === "county")
      const state = chain.find((item) => item.place_type === "state")
      const countyLabel = county ? `${county.name} County${state ? `, ${state.name}` : ""}` : null
      const entry = map.get(resolvedCityType) ?? {
        cityType: resolvedCityType,
        label: cityTypeLabelMap.get(resolvedCityType) ?? "Unknown",
        places: [],
        totalDays: 0,
      }
      entry.places.push({
        id: place.id,
        label: formatPlaceLabel(place.id),
        placeType: place.place_type,
        personal: personal?.score ?? null,
        livability: livabilityValue,
        livabilityLabel: grade ?? "NA",
        days,
        isCore: selectedMetroPlaceSets.core.has(place.id),
        countyLabel,
      })
      entry.totalDays += days
      map.set(resolvedCityType, entry)
    })
    return Array.from(map.values())
      .map((entry) => {
        const rankedPlaces = entry.places
          .sort((a, b) => {
            const personalDiff = (b.personal ?? -1) - (a.personal ?? -1)
            if (personalDiff !== 0) return personalDiff
            const livabilityDiff = (b.livability ?? -1) - (a.livability ?? -1)
            if (livabilityDiff !== 0) return livabilityDiff
            if (b.days !== a.days) return b.days - a.days
            return a.label.localeCompare(b.label)
          })
        return {
          ...entry,
          rankedPlaces,
          placeCount: entry.places.length,
          status: entry.totalDays === 0 ? "No tags in range" : null,
        }
      })
      .sort((a, b) => (b.totalDays - a.totalDays) || (b.placeCount - a.placeCount))
  }, [
    cityTypeLabelMap,
    getAncestorChain,
    metroAnalysisPrincipalId,
    placeVisitDays,
    formatPlaceLabel,
    places,
    selectedMetroPlaceSets,
  ])

  const selectedMetroPoiSubtypeStats = useMemo(() => {
    if (!metroAnalysisPrincipalId) return []
    const map = new Map<string, { subtype: string; label: string; days: number; coreDays: number; linkedDays: number }>()
    placeVisitCounts
      .filter((place) => place.placeType === "poi")
      .forEach((place) => {
        if (!selectedMetroPlaceSets.all.has(place.id)) return
        const subtype = place.poiSubtype ?? "other"
        const label = poiSubtypeLabelMap.get(subtype) ?? "Other"
        const entry = map.get(subtype) ?? { subtype, label, days: 0, coreDays: 0, linkedDays: 0 }
        entry.days += place.days
        if (selectedMetroPlaceSets.core.has(place.id)) {
          entry.coreDays += place.days
        } else {
          entry.linkedDays += place.days
        }
        map.set(subtype, entry)
      })
    return Array.from(map.values()).sort((a, b) => (b.days - a.days) || a.label.localeCompare(b.label))
  }, [metroAnalysisPrincipalId, placeVisitCounts, poiSubtypeLabelMap, selectedMetroPlaceSets])

  const maxSelectedMetroPoiSubtypeDays = useMemo(
    () => selectedMetroPoiSubtypeStats.reduce((max, entry) => Math.max(max, entry.days), 0),
    [selectedMetroPoiSubtypeStats]
  )

  const selectedMetroPoiUtilityDistribution = useMemo(() => {
    if (!metroAnalysisPrincipalId) return []
    return LIVABILITY_GRADE_ORDER.slice()
      .reverse()
      .map((grade) => ({
        label: grade,
        count: placeVisitCounts.filter(
          (place) =>
            place.placeType === "poi" &&
            place.livabilityGrade === grade &&
            selectedMetroPlaceSets.all.has(place.id)
        ).length,
      }))
      .filter((entry) => entry.count > 0)
  }, [metroAnalysisPrincipalId, placeVisitCounts, selectedMetroPlaceSets])

  const selectedMetroTopPois = useMemo(() => {
    if (!metroAnalysisPrincipalId) return []
    return placeVisitCounts
      .filter((place) => place.placeType === "poi" && selectedMetroPlaceSets.all.has(place.id))
      .sort((a, b) => (b.days - a.days) || a.label.localeCompare(b.label))
  }, [metroAnalysisPrincipalId, placeVisitCounts, selectedMetroPlaceSets])

  const selectedMetroHomeBaseShare = useMemo(() => {
    if (!selectedMetroAnalysis || !metroAnalysisPrincipalId) return []
    const homeBaseCounts = new Map<string, number>()
    selectedMetroAnalysis.totalDaySet.forEach((date) => {
      const placeIds = locationDayPlaceMap.get(date)
      if (!placeIds) return
      const currentResidencySet = new Set<string>()
      placeIds.forEach((placeId) => {
        const membership = metroPlaceMembership.get(placeId)
        if (!membership?.principals.has(metroAnalysisPrincipalId)) return
        const chain = getAncestorChain(placeId)
        const currentResidency = chain.find((item) => item.residency_status === "current")
        if (currentResidency) {
          currentResidencySet.add(currentResidency.id)
        }
      })
      if (currentResidencySet.size === 0) {
        homeBaseCounts.set("none", (homeBaseCounts.get("none") ?? 0) + 1)
      } else if (currentResidencySet.size === 1) {
        const [placeId] = Array.from(currentResidencySet)
        homeBaseCounts.set(placeId, (homeBaseCounts.get(placeId) ?? 0) + 1)
      } else {
        homeBaseCounts.set("multiple", (homeBaseCounts.get("multiple") ?? 0) + 1)
      }
    })

    const palette = CATEGORICAL_COLORS
    let colorIndex = 0
    return Array.from(homeBaseCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([key, count]) => {
        if (key === "none") {
          return { label: "No home tagged", count, color: CHART_COLORS.muted }
        }
        if (key === "multiple") {
          return { label: "Multiple homes tagged", count, color: CHART_COLORS.neutral }
        }
        const color = palette[colorIndex % palette.length]
        colorIndex += 1
        return { label: formatPlaceLabel(key), count, color }
      })
  }, [
    formatPlaceLabel,
    getAncestorChain,
    locationDayPlaceMap,
    metroAnalysisPrincipalId,
    metroPlaceMembership,
    selectedMetroAnalysis,
  ])

  const selectedMetroLivedPlaces = useMemo(() => {
    if (!metroAnalysisPrincipalId) return []
    return places
      .filter((place) => place.residency_status && selectedMetroPlaceSets.all.has(place.id))
      .map((place) => ({
        id: place.id,
        label: formatPlaceLabel(place.id),
        status: place.residency_status ?? "previous",
        days: placeVisitDays.get(place.id)?.size ?? 0,
      }))
      .sort((a, b) => (b.days - a.days) || a.label.localeCompare(b.label))
  }, [formatPlaceLabel, metroAnalysisPrincipalId, placeVisitDays, places, selectedMetroPlaceSets])

  const selectedMetroFrequentPlaces = useMemo(() => {
    if (!metroAnalysisPrincipalId) return []
    return placeVisitCounts
      .filter((place) => place.isFrequent && selectedMetroPlaceSets.all.has(place.id))
      .sort((a, b) => (b.days - a.days) || a.label.localeCompare(b.label))
  }, [metroAnalysisPrincipalId, placeVisitCounts, selectedMetroPlaceSets])

  const selectedMetroOvernightPlaces = useMemo(() => {
    if (!metroAnalysisPrincipalId) return []
    return placeVisitCounts
      .filter((place) => place.isOvernight && selectedMetroPlaceSets.all.has(place.id))
      .sort((a, b) => (b.days - a.days) || a.label.localeCompare(b.label))
  }, [metroAnalysisPrincipalId, placeVisitCounts, selectedMetroPlaceSets])

  const selectedMetroVacationDayCount = useMemo(() => {
    if (!selectedMetroAnalysis) return 0
    let count = 0
    selectedMetroAnalysis.totalDaySet.forEach((date) => {
      if (vacationDates.has(date)) count += 1
    })
    return count
  }, [selectedMetroAnalysis, vacationDates])

  const selectedMetroVacationMonthlySeries = useMemo(() => {
    if (!selectedMetroAnalysis) return []
    const map = new Map<string, { month: string; vacationDays: number; taggedDays: number }>()
    locationDateRange.forEach((date) => {
      if (!selectedMetroAnalysis.totalDaySet.has(date)) return
      const monthKey = date.slice(0, 7)
      const entry = map.get(monthKey) ?? { month: monthKey, vacationDays: 0, taggedDays: 0 }
      entry.taggedDays += 1
      if (vacationDates.has(date)) entry.vacationDays += 1
      map.set(monthKey, entry)
    })
    return Array.from(map.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((entry) => ({ ...entry, label: formatMonthLabel(entry.month) }))
  }, [locationDateRange, selectedMetroAnalysis, vacationDates])

  const selectedMetroVacationPlaces = useMemo(() => {
    if (!metroAnalysisPrincipalId) return []
    return placeVisitCounts
      .filter((place) => place.isVacation && selectedMetroPlaceSets.all.has(place.id))
      .sort((a, b) => (b.days - a.days) || a.label.localeCompare(b.label))
  }, [metroAnalysisPrincipalId, placeVisitCounts, selectedMetroPlaceSets])

  const selectedMetroAirportUsage = useMemo(() => {
    if (!metroAnalysisPrincipalId) return []
    return placeVisitCounts
      .filter(
        (place) =>
          place.placeType === "poi" &&
          place.poiSubtype === "airport" &&
          selectedMetroPlaceSets.all.has(place.id)
      )
      .map((place) => ({
        id: place.id,
        label: place.airportCode ? `${place.airportCode} ${place.name}` : place.name,
        days: place.days,
      }))
      .sort((a, b) => (b.days - a.days) || a.label.localeCompare(b.label))
  }, [metroAnalysisPrincipalId, placeVisitCounts, selectedMetroPlaceSets])

  const selectedMetroUnscoredPlaces = useMemo(() => {
    if (!metroAnalysisPrincipalId) return []
    return places
      .filter((place) => ["city", "borough", "neighborhood"].includes(place.place_type))
      .map((place) => {
        if (!selectedMetroPlaceSets.all.has(place.id)) return null
        const days = placeVisitDays.get(place.id)?.size ?? 0
        const personal = getPlacePersonalScore(place)
        const hasLivability = Boolean(place.livability_grade)
        if (personal && hasLivability) return null
        return {
          id: place.id,
          label: formatPlaceLabel(place.id),
          days,
        }
      })
      .filter((place): place is { id: string; label: string; days: number } => Boolean(place))
      .sort((a, b) => (b.days - a.days) || a.label.localeCompare(b.label))
  }, [formatPlaceLabel, metroAnalysisPrincipalId, placeVisitDays, places, selectedMetroPlaceSets])

  const selectedMetroMissingMetadataCounts = useMemo(() => {
    const metroPlaces = [...selectedMetroCorePlaces, ...selectedMetroLinkedPlaces]
    const missingCityType = metroPlaces.filter(
      (place) => ["city", "borough"].includes(place.place_type) && !place.city_type
    ).length
    const missingLivability = metroPlaces.filter(
      (place) => ["city", "borough", "neighborhood"].includes(place.place_type) && !place.livability_grade
    ).length
    return { missingCityType, missingLivability }
  }, [selectedMetroCorePlaces, selectedMetroLinkedPlaces])

  const metroComparisonList = useMemo(() => {
    return Array.from(metroAnalysisMap.values())
      .map((entry) => {
        let linkedDays = 0
        entry.linkedDaySet.forEach((date) => {
          if (!entry.coreDaySet.has(date)) linkedDays += 1
        })
        const score = metroScoreBreakdownMap.get(entry.principalId)
        return {
          id: entry.principalId,
          label: entry.label,
          totalDays: entry.totalDaySet.size,
          coreDays: entry.coreDaySet.size,
          linkedDays,
          corePersonal: score?.corePersonal ?? null,
          coreLivability: score?.coreLivability ?? null,
        }
      })
      .sort((a, b) => (b.totalDays - a.totalDays) || a.label.localeCompare(b.label))
  }, [metroAnalysisMap, metroScoreBreakdownMap])

  const placeScoreByCityType = useMemo(() => {
    const map = new Map<string, typeof placeScorePoints>()
    placeScorePoints.forEach((point) => {
      const key = point.cityType ?? "unknown"
      if (!map.has(key)) {
        map.set(key, [])
      }
      map.get(key)?.push(point)
    })
    return Array.from(map.entries())
      .sort(([a], [b]) => {
        const aIndex = CITY_TYPE_OPTIONS.findIndex((opt) => opt.value === a)
        const bIndex = CITY_TYPE_OPTIONS.findIndex((opt) => opt.value === b)
        if (aIndex === -1 && bIndex === -1) return a.localeCompare(b)
        if (aIndex === -1) return 1
        if (bIndex === -1) return -1
        return aIndex - bIndex
      })
      .map(([cityType, points]) => ({
        cityType,
        label: cityTypeLabelMap.get(cityType) ?? "Unknown",
        points,
      }))
  }, [cityTypeLabelMap, placeScorePoints])

  const personalScoreDistribution = useMemo(() => {
    const buckets = [
      { label: "0–49", min: 0, max: 49 },
      { label: "50–59", min: 50, max: 59 },
      { label: "60–69", min: 60, max: 69 },
      { label: "70–74", min: 70, max: 74 },
      { label: "75–79", min: 75, max: 79 },
      { label: "80–89", min: 80, max: 89 },
      { label: "90–100", min: 90, max: 100 },
    ]
    return buckets.map((bucket) => ({
      label: bucket.label,
      count: placeScorePoints.filter((point) => point.personal >= bucket.min && point.personal <= bucket.max).length,
    }))
  }, [placeScorePoints])

  const livabilityDistribution = useMemo(() => {
    return LIVABILITY_GRADE_ORDER.slice()
      .reverse()
      .map((grade) => ({
        label: grade,
        count: placeScorePoints.filter((point) => point.livabilityLabel === grade).length,
      }))
  }, [placeScorePoints])

  const avgPersonalByCityType = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>()
    placeScorePoints.forEach((point) => {
      if (point.cityType === "unknown") return
      const entry = map.get(point.cityType) ?? { total: 0, count: 0 }
      entry.total += point.personal
      entry.count += 1
      map.set(point.cityType, entry)
    })
    return Array.from(map.entries())
      .map(([cityType, entry]) => ({
        cityType,
        label: cityTypeLabelMap.get(cityType) ?? "Unknown",
        avg: entry.count ? Number((entry.total / entry.count).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.avg - a.avg)
  }, [cityTypeLabelMap, placeScorePoints])

  const avgLivabilityByCityType = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>()
    placeScorePoints.forEach((point) => {
      if (point.cityType === "unknown") return
      const entry = map.get(point.cityType) ?? { total: 0, count: 0 }
      entry.total += point.livability
      entry.count += 1
      map.set(point.cityType, entry)
    })
    return Array.from(map.entries())
      .map(([cityType, entry]) => ({
        cityType,
        label: cityTypeLabelMap.get(cityType) ?? "Unknown",
        avg: entry.count ? Number((entry.total / entry.count).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.avg - a.avg)
  }, [cityTypeLabelMap, placeScorePoints])

  const ratingComponentAverages = useMemo(() => {
    const keys: { key: keyof PlaceRow; label: string }[] = [
      { key: "rating_aesthetics", label: "Aesthetics" },
      { key: "rating_walkability", label: "Walkability" },
      { key: "rating_car_feasibility", label: "Car feasibility" },
      { key: "rating_safety", label: "Safety" },
      { key: "rating_transit", label: "Public transportation" },
      { key: "rating_vibes", label: "Vibes" },
      { key: "rating_likeability", label: "Likeability" },
      { key: "rating_affordability", label: "Affordability" },
      { key: "rating_weather", label: "Weather" },
    ]
    const filteredPlaces = places.filter((place) => {
      if (!["city", "borough", "neighborhood"].includes(place.place_type)) return false
      const chain = getAncestorChain(place.id)
      const state = chain.find((item) => item.place_type === "state")
      if (ratingStateFilter !== "all" && state?.id !== ratingStateFilter) return false
      const cityAncestor = chain.find((item) => item.place_type === "city" || item.place_type === "borough")
      const resolvedCityType = place.city_type ?? cityAncestor?.city_type ?? "unknown"
      if (ratingCityTypeFilter !== "all" && resolvedCityType !== ratingCityTypeFilter) return false
      return true
    })
    return keys.map((item) => {
      const values = filteredPlaces
        .map((place) => place[item.key])
        .filter((value): value is number => typeof value === "number")
      const avg = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0
      return {
        label: item.label,
        avg: Number(avg.toFixed(2)),
      }
    })
  }, [getAncestorChain, places, ratingCityTypeFilter, ratingStateFilter])

  const ratingStateOptions = useMemo(() => {
    return places
      .filter((place) => place.place_type === "state")
      .map((place) => ({ id: place.id, label: place.name }))
      .sort((a, b) => a.label.localeCompare(b.label))
  }, [places])

  const destinationScoreSummary = useMemo(() => {
    const grouped = {
      destination: { personalTotal: 0, livabilityTotal: 0, weight: 0 },
      regular: { personalTotal: 0, livabilityTotal: 0, weight: 0 },
    }
    placeScorePoints.forEach((point) => {
      const place = placeMap.get(point.id)
      const weight = placeVisitDays.get(point.id)?.size ?? 0
      if (weight === 0) return
      const target = place?.is_destination ? grouped.destination : grouped.regular
      target.personalTotal += point.personal * weight
      target.livabilityTotal += point.livability * weight
      target.weight += weight
    })
    const summarize = (entry: { personalTotal: number; livabilityTotal: number; weight: number }) => {
      if (!entry.weight) return { personal: 0, livability: 0, days: 0 }
      return {
        personal: Number((entry.personalTotal / entry.weight).toFixed(1)),
        livability: Number((entry.livabilityTotal / entry.weight).toFixed(2)),
        days: entry.weight,
      }
    }
    return [
      { label: "Destination", ...summarize(grouped.destination) },
      { label: "Regular", ...summarize(grouped.regular) },
    ]
  }, [placeMap, placeScorePoints, placeVisitDays])

  const vacationScorePoints = useMemo(() => {
    return placeScorePoints
      .map((point) => {
        const place = places.find((item) => item.id === point.id)
        if (!place?.is_vacation || typeof place.vacation_score !== "number") return null
        return {
          id: point.id,
          name: point.name,
          label: formatPlaceLabel(point.id),
          personal: point.personal,
          vacation: place.vacation_score,
        }
      })
      .filter(Boolean) as { id: string; name: string; label: string; personal: number; vacation: number }[]
  }, [formatPlaceLabel, placeScorePoints, places])

  const personalOutliers = useMemo(() => {
    const sortedByMismatch = [...placeScorePoints]
      .map((point) => ({
        ...point,
        mismatch: Math.abs((point.personal / 10) - point.livability),
      }))
      .sort((a, b) => b.mismatch - a.mismatch)
    return sortedByMismatch.slice(0, 8)
  }, [placeScorePoints])

  const cityTypeCounts = useMemo(() => {
    const map = new Map<string, number>()
    placeScorePoints.forEach((point) => {
      const key = point.cityType ?? "unknown"
      map.set(key, (map.get(key) ?? 0) + 1)
    })
    return Array.from(map.entries())
      .map(([cityType, count]) => ({
        cityType,
        label: cityTypeLabelMap.get(cityType) ?? "Unknown",
        count,
      }))
      .sort((a, b) => b.count - a.count)
  }, [cityTypeLabelMap, placeScorePoints])

  const topStateCityTypeByScores = useMemo(() => {
    const map = new Map<
      string,
      {
        personalTotal: number
        livabilityTotal: number
        count: number
        stateId: string | null
        stateLabel: string
        cityType: string
        cityTypeLabel: string
      }
    >()
    placeScorePoints.forEach((point) => {
      if (!point.stateLabel || point.stateLabel === "Unknown") return
      if (point.cityType === "unknown") return
      const cityTypeLabel = cityTypeLabelMap.get(point.cityType) ?? "Unknown"
      const key = `${point.stateId ?? "unknown"}:${point.cityType}`
      const entry = map.get(key) ?? {
        personalTotal: 0,
        livabilityTotal: 0,
        count: 0,
        stateId: point.stateId,
        stateLabel: point.stateLabel,
        cityType: point.cityType,
        cityTypeLabel,
      }
      entry.personalTotal += point.personal
      entry.livabilityTotal += point.livability
      entry.count += 1
      map.set(key, entry)
    })
    return Array.from(map.values())
      .map((entry) => ({
        stateId: entry.stateId,
        cityType: entry.cityType,
        label: `${entry.stateLabel} · ${entry.cityTypeLabel}`,
        avgPersonal: entry.count ? Number((entry.personalTotal / entry.count).toFixed(1)) : 0,
        avgLivability: entry.count ? Number((entry.livabilityTotal / entry.count).toFixed(2)) : 0,
        count: entry.count,
      }))
      .filter((entry) => entry.cityType && entry.label && !entry.label.includes("Unknown"))
      .sort((a, b) => b.avgPersonal - a.avgPersonal)
      .slice(0, 12)
  }, [cityTypeLabelMap, placeScorePoints])

  const cityTypeScoreComparison = useMemo(() => {
    return placeScoreByCityType
      .map((group) => {
        const personalAvg = group.points.length
          ? group.points.reduce((sum, point) => sum + point.personal, 0) / group.points.length
          : 0
        const livabilityAvg = group.points.length
          ? group.points.reduce((sum, point) => sum + point.livability, 0) / group.points.length
          : 0
        return {
          label: group.label,
          avgPersonal: Number(personalAvg.toFixed(1)),
          avgLivability: Number(livabilityAvg.toFixed(2)),
        }
      })
      .filter((entry) => entry.label !== "Unknown")
  }, [placeScoreByCityType])

  const bestCitiesByType = useMemo(() => {
    const grouped = new Map<string, typeof placeScorePoints>()
    placeScorePoints.forEach((point) => {
      if (point.placeType !== "city") return
      const key = point.cityType ?? "unknown"
      if (!grouped.has(key)) {
        grouped.set(key, [])
      }
      grouped.get(key)?.push(point)
    })
    return Array.from(grouped.entries())
      .filter(([key]) => key !== "unknown")
      .map(([cityType, points]) => {
        const sorted = [...points].sort((a, b) => b.personal - a.personal).slice(0, 3)
        return {
          cityType,
          label: cityTypeLabelMap.get(cityType) ?? "Unknown",
          cities: sorted,
        }
      })
      .sort((a, b) => a.label.localeCompare(b.label))
  }, [cityTypeLabelMap, placeScorePoints])

  const placeTypeScoreComparison = useMemo(() => {
    const map = new Map<string, { personalTotal: number; livabilityTotal: number; count: number }>()
    placeScorePoints.forEach((point) => {
      const entry = map.get(point.placeType) ?? { personalTotal: 0, livabilityTotal: 0, count: 0 }
      entry.personalTotal += point.personal
      entry.livabilityTotal += point.livability
      entry.count += 1
      map.set(point.placeType, entry)
    })
    return Array.from(map.entries())
      .map(([placeType, entry]) => ({
        label: placeType.replace("_", " "),
        avgPersonal: entry.count ? Number((entry.personalTotal / entry.count).toFixed(1)) : 0,
        avgLivability: entry.count ? Number((entry.livabilityTotal / entry.count).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.avgPersonal - a.avgPersonal)
  }, [placeScorePoints])

  const gymCounts = useMemo(() => {
    if (workoutEntries.length === 0) return []
    const gymMap = new Map<string, GymRow>()
    gyms.forEach((gym) => gymMap.set(gym.id, gym))
    const counts = new Map<string, number>()
    workoutEntries.forEach((entry) => {
      if (!entry.gym_id) return
      counts.set(entry.gym_id, (counts.get(entry.gym_id) ?? 0) + 1)
    })
    return Array.from(counts.entries())
      .map(([gymId, count]) => ({
        gymId,
        label: gymMap.get(gymId)?.name ?? "Unknown gym",
        visits: count,
      }))
      .sort((a, b) => b.visits - a.visits)
  }, [gyms, workoutEntries])

  const gymLabelMap = useMemo(() => {
    const map = new Map<string, string>()
    gyms.forEach((gym) => map.set(gym.id, gym.name))
    return map
  }, [gyms])

  const buildGymShare = useCallback((dates: string[]) => {
    if (dates.length === 0 || workoutEntries.length === 0) return []
    const dateSet = new Set(dates)
    const counts = new Map<string, number>()
    workoutEntries.forEach((entry) => {
      if (!entry.gym_id || !dateSet.has(entry.date)) return
      counts.set(entry.gym_id, (counts.get(entry.gym_id) ?? 0) + 1)
    })
    return Array.from(counts.entries())
      .map(([gymId, count]) => ({
        gymId,
        label: gymLabelMap.get(gymId) ?? "Unknown gym",
        visits: count,
      }))
      .sort((a, b) => b.visits - a.visits)
  }, [gymLabelMap, workoutEntries])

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

  const normalizeSupplements = useCallback(
    (supplements: (typeof entries)[number]["supplements"]) =>
      normalizeSupplementLogs(supplements, supplementDefinitions),
    [supplementDefinitions]
  )

  const getMoodScore = useCallback((entry: (typeof entries)[number] | null) => {
    if (!entry) return null
    return computeMoodComposite({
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
    }).score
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
        sleepHours: entry?.sleep_duration_minutes ? entry.sleep_duration_minutes / 60 : null,
        socialMedia: entry?.social_media_usage ?? null,
        moodScore,
      }
    })
  }, [buildAdaptiveDates, entries, moodCategoryMap])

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
    () => buildSeries((entry) => entry.sleep_duration_minutes !== null),
    [buildSeries]
  )

  const moodSeries = useMemo(
    () => buildSeries((entry) => (entry.mood_tags?.length ?? 0) > 0),
    [buildSeries]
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

  const sleepMoodSeries = useMemo(
    () =>
      baseSeries.map((point) => ({
        date: point.date,
        sleepHours: point.sleepHours,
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

  const isLiftLogged = useCallback((lift: WorkoutEntryRow["lifts"][number]) => {
    if (lift.checked) return true
    if (lift.confirmedAt) return true
    if (lift.loadLbs !== undefined && lift.loadLbs !== null) return true
    if (lift.reps !== undefined && lift.reps !== null) return true
    if (lift.durationMinutes !== undefined && lift.durationMinutes !== null) return true
    if (lift.distanceMiles !== undefined && lift.distanceMiles !== null) return true
    if (lift.dumbbellLbs && Object.keys(lift.dumbbellLbs).length > 0) return true
    if (lift.plates && Object.keys(lift.plates).length > 0) return true
    return false
  }, [])

  const isLiftDayEntry = useCallback((entry: WorkoutEntryRow) => {
    if (!["upper_a", "lower_a", "upper_b", "lower_b"].includes(entry.program_day)) return false
    const lifts = Array.isArray(entry.lifts) ? entry.lifts : []
    return lifts.some((lift) => isLiftLogged(lift))
  }, [isLiftLogged])

  const trainingEntries = useMemo(
    () => workoutEntries.filter((entry) => isLiftDayEntry(entry)),
    [isLiftDayEntry, workoutEntries]
  )

  const trainingSeries = useMemo(() => {
    if (trainingEntries.length === 0) return []
    const dataDates = Array.from(new Set(trainingEntries.map((entry) => entry.date))).sort()
    const days = buildAdaptiveDates(dataDates)

    const daily = new Map<
      string,
      { liftDays: number; liftsLogged: number; liftsTotal: number }
    >()

    trainingEntries.forEach((entry) => {
      const lifts = Array.isArray(entry.lifts) ? entry.lifts : []
      const logged = lifts.filter((lift) => isLiftLogged(lift)).length
      const total = lifts.length
      const existing = daily.get(entry.date) ?? { liftDays: 0, liftsLogged: 0, liftsTotal: 0 }
      daily.set(entry.date, {
        liftDays: existing.liftDays + 1,
        liftsLogged: existing.liftsLogged + logged,
        liftsTotal: existing.liftsTotal + total,
      })
    })

    return days.map((date) => {
      const row = daily.get(date) ?? { liftDays: 0, liftsLogged: 0, liftsTotal: 0 }
      const completion =
        row.liftsTotal > 0 ? Math.round((row.liftsLogged / row.liftsTotal) * 100) : null
      return {
        date,
        liftDays: row.liftDays,
        liftsLogged: row.liftsLogged,
        liftsTotal: row.liftsTotal,
        completion,
      }
    })
  }, [buildAdaptiveDates, isLiftLogged, trainingEntries])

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
      trainingEntries
        .filter((entry) => entry.date < todayKey)
        .map((entry) => entry.date)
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
  }, [buildWeekSequence, getWeekKey, todayKey, trainingEntries])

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

  const computeLiftLoad = (lift: WorkoutEntryRow["lifts"][number]): number | null => {
    if (typeof lift.loadLbs === "number") return lift.loadLbs
    if (lift.plates && typeof lift.plates === "object") {
      const plateEntries = Object.entries(lift.plates as Record<string, number>)
      const total = plateEntries.reduce((sum, [weight, count]) => {
        const numericWeight = Number(weight)
        const numericCount = Number(count)
        if (!Number.isFinite(numericWeight) || !Number.isFinite(numericCount)) return sum
        return sum + numericWeight * numericCount
      }, 0)
      return DEFAULT_BAR_WEIGHT + total * 2
    }
    if (lift.dumbbellLbs && typeof lift.dumbbellLbs === "object") {
      const left = lift.dumbbellLbs.left ?? 0
      const right = lift.dumbbellLbs.right ?? 0
      const total = left + right
      if (total > 0) return total
      const single = left || right
      return single ? single * 2 : null
    }
    return null
  }

  const primaryLiftWeeklySeries = useMemo(() => {
    if (trainingEntries.length === 0) return []
    const primaryLiftIds = ["incline_barbell_bench", "barbell_bench_press", "back_squat", "rdl"]
    const weekMap = new Map<string, Record<string, number>>()
    trainingEntries.forEach((entry) => {
      const lifts = Array.isArray(entry.lifts) ? entry.lifts : []
      const weekKey = getWeekKey(entry.date)
      lifts.forEach((lift) => {
        const id = lift.id
        if (!id || !primaryLiftIds.includes(id)) return
        const load = computeLiftLoad(lift)
        if (typeof load !== "number") return
        const existing = weekMap.get(weekKey) ?? {}
        const current = existing[id]
        existing[id] = current ? Math.max(current, load) : load
        weekMap.set(weekKey, existing)
      })
    })
    const weekKeys = Array.from(weekMap.keys()).sort()
    if (weekKeys.length === 0) return []
    const sequence = buildWeekSequence(weekKeys[0], weekKeys[weekKeys.length - 1])
    return sequence.map((week) => {
      const row = weekMap.get(week) ?? {}
      return {
        week,
        incline_barbell_bench: row.incline_barbell_bench ?? null,
        barbell_bench_press: row.barbell_bench_press ?? null,
        back_squat: row.back_squat ?? null,
        rdl: row.rdl ?? null,
      }
    })
  }, [buildWeekSequence, getWeekKey, trainingEntries])

  const trainingGymShare = useMemo(() => {
    if (trainingEntries.length === 0) return []
    const counts = new Map<string, number>()
    trainingEntries.forEach((entry) => {
      if (!entry.gym_id) return
      counts.set(entry.gym_id, (counts.get(entry.gym_id) ?? 0) + 1)
    })
    return Array.from(counts.entries())
      .map(([gymId, count]) => ({
        gymId,
        label: gymLabelMap.get(gymId) ?? "Unknown gym",
        visits: count,
      }))
      .sort((a, b) => b.visits - a.visits)
  }, [gymLabelMap, trainingEntries])

  const trainingGymShareTotal = useMemo(
    () => trainingGymShare.reduce((sum, entry) => sum + entry.visits, 0),
    [trainingGymShare]
  )

  const trainingGymByProgramDay = useMemo(() => {
    if (trainingEntries.length === 0) {
      return { data: [], stacks: [], legend: new Map<string, string>(), otherKey: "other" }
    }
    const counts = new Map<string, number>()
    trainingEntries.forEach((entry) => {
      if (!entry.gym_id) return
      counts.set(entry.gym_id, (counts.get(entry.gym_id) ?? 0) + 1)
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
    const programDays = ["upper_a", "lower_a", "upper_b", "lower_b"]
    programDays.forEach((day) => rows.set(day, { programDay: day }))
    trainingEntries.forEach((entry) => {
      const row = rows.get(entry.program_day) ?? { programDay: entry.program_day }
      const stack = stacks.find((item) => item.gymId === entry.gym_id)
      const key = stack ? stack.key : otherKey
      const current = typeof row[key] === "number" ? row[key] : 0
      row[key] = current + 1
      rows.set(entry.program_day, row)
    })
    const legend = new Map<string, string>()
    stacks.forEach((stack) => legend.set(stack.key, stack.label))
    legend.set(otherKey, "Other")
    const data = programDays.map((day) => rows.get(day) ?? { programDay: day })
    return { data, stacks, legend, otherKey }
  }, [gymLabelMap, trainingEntries])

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
    const recoveryEntries = workoutEntries.filter((entry) => entry.program_day === "active_recovery")
    if (recoveryEntries.length === 0) {
      return { total: 0, tiedToWorkout: 0, typeCounts: [] as Array<{ label: string; count: number }> }
    }
    const liftDays = new Set(trainingEntries.map((entry) => entry.date))
    const typeCounts = new Map<string, number>()
    let tiedToWorkout = 0
    recoveryEntries.forEach((entry) => {
      if (liftDays.has(entry.date)) tiedToWorkout += 1
      const lifts = Array.isArray(entry.lifts) ? entry.lifts : []
      const variant = lifts.find((lift) => lift.variant)?.variant ?? "Unspecified"
      typeCounts.set(variant, (typeCounts.get(variant) ?? 0) + 1)
    })
    return {
      total: recoveryEntries.length,
      tiedToWorkout,
      typeCounts: Array.from(typeCounts.entries())
        .map(([label, count]) => ({ label, count }))
        .sort((a, b) => b.count - a.count),
    }
  }, [trainingEntries, workoutEntries])

  const wellnessRecoverySummary = useMemo(() => {
    const amenityIds = new Set<string>(AMENITY_EVENT_IDS)
    const liftDays = new Set(trainingEntries.map((entry) => entry.date))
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
  }, [entries, eventNameMap, trainingEntries])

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
        sleep: entry.sleep_duration_minutes ? entry.sleep_duration_minutes / 60 : null,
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
  }, [entries, getMoodScore])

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
    workoutEntries.forEach((entry) => dates.add(entry.date))
    return Array.from(dates).sort()
  }, [entries, entryHasData, workoutEntries])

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
  const workoutEntriesByDate = useMemo(() => {
    const map = new Map<string, WorkoutEntryRow[]>()
    workoutEntries.forEach((entry) => {
      const existing = map.get(entry.date) ?? []
      existing.push(entry)
      map.set(entry.date, existing)
    })
    return map
  }, [workoutEntries])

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
      const workoutsInRange = dates.flatMap((date) => workoutEntriesByDate.get(date) ?? [])
      const workoutDays = new Set(workoutsInRange.map((entry) => entry.date)).size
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
      workoutEntriesByDate,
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
      const workoutsInRange = dates.flatMap((date) => workoutEntriesByDate.get(date) ?? [])
      const workoutDays = new Set(workoutsInRange.map((entry) => entry.date)).size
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
    [entriesByDate, entryHasData, getMoodScore, getWeedBand, getWeedScore, listDatesInRange, workoutEntriesByDate]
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

  const chartGrid = "stroke-muted/40"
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
      fillOpacity: 0.18,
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
  const homeBaseTotal = useMemo(
    () => locationStats.homeBaseShare.reduce((sum, entry) => sum + (entry.count ?? 0), 0),
    [locationStats.homeBaseShare]
  )
  const homeBaseDayCount = useMemo(
    () =>
      locationStats.homeBaseShare
        .filter((entry) => entry.label !== "No home tagged" && entry.label !== "Multiple homes tagged")
        .reduce((sum, entry) => sum + (entry.count ?? 0), 0),
    [locationStats.homeBaseShare]
  )
  const weightedLivabilityLabel = useMemo(() => {
    if (weightedScoreSummary.livability === null) return "NA"
    return LIVABILITY_GRADE_BY_VALUE.get(Math.round(weightedScoreSummary.livability)) ?? "NA"
  }, [weightedScoreSummary.livability])
  const locationKpis = useMemo(
    () => [
      {
        id: "tagged-days",
        label: "Days tagged",
        value: daysTaggedCount.toString(),
        note: `${totalTagCount} tags`,
        tone: "text-emerald-400",
      },
      {
        id: "unique-places",
        label: "Unique places",
        value: uniqueTaggedPlacesCount.toString(),
        note: topVisitedPlaces[0]?.label ? `Top: ${topVisitedPlaces[0].label}` : null,
        tone: "text-fuchsia-300",
      },
      {
        id: "vacation-days",
        label: "Vacation days",
        value: vacationDayCount.toString(),
        note: locationDateRange.length
          ? `${Math.round((vacationDayCount / locationDateRange.length) * 100)}% of range`
          : null,
        tone: "text-sky-300",
      },
      {
        id: "home-base",
        label: "Home base days",
        value: homeBaseDayCount.toString(),
        note: homeBaseTotal ? `${homeBaseTotal} tracked days` : null,
        tone: "text-amber-300",
      },
      {
        id: "avg-personal",
        label: "Avg Personal",
        value: weightedScoreSummary.personal !== null ? weightedScoreSummary.personal.toFixed(1) : "NA",
        note: weightedScoreSummary.weight ? `Weighted by ${weightedScoreSummary.weight} days` : "Unweighted average",
        tone: getPersonalScoreTone(weightedScoreSummary.personal),
      },
      {
        id: "avg-livability",
        label: "Avg Livability",
        value: weightedLivabilityLabel,
        note:
          weightedScoreSummary.livability !== null
            ? `Avg ${weightedScoreSummary.livability.toFixed(2)}`
            : "No grades yet",
        tone: getLivabilityToneByValue(weightedScoreSummary.livability),
      },
    ],
    [
      daysTaggedCount,
      homeBaseDayCount,
      homeBaseTotal,
      locationDateRange.length,
      totalTagCount,
      topVisitedPlaces,
      uniqueTaggedPlacesCount,
      vacationDayCount,
      weightedLivabilityLabel,
      weightedScoreSummary,
    ]
  )
  const locationCardClass = "border border-white/10 bg-black/80 shadow-sm rounded-lg"
  const locationCardMutedClass = "border border-white/10 bg-black/70 shadow-sm rounded-lg"
  const getHeatmapTone = (count: number) => {
    if (maxDayTagCount === 0) return "bg-white/5"
    const ratio = count / maxDayTagCount
    if (ratio === 0) return "bg-white/5"
    if (ratio <= 0.25) return "bg-emerald-500/20"
    if (ratio <= 0.5) return "bg-emerald-500/40"
    if (ratio <= 0.75) return "bg-emerald-500/60"
    return "bg-emerald-400/80"
  }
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
  const maxSelectedMetroTopPlaceDays = selectedMetroTopPlaces.reduce((max, entry) => Math.max(max, entry.days), 0)
  const maxSelectedMetroLinkedCityDays = selectedMetroLinkedCities.reduce((max, entry) => Math.max(max, entry.days), 0)
  const hasSelectedMetroRatings = selectedMetroRatingSeries.some((entry) => entry.hasCore || entry.hasLinked)
  const hasMetroRatingComponentData = metroRatingComponentAverages.some((entry) => entry.avg > 0)

  return (
    <section className={wrapContainer ? "min-h-screen bg-background" : "w-full"}>
      <div
        className={cn(
          wrapContainer
            ? "container mx-auto px-2 sm:px-4 py-4 sm:py-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] space-y-4"
            : "space-y-4"
        )}
      >
        {!hideLayout && (
          <>
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="icon"
                asChild
                className="group h-10 w-10 rounded-full border border-[hsl(var(--magenta))] bg-black/80 text-[hsl(var(--magenta))] shadow-[0_0_10px_rgba(192,38,211,0.3)] hover:bg-black/90"
              >
                <Link href="/">
                  <ChevronLeft className="h-5 w-5 drop-shadow-[0_0_6px_hsl(var(--magenta))] transition-transform duration-200 group-hover:-translate-x-0.5" />
                </Link>
              </Button>
              <h1 className="text-xl sm:text-2xl font-bold">Locations</h1>
            </div>

            <div className="overflow-x-auto">
              <div className="flex gap-2 min-w-max">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      "px-3 py-1.5 rounded-full text-sm font-medium transition-all duration-200",
                      "whitespace-nowrap border",
                      activeTab === tab.id
                        ? "bg-fuchsia-500/15 text-fuchsia-400 border-fuchsia-500/40"
                        : "bg-muted text-muted-foreground border-transparent hover:bg-muted/80"
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>Range</span>
          {[90, 180, 365].map((range) => (
            <button
              key={range}
              onClick={() => setRangeDays(range as RangeOption)}
              className={cn(
                "px-2 py-1 rounded-full border text-[11px] uppercase tracking-wide",
                rangeDays === range
                  ? "border-fuchsia-500/40 text-fuchsia-400 bg-fuchsia-500/10"
                  : "border-transparent bg-muted hover:bg-muted/80"
              )}
            >
              {range}d
            </button>
          ))}
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={isRefreshing}
          >
            {isRefreshing ? "Refreshing..." : "Refresh data"}
          </Button>
        </div>

        {activeTab === "body_mind" && (
          <div className="overflow-x-auto">
            <div className="flex gap-2 min-w-max">
              {BODY_MIND_SUB_TABS.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setBodyMindSubTab(tab.id)}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-200",
                    "whitespace-nowrap border",
                    bodyMindSubTab === tab.id
                      ? "bg-fuchsia-500/15 text-fuchsia-400 border-fuchsia-500/40"
                      : "bg-muted text-muted-foreground border-transparent hover:bg-muted/80"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {activeTab === "locations" && (
          <div className="space-y-8">
            <div className="overflow-x-auto">
              <div className="flex gap-2 min-w-max">
                {LOCATION_SUB_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setLocationSubTab(tab.id)}
                    className={cn(
                      "px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-200",
                      "whitespace-nowrap border",
                      locationSubTab === tab.id
                        ? "bg-fuchsia-500/15 text-fuchsia-400 border-fuchsia-500/40"
                        : "bg-muted text-muted-foreground border-transparent hover:bg-muted/80"
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {locationSubTab === "hub" && (
              <>
            <Card className={locationCardClass}>
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div className="space-y-2">
                  <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Location Data Hub</p>
                  <h2 className="text-lg font-semibold">Movement and place intelligence</h2>
                  <p className="text-sm text-muted-foreground">
                    Frequency, scoring, and travel patterns from your tags.
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {locationKpis.map((kpi) => (
                    <div key={kpi.id} className="rounded-lg border border-white/5 bg-black/80 p-3">
                      <div className="text-[11px] uppercase tracking-[0.3em] text-muted-foreground">
                        {kpi.label}
                      </div>
                      <div className={cn("text-lg font-semibold", kpi.tone)}>{kpi.value}</div>
                      {kpi.note && <div className="text-xs text-muted-foreground">{kpi.note}</div>}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <div className="space-y-4">
              <div className="text-xs uppercase tracking-[0.35em] text-muted-foreground">Frequency and presence</div>
              <div className="grid gap-6 lg:grid-cols-3">
                <Card className={locationCardClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-base font-semibold">Tag density</h2>
                        <p className="text-sm text-muted-foreground">
                          Daily intensity of tagged places.
                        </p>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {totalTagCount} tags
                      </div>
                    </div>
                    {locationHeatmap.cells.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No location tags yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <div className="grid grid-rows-7 grid-flow-col gap-1">
                          {locationHeatmap.cells.map((cell, index) => {
                            if (!cell.date) {
                              return <div key={`pad-${index}`} className="h-2.5 w-2.5 rounded-[3px] bg-transparent" />
                            }
                            return (
                              <div
                                key={cell.date}
                                title={`${cell.date}: ${cell.count} tags`}
                                className={cn("h-2.5 w-2.5 rounded-[3px]", getHeatmapTone(cell.count))}
                              />
                            )
                          })}
                        </div>
                      </div>
                    )}
                    <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                      <span className="h-2.5 w-2.5 rounded-[3px] bg-white/5" />
                      Low
                      <span className="h-2.5 w-2.5 rounded-[3px] bg-emerald-400/80" />
                      High
                    </div>
                  </CardContent>
                </Card>

                <Card className={locationCardMutedClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Weekday cadence</h2>
                      <p className="text-sm text-muted-foreground">Avg tags per day of week.</p>
                    </div>
                    {weekdayTagStats.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No tagged days yet.</p>
                    ) : (
                      <div className="h-56 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={weekdayTagStats} margin={{ left: 12, right: 12 }}>
                            <CartesianGrid strokeDasharray="4 4" className={chartGrid} vertical={false} />
                            <ChartXAxis dataKey="label" tick={axisTickSmall} />
                            <ChartYAxis tick={axisTickSmall} width={24} />
                            <Tooltip
                              {...tooltipBaseProps}
                              formatter={(value) => [value, "Avg tags"]}
                            />
                            <Bar dataKey="avg" fill={CHART_COLORS.info} radius={[6, 6, 6, 6]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className={locationCardMutedClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Repeat vs new days</h2>
                      <p className="text-sm text-muted-foreground">
                        Days that included a first-time place in this range.
                      </p>
                    </div>
                    {locationNewRepeatStats.daysWithTags === 0 ? (
                      <p className="text-sm text-muted-foreground">No tagged days yet.</p>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">Days with new places</span>
                          <span className="font-semibold">
                            {locationNewRepeatStats.daysWithNew}
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-white/5 overflow-hidden">
                          <div
                            className="h-full bg-emerald-500/60"
                            style={{
                              width: `${Math.round(
                                (locationNewRepeatStats.daysWithNew / locationNewRepeatStats.daysWithTags) * 100
                              )}%`,
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>{locationNewRepeatStats.daysWithNew} new-day hits</span>
                          <span>{locationNewRepeatStats.daysWithTags - locationNewRepeatStats.daysWithNew} repeat days</span>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <Card className={locationCardClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Top places by frequency</h2>
                      <p className="text-sm text-muted-foreground">
                        Ranked by days tagged.
                      </p>
                    </div>
                    {topVisitedPlaces.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No tags logged in this range.</p>
                    ) : (
                      <div className="space-y-3">
                        {topVisitedPlaces.map((place) => (
                          <div key={place.id} className="space-y-2">
                            <div className="flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-foreground truncate">
                                  {place.label}
                                </div>
                                <div className="flex flex-wrap gap-2 text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                                  <span>{place.placeType.replace("_", " ")}</span>
                                  {place.isVacation && <span className="text-sky-300">Vacation</span>}
                                  {place.isDestination && <span className="text-amber-300">Destination</span>}
                                  {place.isFrequent && <span className="text-emerald-300">Frequent</span>}
                                </div>
                                <div className="mt-1 flex flex-wrap gap-3 text-xs text-muted-foreground">
                                  {place.personalScore !== null && (
                                    <span className={cn("font-semibold", getPersonalScoreTone(place.personalScore))}>
                                      Personal {place.personalScore}
                                    </span>
                                  )}
                                  {place.livabilityGrade && (
                                    <span className={cn("font-semibold", getLivabilityToneByValue(place.livabilityValue))}>
                                      Livability {place.livabilityGrade}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {place.days} days
                              </div>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                              <div
                                className="h-full bg-emerald-500/60"
                                style={{ width: `${maxPlaceVisitDays ? (place.days / maxPlaceVisitDays) * 100 : 0}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className={locationCardMutedClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Non-home city leaders</h2>
                      <p className="text-sm text-muted-foreground">
                        Most tagged cities without residency.
                      </p>
                    </div>
                    {locationStats.nonHomeCityDays.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No non-home city tags yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {locationStats.nonHomeCityDays.map((entry) => (
                          <div key={entry.placeId} className="flex items-center justify-between gap-3">
                            <span className="text-sm text-foreground truncate">{entry.label}</span>
                            <span className="text-xs text-muted-foreground">{entry.days} days</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
              </>
            )}

            {locationSubTab === "vacation" && (
              <div className="space-y-4">
              <div className="text-xs uppercase tracking-[0.35em] text-muted-foreground">Vacation and destination</div>
              <div className="grid gap-6 lg:grid-cols-2">
                <Card className={locationCardClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Vacation days over time</h2>
                      <p className="text-sm text-muted-foreground">Monthly vacation-tagged days.</p>
                    </div>
                    {vacationMonthlySeries.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No vacation tags in this range.</p>
                    ) : (
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={vacationMonthlySeries} margin={{ left: 12, right: 12 }}>
                            <CartesianGrid strokeDasharray="4 4" className={chartGrid} vertical={false} />
                            <ChartXAxis dataKey="label" tick={axisTickSmall} />
                            <ChartYAxis tick={axisTickSmall} width={26} />
                            <Tooltip {...tooltipBaseProps} />
                            <Bar dataKey="taggedDays" fill={CHART_COLORS.muted} radius={[6, 6, 6, 6]} />
                            <Bar dataKey="vacationDays" fill={CHART_COLORS.info} radius={[6, 6, 6, 6]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className={locationCardMutedClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Vacation hubs</h2>
                      <p className="text-sm text-muted-foreground">
                        Places flagged as vacation, ranked by tagged days.
                      </p>
                    </div>
                    {vacationPlaceVisits.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No vacation places tagged yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {vacationPlaceVisits.map((place) => (
                          <div key={place.id} className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-foreground truncate">
                                {place.label}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                Vacation score:{" "}
                                <span className={getVacationScoreTone(place.vacationScore)}>
                                  {place.vacationScore !== null ? place.vacationScore.toFixed(1) : "NA"}
                                </span>
                              </div>
                            </div>
                            <div className="text-xs text-muted-foreground">{place.days} days</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              <div className="grid gap-6 lg:grid-cols-3">
                <Card className={locationCardMutedClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Destination vs regular</h2>
                      <p className="text-sm text-muted-foreground">
                        Weighted by tagged days.
                      </p>
                    </div>
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={destinationScoreSummary} margin={{ left: 12, right: 12 }}>
                          <CartesianGrid strokeDasharray="4 4" className={chartGrid} vertical={false} />
                          <ChartXAxis dataKey="label" tick={axisTick} />
                          <ChartYAxis tick={axisTickSmall} width={26} />
                          <Tooltip
                            {...tooltipBaseProps}
                            formatter={(value, name) => {
                              if (name === "personal") return [value, "Avg Personal"]
                              if (name === "livability") return [value, "Avg livability"]
                              return [value, name]
                            }}
                          />
                          <Legend {...legendBaseProps} />
                          <Bar dataKey="personal" fill={CHART_COLORS.primary} radius={[6, 6, 6, 6]} />
                          <Bar dataKey="livability" fill={CHART_COLORS.info} radius={[6, 6, 6, 6]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                <Card className={locationCardMutedClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Home base share</h2>
                      <p className="text-sm text-muted-foreground">Current residency days.</p>
                    </div>
                    {locationStats.homeBaseShare.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No residence tags yet.</p>
                    ) : (
                      <div className="space-y-4">
                        <div className="h-56 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Tooltip {...tooltipBaseProps} />
                              <Pie
                                data={locationStats.homeBaseShare}
                                dataKey="count"
                                nameKey="label"
                                innerRadius={50}
                                outerRadius={80}
                                paddingAngle={3}
                              >
                                <Label content={makeCenterLabel(String(homeBaseTotal), "days")} />
                                {locationStats.homeBaseShare.map((entry) => (
                                  <Cell key={entry.label} fill={entry.color} />
                                ))}
                              </Pie>
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                        <div className="space-y-2 text-xs text-muted-foreground">
                          {locationStats.homeBaseShare.map((entry) => (
                            <div key={entry.label} className="flex items-center gap-2">
                              <span className="h-2.5 w-2.5 rounded-full" style={{ background: entry.color }} />
                              <span className="truncate">{entry.label}</span>
                              <span className="ml-auto text-foreground">{entry.count}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className={locationCardMutedClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Lived-in cities</h2>
                      <p className="text-sm text-muted-foreground">
                        Residence rollups by city.
                      </p>
                    </div>
                    {locationStats.livedCityDays.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No lived-in tags yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {locationStats.livedCityDays.map((entry) => (
                          <div key={entry.placeId} className="flex items-center justify-between gap-3">
                            <span className="text-sm text-foreground truncate">{entry.label}</span>
                            <span className="text-xs text-muted-foreground">{entry.days} days</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
              </div>
            )}

            {locationSubTab === "scores" && (
              <div className="space-y-4">
              <div className="text-xs uppercase tracking-[0.35em] text-muted-foreground">Scores and quality</div>
              <div className="grid gap-6 lg:grid-cols-2">
                <Card className={locationCardClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Personal vs livability</h2>
                      <p className="text-sm text-muted-foreground">
                        Bubble size shows days tagged.
                      </p>
                    </div>
                    {placeScoreBubblePoints.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No scored places yet.</p>
                    ) : (
                      <div className="h-72">
                        <ResponsiveContainer width="100%" height="100%">
                          <ScatterChart margin={{ bottom: 20, left: 8, right: 8 }}>
                            <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                            <ReferenceLine x={75} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
                            <ReferenceLine y={8} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
                            <ChartXAxis
                              type="number"
                              dataKey="personal"
                              name="Personal Score"
                              tick={axisTick}
                              domain={[0, 100]}
                              ticks={[0, 20, 40, 60, 80, 100]}
                              label={{ value: "Personal score (0-100)", position: "insideBottom", offset: -6, ...axisLabel }}
                            />
                            <ChartYAxis
                              type="number"
                              dataKey="livability"
                              name="Livability"
                              tick={axisTick}
                              domain={[0.5, 12.5]}
                              ticks={LIVABILITY_GRADE_ORDER.map((_, index) => index + 1)}
                              tickFormatter={(value) => LIVABILITY_GRADE_BY_VALUE.get(Number(value)) ?? ""}
                              label={{ value: "Livability grade", angle: -90, position: "insideLeft", ...axisLabel }}
                            />
                            <ZAxis type="number" dataKey="size" range={[40, 200]} />
                            <Tooltip
                              {...tooltipBaseProps}
                              labelFormatter={(_, payload) => payload?.[0]?.payload?.label ?? ""}
                              formatter={(value, name, item) => {
                                if (name === "livability") {
                                  const label = item?.payload?.livabilityLabel ?? value
                                  return [label, "Livability"]
                                }
                                if (name === "personal") return [value, "Personal score"]
                                if (name === "size") return [item?.payload?.days ?? 0, "Days tagged"]
                                return [value, name]
                              }}
                            />
                            <Scatter data={placeScoreBubblePoints}>
                              {placeScoreBubblePoints.map((point, index) => (
                                <Cell key={`${point.id}-${index}`} fill={point.color} />
                              ))}
                            </Scatter>
                          </ScatterChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className={locationCardMutedClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">City type ladder</h2>
                      <p className="text-sm text-muted-foreground">
                        Weighted by tagged days.
                      </p>
                    </div>
                    {cityTypeLadder.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No city type scores yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {cityTypeLadder.map((entry) => (
                          <div key={entry.cityType} className="space-y-1">
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-sm text-foreground">{entry.label}</span>
                              <span className={cn("text-sm font-semibold", getPersonalScoreTone(entry.avgPersonal))}>
                                {entry.avgPersonal}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                              <div
                                className="h-full bg-emerald-500/60"
                                style={{ width: `${entry.avgPersonal}%` }}
                              />
                            </div>
                            <div className="flex items-center justify-between text-xs text-muted-foreground">
                              <span className={cn("text-xs", getLivabilityToneByValue(entry.avgLivability))}>
                                Livability {LIVABILITY_GRADE_BY_VALUE.get(Math.round(entry.avgLivability)) ?? "NA"}
                              </span>
                              <span>{entry.days} days</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <Card className={locationCardMutedClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="text-base font-semibold">Personal rating breakdown</h2>
                        <p className="text-sm text-muted-foreground">
                          Average of each rating component across scored places.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Select value={ratingStateFilter} onValueChange={setRatingStateFilter}>
                          <SelectTrigger className="h-8 w-[170px]">
                            <SelectValue placeholder="All states" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All states</SelectItem>
                            {ratingStateOptions.map((state) => (
                              <SelectItem key={state.id} value={state.id}>
                                {state.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Select value={ratingCityTypeFilter} onValueChange={setRatingCityTypeFilter}>
                          <SelectTrigger className="h-8 w-[170px]">
                            <SelectValue placeholder="All city types" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All city types</SelectItem>
                            {CITY_TYPE_OPTIONS.map((option) => (
                              <SelectItem key={option.value} value={option.value}>
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={ratingComponentAverages} layout="vertical" margin={{ left: 24, right: 16 }}>
                          <CartesianGrid strokeDasharray="4 4" className={chartGrid} vertical={false} />
                          <ChartXAxis type="number" tick={axisTick} domain={[0, 5]} />
                          <ChartYAxis type="category" dataKey="label" width={120} tick={axisTickSmall} />
                          <Tooltip {...tooltipBaseProps} />
                          <Bar dataKey="avg" fill={CHART_COLORS.neutral} radius={[6, 6, 6, 6]}>
                            <LabelList dataKey="avg" {...barLabelPropsVertical} />
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>

                <Card className={locationCardMutedClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Top scored places</h2>
                      <p className="text-sm text-muted-foreground">
                        Highest Personal scores with visit context.
                      </p>
                    </div>
                    {topScoredPlaces.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No scored places yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {topScoredPlaces.map((place) => (
                          <div key={place.id} className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-foreground truncate">
                                {place.label}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                Livability {place.livabilityLabel} | {place.days} days
                              </div>
                            </div>
                            <span className={cn("text-sm font-semibold", getPersonalScoreTone(place.personal))}>
                              {place.personal}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <Card className={locationCardMutedClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">State rollups</h2>
                      <p className="text-sm text-muted-foreground">
                        Visit-weighted Personal and livability averages.
                      </p>
                    </div>
                    {stateScoreRollups.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No scored places with tags yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {stateScoreRollups.map((entry) => (
                          <div key={entry.id} className="space-y-1">
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-sm text-foreground truncate">{entry.label}</span>
                              <span className="text-xs text-muted-foreground">{entry.days} days</span>
                            </div>
                            <div className="flex items-center justify-between text-xs text-muted-foreground">
                              <span className={cn("font-semibold", getPersonalScoreTone(entry.avgPersonal))}>
                                Personal {entry.avgPersonal}
                              </span>
                              <span className={cn("font-semibold", getLivabilityToneByValue(entry.avgLivability))}>
                                Livability {LIVABILITY_GRADE_BY_VALUE.get(Math.round(entry.avgLivability)) ?? "NA"}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                              <div
                                className="h-full bg-emerald-500/60"
                                style={{ width: `${maxStateRollupDays ? (entry.days / maxStateRollupDays) * 100 : 0}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className={locationCardMutedClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">County rollups</h2>
                      <p className="text-sm text-muted-foreground">
                        Visit-weighted Personal and livability averages.
                      </p>
                    </div>
                    {countyScoreRollups.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No scored places with tags yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {countyScoreRollups.map((entry) => (
                          <div key={entry.id} className="space-y-1">
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-sm text-foreground truncate">{entry.label}</span>
                              <span className="text-xs text-muted-foreground">{entry.days} days</span>
                            </div>
                            <div className="flex items-center justify-between text-xs text-muted-foreground">
                              <span className={cn("font-semibold", getPersonalScoreTone(entry.avgPersonal))}>
                                Personal {entry.avgPersonal}
                              </span>
                              <span className={cn("font-semibold", getLivabilityToneByValue(entry.avgLivability))}>
                                Livability {LIVABILITY_GRADE_BY_VALUE.get(Math.round(entry.avgLivability)) ?? "NA"}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                              <div
                                className="h-full bg-emerald-500/60"
                                style={{ width: `${maxCountyRollupDays ? (entry.days / maxCountyRollupDays) * 100 : 0}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
              </div>
            )}

            {locationSubTab === "pois" && (
              <div className="space-y-4">
              <div className="text-xs uppercase tracking-[0.35em] text-muted-foreground">POI lens</div>
              <div className="grid gap-6 lg:grid-cols-3">
                <Card className={locationCardClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">POI subtype share</h2>
                      <p className="text-sm text-muted-foreground">
                        Based on tagged days.
                      </p>
                    </div>
                    {poiSubtypeStats.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No POIs tagged yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {poiSubtypeStats.map((entry) => (
                          <div key={entry.subtype} className="space-y-1">
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-foreground">{entry.label}</span>
                              <span className="text-muted-foreground">{entry.days} days</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                              <div
                                className="h-full bg-cyan-400/60"
                                style={{ width: `${maxPoiSubtypeDays ? (entry.days / maxPoiSubtypeDays) * 100 : 0}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className={locationCardMutedClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Top POIs visited</h2>
                      <p className="text-sm text-muted-foreground">
                        Days where a POI tag was logged.
                      </p>
                    </div>
                    {locationStats.topPoiVisits.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No POI tags logged in this range.</p>
                    ) : (
                      <div className="space-y-3">
                        {locationStats.topPoiVisits.slice(0, 6).map((entry) => (
                          <div key={entry.placeId} className="flex items-center justify-between gap-3">
                            <span className="text-sm text-foreground truncate">{entry.label}</span>
                            <span className="text-xs text-muted-foreground">{entry.days} days</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className={locationCardMutedClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">POI utility grades</h2>
                      <p className="text-sm text-muted-foreground">
                        Distribution of POI utility ratings.
                      </p>
                    </div>
                    {poiUtilityDistribution.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No POI grades yet.</p>
                    ) : (
                      <div className="h-56 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={poiUtilityDistribution} margin={{ left: 12, right: 12 }}>
                            <CartesianGrid strokeDasharray="4 4" className={chartGrid} vertical={false} />
                            <ChartXAxis dataKey="label" tick={axisTickSmall} />
                            <ChartYAxis tick={axisTickSmall} width={24} />
                            <Tooltip {...tooltipBaseProps} />
                            <Bar dataKey="count" fill={CHART_COLORS.neutral} radius={[6, 6, 6, 6]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              <div className="grid gap-6 lg:grid-cols-3">
                <Card className={locationCardMutedClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Airport usage</h2>
                      <p className="text-sm text-muted-foreground">
                        Tagged airport days.
                      </p>
                    </div>
                    {airportUsage.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No airport tags yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {airportUsage.map((entry) => (
                          <div key={entry.id} className="flex items-center justify-between gap-3">
                            <span className="text-sm text-foreground truncate">{entry.label}</span>
                            <span className="text-xs text-muted-foreground">{entry.days} days</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className={locationCardMutedClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Gym visits</h2>
                      <p className="text-sm text-muted-foreground">
                        Most used gyms in this range.
                      </p>
                    </div>
                    {gymCounts.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No gym visits logged.</p>
                    ) : (
                      <div className="space-y-3">
                        {gymCounts.slice(0, 6).map((entry) => (
                          <div key={entry.gymId} className="flex items-center justify-between gap-3">
                            <span className="text-sm text-foreground truncate">{entry.label}</span>
                            <span className="text-xs text-muted-foreground">{entry.visits} visits</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className={locationCardMutedClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Gaps and prompts</h2>
                      <p className="text-sm text-muted-foreground">
                        Places to score next and missing metadata.
                      </p>
                    </div>
                    <div className="space-y-3 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Missing city type</span>
                        <span className="font-semibold text-foreground">{missingScoreCounts.missingCityType}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Missing livability grade</span>
                        <span className="font-semibold text-foreground">{missingScoreCounts.missingLivability}</span>
                      </div>
                    </div>
                    <div className="pt-2">
                      <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">
                        Most visited unscored
                      </div>
                      {unscoredVisitedPlaces.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No unscored visits in range.</p>
                      ) : (
                        <div className="mt-2 space-y-2">
                          {unscoredVisitedPlaces.map((place) => (
                            <div key={place.id} className="flex items-center justify-between gap-3">
                              <span className="text-sm text-foreground truncate">{place.label}</span>
                              <span className="text-xs text-muted-foreground">{place.days} days</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
              </div>
            )}

            {locationSubTab === "metro" && (
              <>
              <div className="space-y-4">
              <div className="text-xs uppercase tracking-[0.35em] text-muted-foreground">Metro and principal cities</div>
              <div className="grid gap-6 lg:grid-cols-3">
                <Card className={locationCardClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Principal city network</h2>
                      <p className="text-sm text-muted-foreground">
                        Suburb and satellite connections by principal city.
                      </p>
                    </div>
                    {metroPrincipalStats.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No metro links yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {metroPrincipalStats.map((entry) => (
                          <div key={entry.principalId} className="space-y-2">
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-sm text-foreground truncate">{entry.label}</span>
                              <span className="text-xs text-muted-foreground">{entry.totalCount} links</span>
                            </div>
                            <div className="flex items-center gap-3 text-xs text-muted-foreground">
                              <span>{entry.suburbCount} suburbs</span>
                              <span>{entry.satelliteCount} satellites</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                              <div className="flex h-full">
                                <div
                                  className="h-full bg-emerald-500/60"
                                  style={{ width: `${entry.suburbShare * 100}%` }}
                                />
                                <div
                                  className="h-full bg-sky-400/60"
                                  style={{ width: `${entry.satelliteShare * 100}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className={locationCardMutedClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Metro coverage</h2>
                      <p className="text-sm text-muted-foreground">
                        Days tagged inside principal city networks.
                      </p>
                    </div>
                    {metroCoverageStats.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No metro-tagged days yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {metroCoverageStats.map((entry) => (
                          <div key={entry.principalId} className="space-y-2">
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-sm text-foreground truncate">{entry.label}</span>
                              <span className="text-xs text-muted-foreground">
                                {entry.totalDays} days | {entry.share}% of tagged days
                              </span>
                            </div>
                            <div className="text-xs text-muted-foreground">
                              Core {entry.coreDays} | Linked {entry.linkedDays}
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                              <div className="flex h-full">
                                <div
                                  className="h-full bg-emerald-500/60"
                                  style={{
                                    width: `${entry.totalDays ? (entry.coreDays / entry.totalDays) * 100 : 0}%`,
                                  }}
                                />
                                <div
                                  className="h-full bg-fuchsia-500/60"
                                  style={{
                                    width: `${entry.totalDays ? (entry.linkedDays / entry.totalDays) * 100 : 0}%`,
                                  }}
                                />
                              </div>
                            </div>
                          </div>
                        ))}
                        <div className="flex items-center gap-3 text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                          <span className="h-2 w-2 rounded-full bg-emerald-500/60" />
                          Core
                          <span className="h-2 w-2 rounded-full bg-fuchsia-500/60" />
                          Linked
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className={locationCardMutedClass}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Core vs linked scores</h2>
                      <p className="text-sm text-muted-foreground">
                        Visit-weighted scores with tag coverage context.
                      </p>
                    </div>
                    {metroScoreBreakdownTop.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No scored metro networks yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {metroScoreBreakdownTop.map((entry) => {
                          const coreGrade =
                            entry.coreLivability !== null
                              ? LIVABILITY_GRADE_BY_VALUE.get(Math.round(entry.coreLivability)) ?? "NA"
                              : "NA"
                          const linkedGrade =
                            entry.linkedLivability !== null
                              ? LIVABILITY_GRADE_BY_VALUE.get(Math.round(entry.linkedLivability)) ?? "NA"
                              : "NA"
                          const cityGrade =
                            entry.cityLivability !== null
                              ? LIVABILITY_GRADE_BY_VALUE.get(Math.round(entry.cityLivability)) ?? "NA"
                              : "NA"
                          const hasLinked = entry.linkedTagDays > 0
                          return (
                            <div key={entry.principalId} className="space-y-2">
                              <div className="flex items-center justify-between gap-3">
                                <span className="text-sm text-foreground truncate">{entry.label}</span>
                                <span className="text-xs text-muted-foreground">
                                  {entry.totalTagDays} days
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                                <span>
                                  Core {entry.coreTagDays} days
                                  {hasLinked ? ` | Linked ${entry.linkedTagDays} days` : ""}
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                                <span className={cn("font-semibold", getPersonalScoreTone(entry.corePersonal))}>
                                  Core Personal {entry.corePersonal ?? "NA"}
                                </span>
                                <span className={cn("font-semibold", getLivabilityToneByValue(entry.coreLivability))}>
                                  Core Livability {coreGrade}
                                </span>
                                {hasLinked && (
                                  <span className={cn("font-semibold", getPersonalScoreTone(entry.linkedPersonal))}>
                                    Linked Personal {entry.linkedPersonal ?? "NA"}
                                  </span>
                                )}
                                {hasLinked && (
                                  <span className={cn("font-semibold", getLivabilityToneByValue(entry.linkedLivability))}>
                                    Linked Livability {linkedGrade}
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                City score:{" "}
                                <span className={cn("font-semibold", getPersonalScoreTone(entry.cityPersonal))}>
                                  {entry.cityPersonal ?? "NA"}
                                </span>{" "}
                                |{" "}
                                <span className={cn("font-semibold", getLivabilityToneByValue(entry.cityLivability))}>
                                  {cityGrade}
                                </span>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>

            <div className="space-y-4">
              <div className="text-xs uppercase tracking-[0.35em] text-muted-foreground">Metro analysis</div>
              <Card className={locationCardClass}>
                <CardContent className="p-4 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold">Metro analysis console</h2>
                      <p className="text-sm text-muted-foreground">
                        Deep dive into a principal city network with coverage, scores, and travel signals.
                      </p>
                    </div>
                    <Select
                      value={metroAnalysisPrincipalId ?? ""}
                      onValueChange={setMetroAnalysisPrincipalId}
                      disabled={metroPrincipalList.length === 0}
                    >
                      <SelectTrigger className="h-8 w-[220px]">
                        <SelectValue placeholder="Select principal city" />
                      </SelectTrigger>
                      <SelectContent>
                        {metroPrincipalList.map((entry) => (
                          <SelectItem key={entry.id} value={entry.id}>
                            {entry.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {metroPrincipalList.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No metro relationships yet. Add principal city links in Places to unlock this analysis.
                    </p>
                  ) : !selectedMetroSummary ? (
                    <p className="text-sm text-muted-foreground">
                      No metro data available yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {selectedMetroSummary.totalDays === 0 && (
                        <p className="text-sm text-muted-foreground">
                          No tagged days inside this metro network yet.
                        </p>
                      )}
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        <div className="rounded-lg border border-white/5 bg-black/80 p-3">
                          <div className="text-[11px] uppercase tracking-[0.3em] text-muted-foreground">
                            Tagged days
                          </div>
                          <div className="text-lg font-semibold text-emerald-300">
                            {selectedMetroSummary.totalDays}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {daysTaggedCount
                              ? `${Math.round((selectedMetroSummary.totalDays / daysTaggedCount) * 100)}% of all tagged days`
                              : "No tags yet"}
                          </div>
                        </div>
                        <div className="rounded-lg border border-white/5 bg-black/80 p-3">
                          <div className="text-[11px] uppercase tracking-[0.3em] text-muted-foreground">
                            Core days
                          </div>
                          <div className="text-lg font-semibold text-emerald-400">
                            {selectedMetroSummary.coreDays}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {selectedMetroSummary.totalDays
                              ? `${Math.round((selectedMetroSummary.coreDays / selectedMetroSummary.totalDays) * 100)}% of metro`
                              : "No core days"}
                          </div>
                        </div>
                        <div className="rounded-lg border border-white/5 bg-black/80 p-3">
                          <div className="text-[11px] uppercase tracking-[0.3em] text-muted-foreground">
                            Linked days
                          </div>
                          <div className="text-lg font-semibold text-fuchsia-300">
                            {selectedMetroSummary.linkedDays}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {selectedMetroSummary.totalDays
                              ? `${Math.round((selectedMetroSummary.linkedDays / selectedMetroSummary.totalDays) * 100)}% of metro`
                              : "No linked days"}
                          </div>
                        </div>
                        <div className="rounded-lg border border-white/5 bg-black/80 p-3">
                          <div className="text-[11px] uppercase tracking-[0.3em] text-muted-foreground">
                            Unique places
                          </div>
                          <div className="text-lg font-semibold text-sky-300">
                            {selectedMetroSummary.uniquePlaces}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {selectedMetroSummary.uniqueCities} city anchors
                          </div>
                        </div>
                        <div className="rounded-lg border border-white/5 bg-black/80 p-3">
                          <div className="text-[11px] uppercase tracking-[0.3em] text-muted-foreground">
                            Linked cities
                          </div>
                          <div className="text-lg font-semibold text-cyan-300">
                            {selectedMetroLinkedCityNetworkCount}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {selectedMetroNetworkCounts.cities} core cities
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {selectedMetroSummary && (
                <>
                  <div className="grid gap-6 lg:grid-cols-3">
                    <Card className={locationCardClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Coverage over time</h2>
                          <p className="text-sm text-muted-foreground">
                            Core vs linked days per month inside this metro.
                          </p>
                        </div>
                        {selectedMetroMonthlySeries.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No metro-tagged days yet.</p>
                        ) : (
                          <div className="h-60 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={selectedMetroMonthlySeries} margin={{ left: 12, right: 12 }}>
                                <CartesianGrid strokeDasharray="4 4" className={chartGrid} vertical={false} />
                                <ChartXAxis dataKey="label" tick={axisTickSmall} />
                                <ChartYAxis tick={axisTickSmall} width={26} />
                                <Tooltip {...tooltipBaseProps} />
                                <Legend {...legendBaseProps} />
                                <Bar
                                  dataKey="coreDays"
                                  name="Core days"
                                  stackId="days"
                                  fill={CHART_COLORS.positive}
                                  radius={[6, 6, 0, 0]}
                                />
                                <Bar
                                  dataKey="linkedDays"
                                  name="Linked days"
                                  stackId="days"
                                  fill={CHART_COLORS.primary}
                                  radius={[6, 6, 0, 0]}
                                />
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    <Card className={locationCardMutedClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Weekday cadence</h2>
                          <p className="text-sm text-muted-foreground">Avg tags per day inside this metro.</p>
                        </div>
                        {selectedMetroWeekdayStats.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No tagged days yet.</p>
                        ) : (
                          <div className="h-56 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={selectedMetroWeekdayStats} margin={{ left: 12, right: 12 }}>
                                <CartesianGrid strokeDasharray="4 4" className={chartGrid} vertical={false} />
                                <ChartXAxis dataKey="label" tick={axisTickSmall} />
                                <ChartYAxis tick={axisTickSmall} width={24} />
                                <Tooltip {...tooltipBaseProps} formatter={(value) => [value, "Avg tags"]} />
                                <Bar dataKey="avg" fill={CHART_COLORS.info} radius={[6, 6, 6, 6]} />
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    <Card className={locationCardMutedClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">New vs repeat days</h2>
                          <p className="text-sm text-muted-foreground">
                            Days that included a first-time place in this metro.
                          </p>
                        </div>
                        {selectedMetroNewRepeatStats.daysWithTags === 0 ? (
                          <p className="text-sm text-muted-foreground">No tagged days yet.</p>
                        ) : (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-muted-foreground">Days with new places</span>
                              <span className="font-semibold">
                                {selectedMetroNewRepeatStats.daysWithNew}
                              </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-white/5 overflow-hidden">
                              <div
                                className="h-full bg-emerald-500/60"
                                style={{
                                  width: `${Math.round(
                                    (selectedMetroNewRepeatStats.daysWithNew / selectedMetroNewRepeatStats.daysWithTags) *
                                      100
                                  )}%`,
                                }}
                              />
                            </div>
                            <div className="flex items-center justify-between text-xs text-muted-foreground">
                              <span>{selectedMetroNewRepeatStats.daysWithNew} new-day hits</span>
                              <span>
                                {selectedMetroNewRepeatStats.daysWithTags - selectedMetroNewRepeatStats.daysWithNew} repeat days
                              </span>
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>

                  <div className="grid gap-6 lg:grid-cols-3">
                    <Card className={locationCardClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Network composition</h2>
                          <p className="text-sm text-muted-foreground">
                            Core network makeup and linked city count.
                          </p>
                        </div>
                        <div className="grid gap-2 text-sm">
                          <div className="flex items-center justify-between text-muted-foreground">
                            <span>Core cities</span>
                            <span className="text-foreground">{selectedMetroNetworkCounts.cities}</span>
                          </div>
                          <div className="flex items-center justify-between text-muted-foreground">
                            <span>Core boroughs</span>
                            <span className="text-foreground">{selectedMetroNetworkCounts.boroughs}</span>
                          </div>
                          <div className="flex items-center justify-between text-muted-foreground">
                            <span>Core neighborhoods</span>
                            <span className="text-foreground">{selectedMetroNetworkCounts.neighborhoods}</span>
                          </div>
                          <div className="flex items-center justify-between text-muted-foreground">
                            <span>Core POIs</span>
                            <span className="text-foreground">{selectedMetroNetworkCounts.pois}</span>
                          </div>
                          <div className="flex items-center justify-between text-muted-foreground">
                            <span>Linked cities</span>
                            <span className="text-foreground">{selectedMetroLinkedCityNetworkCount}</span>
                          </div>
                        </div>
                        <div className="pt-2 text-xs text-muted-foreground">
                          {selectedMetroSummary.uniquePlaces} total places | {selectedMetroSummary.uniqueCities} city anchors
                        </div>
                      </CardContent>
                    </Card>

                    <Card className={locationCardMutedClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Linked city network</h2>
                          <p className="text-sm text-muted-foreground">
                            Cities connected to this principal metro, with link path and county context.
                          </p>
                        </div>
                        {selectedMetroLinkedCities.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No linked cities yet.</p>
                        ) : (
                          (() => {
                            const showAll = Boolean(metroShowAll.linkedCities)
                            const visibleCities = showAll
                              ? selectedMetroLinkedCities
                              : selectedMetroLinkedCities.slice(0, METRO_LIST_CAPS.linkedCities)
                            const hasMore = selectedMetroLinkedCities.length > METRO_LIST_CAPS.linkedCities
                            return (
                              <div className="space-y-3">
                                {visibleCities.map((entry) => {
                                  const relationTone =
                                    entry.relationType === "satellite"
                                      ? "border-sky-500/40 bg-sky-500/10 text-sky-300"
                                      : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                                  return (
                                    <div key={entry.id} className="space-y-2">
                                      <div className="flex items-center justify-between gap-3">
                                        <div className="min-w-0">
                                          <div className="text-sm font-semibold text-foreground truncate">
                                            {entry.label}
                                          </div>
                                          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                            <span
                                              className={cn(
                                                "rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-[0.2em]",
                                                relationTone
                                              )}
                                            >
                                              {entry.relationType}
                                            </span>
                                            {entry.viaLabel && <span>{entry.viaLabel}</span>}
                                            {entry.countyLabel && <span>{entry.countyLabel}</span>}
                                          </div>
                                        </div>
                                        <div className="text-xs text-muted-foreground">{entry.days} days</div>
                                      </div>
                                      <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                                        <div
                                          className="h-full bg-sky-400/60"
                                          style={{
                                            width: `${maxSelectedMetroLinkedCityDays ? (entry.days / maxSelectedMetroLinkedCityDays) * 100 : 0}%`,
                                          }}
                                        />
                                      </div>
                                    </div>
                                  )
                                })}
                                {hasMore && (
                                  <button
                                    type="button"
                                    onClick={() => toggleMetroShowAll("linkedCities")}
                                    className="text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                                  >
                                    {showAll ? "Show less" : "Show more"}
                                  </button>
                                )}
                              </div>
                            )
                          })()
                        )}
                      </CardContent>
                    </Card>

                    <Card className={locationCardMutedClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Top places in metro</h2>
                          <p className="text-sm text-muted-foreground">
                            Ranked places inside this network, including 0-day entries.
                          </p>
                        </div>
                        {selectedMetroTopPlaces.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No tagged places yet.</p>
                        ) : (
                          (() => {
                            const showAll = Boolean(metroShowAll.topPlaces)
                            const visiblePlaces = showAll
                              ? selectedMetroTopPlaces
                              : selectedMetroTopPlaces.slice(0, METRO_LIST_CAPS.topPlaces)
                            const hasMore = selectedMetroTopPlaces.length > METRO_LIST_CAPS.topPlaces
                            return (
                              <div className="space-y-3">
                                {visiblePlaces.map((place) => (
                                  <div key={place.id} className="space-y-2">
                                    <div className="flex items-center justify-between gap-3">
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                          <span
                                            className={cn(
                                              "h-2 w-2 rounded-full",
                                              place.isCore ? "bg-emerald-400" : "bg-fuchsia-400"
                                            )}
                                          />
                                          <span className="text-sm font-semibold text-foreground truncate">
                                            {place.label}
                                          </span>
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                          {place.placeType.replace("_", " ")} • {place.isCore ? "Core" : "Linked"}
                                        </div>
                                      </div>
                                      <div className="text-xs text-muted-foreground">{place.days} days</div>
                                    </div>
                                    <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                                      <div
                                        className={cn(
                                          "h-full",
                                          place.isCore ? "bg-emerald-500/60" : "bg-fuchsia-500/60"
                                        )}
                                        style={{
                                          width: `${maxSelectedMetroTopPlaceDays ? (place.days / maxSelectedMetroTopPlaceDays) * 100 : 0}%`,
                                        }}
                                      />
                                    </div>
                                  </div>
                                ))}
                                {hasMore && (
                                  <button
                                    type="button"
                                    onClick={() => toggleMetroShowAll("topPlaces")}
                                    className="text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                                  >
                                    {showAll ? "Show less" : "Show more"}
                                  </button>
                                )}
                              </div>
                            )
                          })()
                        )}
                      </CardContent>
                    </Card>
                  </div>

                  <div className="grid gap-6 lg:grid-cols-2">
                    <Card className={locationCardClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Core vs linked score summary</h2>
                          <p className="text-sm text-muted-foreground">
                            Weighted by tagged days inside the metro.
                          </p>
                        </div>
                        {!selectedMetroScore ? (
                          <p className="text-sm text-muted-foreground">No scored places in this metro yet.</p>
                        ) : (
                          <div className="space-y-3">
                            <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                              <span>Core tags {selectedMetroScore.coreTagDays} days</span>
                              {selectedMetroScore.linkedTagDays > 0 && (
                                <span>Linked tags {selectedMetroScore.linkedTagDays} days</span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                              <span className={cn("font-semibold", getPersonalScoreTone(selectedMetroScore.corePersonal))}>
                                Core Personal {selectedMetroScore.corePersonal ?? "NA"}
                              </span>
                              <span className={cn("font-semibold", getLivabilityToneByValue(selectedMetroScore.coreLivability))}>
                                Core Livability{" "}
                                {selectedMetroScore.coreLivability !== null
                                  ? LIVABILITY_GRADE_BY_VALUE.get(Math.round(selectedMetroScore.coreLivability)) ?? "NA"
                                  : "NA"}
                              </span>
                              {selectedMetroScore.linkedTagDays > 0 && (
                                <span className={cn("font-semibold", getPersonalScoreTone(selectedMetroScore.linkedPersonal))}>
                                  Linked Personal {selectedMetroScore.linkedPersonal ?? "NA"}
                                </span>
                              )}
                              {selectedMetroScore.linkedTagDays > 0 && (
                                <span className={cn("font-semibold", getLivabilityToneByValue(selectedMetroScore.linkedLivability))}>
                                  Linked Livability{" "}
                                  {selectedMetroScore.linkedLivability !== null
                                    ? LIVABILITY_GRADE_BY_VALUE.get(Math.round(selectedMetroScore.linkedLivability)) ?? "NA"
                                    : "NA"}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              Principal city score:{" "}
                              <span className={cn("font-semibold", getPersonalScoreTone(selectedMetroScore.cityPersonal))}>
                                {selectedMetroScore.cityPersonal ?? "NA"}
                              </span>{" "}
                              |{" "}
                              <span className={cn("font-semibold", getLivabilityToneByValue(selectedMetroScore.cityLivability))}>
                                {selectedMetroScore.cityLivability !== null
                                  ? LIVABILITY_GRADE_BY_VALUE.get(Math.round(selectedMetroScore.cityLivability)) ?? "NA"
                                  : "NA"}
                              </span>
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    <Card className={locationCardMutedClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Personal component split</h2>
                          <p className="text-sm text-muted-foreground">
                            Core vs linked component averages.
                          </p>
                        </div>
                        {!hasSelectedMetroRatings ? (
                          <p className="text-sm text-muted-foreground">No rated places in this metro yet.</p>
                        ) : (
                          <div className="h-72 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={selectedMetroRatingSeries} layout="vertical" margin={{ left: 24, right: 16 }}>
                                <CartesianGrid strokeDasharray="4 4" className={chartGrid} vertical={false} />
                                <ChartXAxis type="number" tick={axisTick} domain={[0, 5]} />
                                <ChartYAxis type="category" dataKey="label" width={120} tick={axisTickSmall} />
                                <Tooltip {...tooltipBaseProps} />
                                <Legend {...legendBaseProps} />
                                <Bar dataKey="core" fill={CHART_COLORS.positive} radius={[6, 6, 6, 6]} name="Core" />
                                <Bar dataKey="linked" fill={CHART_COLORS.primary} radius={[6, 6, 6, 6]} name="Linked" />
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>

                  <div className="grid gap-6 lg:grid-cols-2">
                    <Card className={locationCardClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <h2 className="text-base font-semibold">Metro Personal rating breakdown</h2>
                            <p className="text-sm text-muted-foreground">
                              Average component scores for rated places in this metro.
                            </p>
                          </div>
                          <Select
                            value={metroRatingCityTypeFilter}
                            onValueChange={setMetroRatingCityTypeFilter}
                            disabled={metroCityTypeOptions.length === 0}
                          >
                            <SelectTrigger className="h-8 w-[190px]">
                              <SelectValue placeholder="All city types" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all">All city types</SelectItem>
                              {metroCityTypeOptions.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        {!hasMetroRatingComponentData ? (
                          <p className="text-sm text-muted-foreground">No rated places in this metro yet.</p>
                        ) : (
                          <div className="h-64 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={metroRatingComponentAverages} layout="vertical" margin={{ left: 24, right: 16 }}>
                                <CartesianGrid strokeDasharray="4 4" className={chartGrid} vertical={false} />
                                <ChartXAxis type="number" tick={axisTick} domain={[0, 5]} />
                                <ChartYAxis type="category" dataKey="label" width={120} tick={axisTickSmall} />
                                <Tooltip {...tooltipBaseProps} />
                                <Bar dataKey="avg" fill={CHART_COLORS.neutral} radius={[6, 6, 6, 6]}>
                                  <LabelList dataKey="avg" {...barLabelPropsVertical} />
                                </Bar>
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    <Card className={locationCardMutedClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Metro highlights by city type</h2>
                          <p className="text-sm text-muted-foreground">
                            Top rated places by city type, including linked cities and neighborhoods.
                          </p>
                        </div>
                        {metroCityTypeHighlights.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No scored places in this metro yet.</p>
                        ) : (
                          <div className="grid gap-3 sm:grid-cols-2">
                            {metroCityTypeHighlights.map((entry) => {
                              const highlightKey = `metro-highlights-${entry.cityType}`
                              const showAll = Boolean(metroShowAll[highlightKey])
                              const visiblePlaces = showAll
                                ? entry.rankedPlaces
                                : entry.rankedPlaces.slice(0, METRO_LIST_CAPS.cityTypeHighlights)
                              const hasMore = entry.rankedPlaces.length > METRO_LIST_CAPS.cityTypeHighlights
                              return (
                                <div key={entry.cityType} className="rounded-lg border border-white/5 bg-black/80 p-3 space-y-2">
                                  <div className="flex items-center justify-between gap-3">
                                    <div className="text-[11px] uppercase tracking-[0.3em] text-muted-foreground">
                                      {entry.label}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                      {entry.placeCount} places • {entry.totalDays} days
                                    </div>
                                  </div>
                                  {entry.status && <div className="text-xs text-muted-foreground">{entry.status}</div>}
                                  <div className="space-y-2">
                                    {visiblePlaces.map((place) => (
                                      <div key={place.id} className="space-y-1">
                                        <div className="flex items-start justify-between gap-3">
                                          <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                              <span
                                                className={cn(
                                                  "h-2 w-2 rounded-full",
                                                  place.isCore ? "bg-emerald-400" : "bg-fuchsia-400"
                                                )}
                                              />
                                              <span className="text-sm font-semibold text-foreground truncate">
                                                {place.label}
                                              </span>
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                              {place.placeType.replace("_", " ")} • {place.isCore ? "Core" : "Linked"}
                                              {place.countyLabel ? ` • ${place.countyLabel}` : ""}
                                            </div>
                                            <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                                              <span className={cn("font-semibold", getPersonalScoreTone(place.personal))}>
                                                Personal {place.personal ?? "NA"}
                                              </span>
                                              <span className={cn("font-semibold", getLivabilityToneByValue(place.livability))}>
                                                Livability {place.livabilityLabel}
                                              </span>
                                            </div>
                                          </div>
                                          <span className="text-xs text-muted-foreground">{place.days} days</span>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                  {hasMore && (
                                    <button
                                      type="button"
                                      onClick={() => toggleMetroShowAll(highlightKey)}
                                      className="text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                                    >
                                      {showAll ? "Show less" : "Show more"}
                                    </button>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>

                  <div className="grid gap-6 lg:grid-cols-3">
                    <Card className={locationCardClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">POI subtype mix</h2>
                          <p className="text-sm text-muted-foreground">
                            Tagged POI days by subtype, split core vs linked.
                          </p>
                        </div>
                        {selectedMetroPoiSubtypeStats.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No POI tags in this metro yet.</p>
                        ) : (
                          (() => {
                            const showAll = Boolean(metroShowAll.poiSubtypes)
                            const visibleStats = showAll
                              ? selectedMetroPoiSubtypeStats
                              : selectedMetroPoiSubtypeStats.slice(0, METRO_LIST_CAPS.poiSubtypes)
                            const hasMore = selectedMetroPoiSubtypeStats.length > METRO_LIST_CAPS.poiSubtypes
                            return (
                              <div className="space-y-3">
                                {visibleStats.map((entry) => (
                                  <div key={entry.subtype} className="space-y-1">
                                    <div className="flex items-center justify-between text-sm">
                                      <span className="text-foreground">{entry.label}</span>
                                      <span className="text-muted-foreground">{entry.days} days</span>
                                    </div>
                                    <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                                      <div className="flex h-full">
                                        <div
                                          className="h-full bg-emerald-500/60"
                                          style={{
                                            width: `${maxSelectedMetroPoiSubtypeDays ? (entry.coreDays / maxSelectedMetroPoiSubtypeDays) * 100 : 0}%`,
                                          }}
                                        />
                                        <div
                                          className="h-full bg-fuchsia-500/60"
                                          style={{
                                            width: `${maxSelectedMetroPoiSubtypeDays ? (entry.linkedDays / maxSelectedMetroPoiSubtypeDays) * 100 : 0}%`,
                                          }}
                                        />
                                      </div>
                                    </div>
                                  </div>
                                ))}
                                <div className="flex items-center gap-3 text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                                  <span className="h-2 w-2 rounded-full bg-emerald-500/60" />
                                  Core
                                  <span className="h-2 w-2 rounded-full bg-fuchsia-500/60" />
                                  Linked
                                </div>
                                {hasMore && (
                                  <button
                                    type="button"
                                    onClick={() => toggleMetroShowAll("poiSubtypes")}
                                    className="text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                                  >
                                    {showAll ? "Show less" : "Show more"}
                                  </button>
                                )}
                              </div>
                            )
                          })()
                        )}
                      </CardContent>
                    </Card>

                    <Card className={locationCardMutedClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">POI utility grades</h2>
                          <p className="text-sm text-muted-foreground">Utility ratings for POIs in this metro.</p>
                        </div>
                        {selectedMetroPoiUtilityDistribution.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No POI grades yet.</p>
                        ) : (
                          <div className="h-56 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={selectedMetroPoiUtilityDistribution} margin={{ left: 12, right: 12 }}>
                                <CartesianGrid strokeDasharray="4 4" className={chartGrid} vertical={false} />
                                <ChartXAxis dataKey="label" tick={axisTickSmall} />
                                <ChartYAxis tick={axisTickSmall} width={24} />
                                <Tooltip {...tooltipBaseProps} />
                                <Bar dataKey="count" fill={CHART_COLORS.neutral} radius={[6, 6, 6, 6]} />
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    <Card className={locationCardMutedClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Top POIs</h2>
                          <p className="text-sm text-muted-foreground">Most tagged POIs in this metro.</p>
                        </div>
                        {selectedMetroTopPois.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No POI tags yet.</p>
                        ) : (
                          (() => {
                            const showAll = Boolean(metroShowAll.topPois)
                            const visiblePlaces = showAll
                              ? selectedMetroTopPois
                              : selectedMetroTopPois.slice(0, METRO_LIST_CAPS.topPois)
                            const hasMore = selectedMetroTopPois.length > METRO_LIST_CAPS.topPois
                            return (
                              <div className="space-y-3">
                                {visiblePlaces.map((place) => (
                                  <div key={place.id} className="flex items-center justify-between gap-3">
                                    <span className="text-sm text-foreground truncate">{place.label}</span>
                                    <span className="text-xs text-muted-foreground">{place.days} days</span>
                                  </div>
                                ))}
                                {hasMore && (
                                  <button
                                    type="button"
                                    onClick={() => toggleMetroShowAll("topPois")}
                                    className="text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                                  >
                                    {showAll ? "Show less" : "Show more"}
                                  </button>
                                )}
                              </div>
                            )
                          })()
                        )}
                      </CardContent>
                    </Card>
                  </div>

                  <div className="grid gap-6 lg:grid-cols-3">
                    <Card className={locationCardClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Home base share</h2>
                          <p className="text-sm text-muted-foreground">Current residency days inside the metro.</p>
                        </div>
                        {selectedMetroHomeBaseShare.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No residence tags yet.</p>
                        ) : (
                          <div className="space-y-4">
                            <div className="h-56 w-full">
                              <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                  <Tooltip {...tooltipBaseProps} />
                                  <Pie
                                    data={selectedMetroHomeBaseShare}
                                    dataKey="count"
                                    nameKey="label"
                                    innerRadius={50}
                                    outerRadius={80}
                                    paddingAngle={3}
                                  >
                                    <Label content={makeCenterLabel(String(selectedMetroSummary.totalDays), "days")} />
                                    {selectedMetroHomeBaseShare.map((entry) => (
                                      <Cell key={entry.label} fill={entry.color} />
                                    ))}
                                  </Pie>
                                </PieChart>
                              </ResponsiveContainer>
                            </div>
                            <div className="space-y-2 text-xs text-muted-foreground">
                              {selectedMetroHomeBaseShare.map((entry) => (
                                <div key={entry.label} className="flex items-center gap-2">
                                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: entry.color }} />
                                  <span className="truncate">{entry.label}</span>
                                  <span className="ml-auto text-foreground">{entry.count}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    <Card className={locationCardMutedClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Residency footprint</h2>
                          <p className="text-sm text-muted-foreground">Places marked current or previous residence.</p>
                        </div>
                        {selectedMetroLivedPlaces.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No residency tags yet.</p>
                        ) : (
                          (() => {
                            const showAll = Boolean(metroShowAll.livedPlaces)
                            const visiblePlaces = showAll
                              ? selectedMetroLivedPlaces
                              : selectedMetroLivedPlaces.slice(0, METRO_LIST_CAPS.livedPlaces)
                            const hasMore = selectedMetroLivedPlaces.length > METRO_LIST_CAPS.livedPlaces
                            return (
                              <div className="space-y-3">
                                {visiblePlaces.map((place) => (
                                  <div key={place.id} className="flex items-center justify-between gap-3">
                                    <div className="min-w-0">
                                      <div className="text-sm font-semibold text-foreground truncate">{place.label}</div>
                                      <div className="text-xs text-muted-foreground">{place.status} residence</div>
                                    </div>
                                    <span className="text-xs text-muted-foreground">{place.days} days</span>
                                  </div>
                                ))}
                                {hasMore && (
                                  <button
                                    type="button"
                                    onClick={() => toggleMetroShowAll("livedPlaces")}
                                    className="text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                                  >
                                    {showAll ? "Show less" : "Show more"}
                                  </button>
                                )}
                              </div>
                            )
                          })()
                        )}
                      </CardContent>
                    </Card>

                    <Card className={locationCardMutedClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">{APP_BRAND.name} anchors</h2>
                          <p className="text-sm text-muted-foreground">Frequent and overnight spots in this metro.</p>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="space-y-2">
                            <div className="text-xs uppercase tracking-[0.25em] text-muted-foreground">Frequent</div>
                            {selectedMetroFrequentPlaces.length === 0 ? (
                              <p className="text-sm text-muted-foreground">No frequent tags yet.</p>
                            ) : (
                              (() => {
                                const showAll = Boolean(metroShowAll.frequentPlaces)
                                const visiblePlaces = showAll
                                  ? selectedMetroFrequentPlaces
                                  : selectedMetroFrequentPlaces.slice(0, METRO_LIST_CAPS.frequentPlaces)
                                const hasMore = selectedMetroFrequentPlaces.length > METRO_LIST_CAPS.frequentPlaces
                                return (
                                  <div className="space-y-2">
                                    {visiblePlaces.map((place) => (
                                      <div key={place.id} className="flex items-center justify-between gap-3">
                                        <span className="text-sm text-foreground truncate">{place.label}</span>
                                        <span className="text-xs text-muted-foreground">{place.days} days</span>
                                      </div>
                                    ))}
                                    {hasMore && (
                                      <button
                                        type="button"
                                        onClick={() => toggleMetroShowAll("frequentPlaces")}
                                        className="text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                                      >
                                        {showAll ? "Show less" : "Show more"}
                                      </button>
                                    )}
                                  </div>
                                )
                              })()
                            )}
                          </div>
                          <div className="space-y-2">
                            <div className="text-xs uppercase tracking-[0.25em] text-muted-foreground">Overnight</div>
                            {selectedMetroOvernightPlaces.length === 0 ? (
                              <p className="text-sm text-muted-foreground">No overnight tags yet.</p>
                            ) : (
                              (() => {
                                const showAll = Boolean(metroShowAll.overnightPlaces)
                                const visiblePlaces = showAll
                                  ? selectedMetroOvernightPlaces
                                  : selectedMetroOvernightPlaces.slice(0, METRO_LIST_CAPS.overnightPlaces)
                                const hasMore = selectedMetroOvernightPlaces.length > METRO_LIST_CAPS.overnightPlaces
                                return (
                                  <div className="space-y-2">
                                    {visiblePlaces.map((place) => (
                                      <div key={place.id} className="flex items-center justify-between gap-3">
                                        <span className="text-sm text-foreground truncate">{place.label}</span>
                                        <span className="text-xs text-muted-foreground">{place.days} days</span>
                                      </div>
                                    ))}
                                    {hasMore && (
                                      <button
                                        type="button"
                                        onClick={() => toggleMetroShowAll("overnightPlaces")}
                                        className="text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                                      >
                                        {showAll ? "Show less" : "Show more"}
                                      </button>
                                    )}
                                  </div>
                                )
                              })()
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>

                  <div className="grid gap-6 lg:grid-cols-3">
                    <Card className={locationCardClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Vacation days in metro</h2>
                          <p className="text-sm text-muted-foreground">
                            Monthly vacation-tagged days inside this network.
                          </p>
                        </div>
                        {selectedMetroVacationMonthlySeries.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No vacation tags inside this metro yet.</p>
                        ) : (
                          <div className="space-y-3">
                            <div className="text-xs text-muted-foreground">
                              {selectedMetroVacationDayCount} vacation days •{" "}
                              {selectedMetroSummary.totalDays
                                ? `${Math.round((selectedMetroVacationDayCount / selectedMetroSummary.totalDays) * 100)}% of metro days`
                                : "0%"}
                            </div>
                            <div className="h-56 w-full">
                              <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={selectedMetroVacationMonthlySeries} margin={{ left: 12, right: 12 }}>
                                  <CartesianGrid strokeDasharray="4 4" className={chartGrid} vertical={false} />
                                  <ChartXAxis dataKey="label" tick={axisTickSmall} />
                                  <ChartYAxis tick={axisTickSmall} width={26} />
                                  <Tooltip {...tooltipBaseProps} />
                                  <Legend {...legendBaseProps} />
                                  <Bar dataKey="taggedDays" fill={CHART_COLORS.muted} radius={[6, 6, 6, 6]} name="Tagged days" />
                                  <Bar dataKey="vacationDays" fill={CHART_COLORS.info} radius={[6, 6, 6, 6]} name="Vacation days" />
                                </BarChart>
                              </ResponsiveContainer>
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    <Card className={locationCardMutedClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Vacation hubs</h2>
                          <p className="text-sm text-muted-foreground">
                            Places flagged as vacation inside this metro.
                          </p>
                        </div>
                        {selectedMetroVacationPlaces.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No vacation places tagged yet.</p>
                        ) : (
                          (() => {
                            const showAll = Boolean(metroShowAll.vacationPlaces)
                            const visiblePlaces = showAll
                              ? selectedMetroVacationPlaces
                              : selectedMetroVacationPlaces.slice(0, METRO_LIST_CAPS.vacationPlaces)
                            const hasMore = selectedMetroVacationPlaces.length > METRO_LIST_CAPS.vacationPlaces
                            return (
                              <div className="space-y-3">
                                {visiblePlaces.map((place) => (
                                  <div key={place.id} className="flex items-center justify-between gap-3">
                                    <span className="text-sm text-foreground truncate">{place.label}</span>
                                    <span className="text-xs text-muted-foreground">{place.days} days</span>
                                  </div>
                                ))}
                                {hasMore && (
                                  <button
                                    type="button"
                                    onClick={() => toggleMetroShowAll("vacationPlaces")}
                                    className="text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                                  >
                                    {showAll ? "Show less" : "Show more"}
                                  </button>
                                )}
                              </div>
                            )
                          })()
                        )}
                      </CardContent>
                    </Card>

                    <Card className={locationCardMutedClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Airport usage</h2>
                          <p className="text-sm text-muted-foreground">
                            Airport-tagged days inside this metro.
                          </p>
                        </div>
                        {selectedMetroAirportUsage.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No airport tags in this metro yet.</p>
                        ) : (
                          (() => {
                            const showAll = Boolean(metroShowAll.airportUsage)
                            const visibleAirports = showAll
                              ? selectedMetroAirportUsage
                              : selectedMetroAirportUsage.slice(0, METRO_LIST_CAPS.airportUsage)
                            const hasMore = selectedMetroAirportUsage.length > METRO_LIST_CAPS.airportUsage
                            return (
                              <div className="space-y-3">
                                {visibleAirports.map((entry) => (
                                  <div key={entry.id} className="flex items-center justify-between gap-3">
                                    <span className="text-sm text-foreground truncate">{entry.label}</span>
                                    <span className="text-xs text-muted-foreground">{entry.days} days</span>
                                  </div>
                                ))}
                                {hasMore && (
                                  <button
                                    type="button"
                                    onClick={() => toggleMetroShowAll("airportUsage")}
                                    className="text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                                  >
                                    {showAll ? "Show less" : "Show more"}
                                  </button>
                                )}
                              </div>
                            )
                          })()
                        )}
                      </CardContent>
                    </Card>
                  </div>

                  <div className="grid gap-6 lg:grid-cols-2">
                    <Card className={locationCardClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Score gaps</h2>
                          <p className="text-sm text-muted-foreground">
                            Missing metadata and unscored places inside the metro.
                          </p>
                        </div>
                        <div className="space-y-3 text-sm">
                          <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">Missing city type</span>
                            <span className="font-semibold text-foreground">{selectedMetroMissingMetadataCounts.missingCityType}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">Missing livability grade</span>
                            <span className="font-semibold text-foreground">{selectedMetroMissingMetadataCounts.missingLivability}</span>
                          </div>
                        </div>
                        <div className="pt-2">
                          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">
                            Most visited unscored
                          </div>
                          {selectedMetroUnscoredPlaces.length === 0 ? (
                            <p className="text-sm text-muted-foreground">No unscored visits yet.</p>
                          ) : (
                            (() => {
                              const showAll = Boolean(metroShowAll.unscoredPlaces)
                              const visiblePlaces = showAll
                                ? selectedMetroUnscoredPlaces
                                : selectedMetroUnscoredPlaces.slice(0, METRO_LIST_CAPS.unscoredPlaces)
                              const hasMore = selectedMetroUnscoredPlaces.length > METRO_LIST_CAPS.unscoredPlaces
                              return (
                                <div className="mt-2 space-y-2">
                                  {visiblePlaces.map((place) => (
                                    <div key={place.id} className="flex items-center justify-between gap-3">
                                      <span className="text-sm text-foreground truncate">{place.label}</span>
                                      <span className="text-xs text-muted-foreground">{place.days} days</span>
                                    </div>
                                  ))}
                                  {hasMore && (
                                    <button
                                      type="button"
                                      onClick={() => toggleMetroShowAll("unscoredPlaces")}
                                      className="text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                                    >
                                      {showAll ? "Show less" : "Show more"}
                                    </button>
                                  )}
                                </div>
                              )
                            })()
                          )}
                        </div>
                      </CardContent>
                    </Card>

                    <Card className={locationCardMutedClass}>
                      <CardContent className="p-4 sm:p-6 space-y-4">
                        <div>
                          <h2 className="text-base font-semibold">Metro comparisons</h2>
                          <p className="text-sm text-muted-foreground">
                            Most tagged principal networks this range.
                          </p>
                        </div>
                        {metroComparisonList.length === 0 ? (
                          <p className="text-sm text-muted-foreground">No metro comparisons yet.</p>
                        ) : (
                          (() => {
                            const showAll = Boolean(metroShowAll.comparisons)
                            const visibleMetros = showAll
                              ? metroComparisonList
                              : metroComparisonList.slice(0, METRO_LIST_CAPS.comparisons)
                            const hasMore = metroComparisonList.length > METRO_LIST_CAPS.comparisons
                            return (
                              <div className="space-y-3">
                                {visibleMetros.map((entry) => (
                                  <div key={entry.id} className="space-y-2">
                                    <div className="flex items-center justify-between gap-3">
                                      <span className="text-sm text-foreground truncate">{entry.label}</span>
                                      <span className="text-xs text-muted-foreground">{entry.totalDays} days</span>
                                    </div>
                                    <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                                      <div className="flex h-full">
                                        <div
                                          className="h-full bg-emerald-500/60"
                                          style={{
                                            width: `${entry.totalDays ? (entry.coreDays / entry.totalDays) * 100 : 0}%`,
                                          }}
                                        />
                                        <div
                                          className="h-full bg-fuchsia-500/60"
                                          style={{
                                            width: `${entry.totalDays ? (entry.linkedDays / entry.totalDays) * 100 : 0}%`,
                                          }}
                                        />
                                      </div>
                                    </div>
                                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                                      <span className={cn("font-semibold", getPersonalScoreTone(entry.corePersonal))}>
                                        Core Personal {entry.corePersonal ?? "NA"}
                                      </span>
                                      <span className={cn("font-semibold", getLivabilityToneByValue(entry.coreLivability))}>
                                        Livability{" "}
                                        {entry.coreLivability !== null
                                          ? LIVABILITY_GRADE_BY_VALUE.get(Math.round(entry.coreLivability)) ?? "NA"
                                          : "NA"}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                                {hasMore && (
                                  <button
                                    type="button"
                                    onClick={() => toggleMetroShowAll("comparisons")}
                                    className="text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                                  >
                                    {showAll ? "Show less" : "Show more"}
                                  </button>
                                )}
                              </div>
                            )
                          })()
                        )}
                      </CardContent>
                    </Card>
                  </div>
                </>
              )}
            </div>
              </>
            )}
          </div>
        )}

        {activeTab === "snapshots" && (
          <div className="overflow-x-auto">
            <div className="flex gap-2 min-w-max">
              {SNAPSHOT_SUB_TABS.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setSnapshotSubTab(tab.id)}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-200",
                    "whitespace-nowrap border",
                    snapshotSubTab === tab.id
                      ? "bg-fuchsia-500/15 text-fuchsia-400 border-fuchsia-500/40"
                      : "bg-muted text-muted-foreground border-transparent hover:bg-muted/80"
                  )}
                >
                  {tab.label}
                </button>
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
                      <ChartXAxis dataKey="period" tick={axisTick} tickFormatter={formatDateTick} />
                      <ChartYAxis tick={axisTick} width={36} />
                      <ReferenceLine y={0} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
                      <Tooltip {...tooltipBaseProps}
                        labelFormatter={(value) => formatDateTick(String(value))}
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
                  <h2 className="text-base font-semibold">Mood vs sleep</h2>
                  <p className="text-sm text-foreground/70">
                    High mood + high sleep = green, low mood + low sleep = red.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.positive }} />
                      High mood + high sleep
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.neutral }} />
                      High mood + low sleep
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.info }} />
                      Low mood + high sleep
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.negative }} />
                      Low mood + low sleep
                    </span>
                  </div>
                </div>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ bottom: 20, left: 8, right: 8 }}>
                      <CartesianGrid strokeDasharray="4 4" className={chartGrid} />
                      <ReferenceLine x={7} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
                      <ReferenceLine y={6} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
                      <ChartXAxis
                        type="number"
                        dataKey="sleep"
                        name="Sleep"
                        tick={axisTick}
                        domain={[3.5, 10.5]}
                        ticks={[4, 5, 6, 7, 8, 9, 10]}
                        label={{ value: "Sleep (hrs)", position: "insideBottom", offset: -6, ...axisLabel }}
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
                      <Scatter data={moodVsSleep}>
                        {moodVsSleep.map((point, index) => (
                          <Cell key={`${point.sleep}-${point.mood}-${index}`} fill={point.color} />
                        ))}
                      </Scatter>
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card className="border shadow-sm rounded-lg">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold">Mood vs social usage</h2>
                  <p className="text-sm text-foreground/70">
                    High mood + low usage = green, low mood + high usage = red.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.positive }} />
                      High mood + low usage
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.neutral }} />
                      High mood + high usage
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.info }} />
                      Low mood + low usage
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.negative }} />
                      Low mood + high usage
                    </span>
                  </div>
                </div>
                <div className="h-72">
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
              </CardContent>
            </Card>

            {calorieTrackingEnabled && (
              <Card className="border shadow-sm rounded-lg">
                <CardContent className="p-4 sm:p-6 space-y-4">
                  <div>
                    <h2 className="text-base font-semibold">Mood vs calorie delta</h2>
                    <p className="text-sm text-foreground/70">
                      High mood + surplus = green, low mood + deficit = red.
                    </p>
                    <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.positive }} />
                        High mood + surplus
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.neutral }} />
                        High mood + deficit
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.info }} />
                        Low mood + surplus
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.negative }} />
                        Low mood + deficit
                      </span>
                    </div>
                  </div>
                  <div className="h-72">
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
                        High mood + low weed = green, low mood + high weed = red.
                      </p>
                      <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.positive }} />
                          High mood + low weed
                        </span>
                        <span className="inline-flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.neutral }} />
                          High mood + high weed
                        </span>
                        <span className="inline-flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.info }} />
                          Low mood + low weed
                        </span>
                        <span className="inline-flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.negative }} />
                          Low mood + high weed
                        </span>
                      </div>
                    </div>
                    <div className="h-72">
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
                  </CardContent>
                </Card>

                <Card className="border shadow-sm rounded-lg">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold">Weed usage vs sleep</h2>
                      <p className="text-sm text-foreground/70">
                        Low weed + high sleep = green, high weed + low sleep = red.
                      </p>
                      <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.positive }} />
                          Low weed + high sleep
                        </span>
                        <span className="inline-flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.neutral }} />
                          Low weed + low sleep
                        </span>
                        <span className="inline-flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.info }} />
                          High weed + high sleep
                        </span>
                        <span className="inline-flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.negative }} />
                          High weed + low sleep
                        </span>
                      </div>
                    </div>
                    <div className="h-72">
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
          activeTab !== "lifestyle" && (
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
            {workoutEntries.length === 0 ? (
              <Card className="border shadow-sm rounded-lg lg:col-span-2">
                <CardContent className="p-4 sm:p-6 text-sm text-muted-foreground">
                  No workout entries logged in this range.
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
                        Best logged load per week for key lifts.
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
                            <Line type="monotone" dataKey="incline_barbell_bench" name="Incline bench" stroke={CHART_COLORS.positive} strokeWidth={2} dot={false} />
                            <Line type="monotone" dataKey="barbell_bench_press" name="Bench press" stroke={CHART_COLORS.info} strokeWidth={2} dot={false} />
                            <Line type="monotone" dataKey="back_squat" name="Back squat" stroke={CHART_COLORS.neutral} strokeWidth={2} dot={false} />
                            <Line type="monotone" dataKey="rdl" name="RDL" stroke={CHART_COLORS.neutral} strokeWidth={2} dot={false} />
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
                        Where most lift sessions happen.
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
                      <h2 className="text-base font-semibold">Gym usage by program day</h2>
                      <p className="text-sm text-foreground/70">
                        Where you train for each lift day.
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
                      <h2 className="text-base font-semibold">Lift consistency heatmap</h2>
                      <p className="text-sm text-foreground/70">
                        Daily completion for programmed lifts.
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
                          <h2 className="text-base font-semibold">Sex stats</h2>
                          <p className="text-sm text-foreground/70">
                            Weekly and monthly averages for this range.
                          </p>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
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
    </section>
  )
}
