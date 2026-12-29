"use client"

import { useCallback, useState, useEffect, useMemo, useRef } from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import {
  Dumbbell,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { EventsSelector, EventWithUsage } from "@/components/events-selector"
import { MindReflectionSelector } from "@/components/daily/mind-reflection-selector"
import {
  CollapsibleOuraPanel,
  DailyContextPanel,
  DailyMindFocusPanel,
  DailyMindReflectionPanel,
  DailySupplementsPanel,
  Panel,
  SliderField,
} from "@/components/daily/daily-form-panels"
import { useAppSettings } from "@/components/app-settings-provider"
import { useConfig } from "@/components/config-provider"
import { useUserSettings } from "@/components/user-settings-provider"
import {
  applyEventToDateRange,
  clearEventFromDateRange,
  getOrCreateEntryByDate,
  updateEntryByDate,
  wipeEntry,
} from "@/app/actions/daily-entries"
import { getDailyBootstrap, type DailyBootstrapPayload } from "@/app/actions/daily-bootstrap"
import { saveDailySupplementLogsByDate } from "@/app/actions/daily-supplements"
import { getOuraStatus, syncOuraForDate } from "@/app/actions/oura"
import { setDailyEntryLocations } from "@/app/actions/daily-entry-locations"
import { getGymsByIds, type GymRow } from "@/app/actions/gyms"
import { getPlacesWithAncestorsByIds, type PlaceRow } from "@/app/actions/places"
import { formatDateLowercase, dateStringToDate } from "@/lib/date-utils"
import { formatDateForDB } from "@/lib/calendar-utils"
import { buildScopedSettingsHref, withReturnTo } from "@/lib/navigation"
import { startRoutePerfTrace, endRoutePerfTrace } from "@/lib/route-perf"
import { getWeedMethodLabel, normalizeWeedMethod, type WeedUsageMethod, type WeedUsageValue } from "@/lib/weed"
import {
  buildSupplementSavePayload,
  type DailySupplementDefinition,
  normalizeDailySettingsValue,
  type SupplementData,
} from "@/lib/daily-settings"
import {
  buildMindCompatibilityPayload,
  deriveMindStateFromEntry,
  getBodySeverityLabel,
  getBodyTimingLabel,
  getBodyTriggerLabel,
  getSymptomLabel,
  getToneLabel,
  normalizeBodyStateEntries,
  type DailyBodyStateEntry,
} from "@/lib/daily-reflection"
import { deriveEventLocationIds } from "@/features/daily/domain/location-derivation"
import { useDelayedTask } from "@/features/daily/hooks/use-delayed-task"

interface DailyEntryFormData {
  morningWeight: string
  proteinGrams: string
  caloriesIn: string
  caloriesOut: string
  socialMediaUsage: string
  appetiteLevel: string
  energyRating: number | null
  stressRating: number | null
  focusRating: number | null
  productivityRating: number | null
  sleepHours: string
  sleepMinutes: string
  sleepSource?: "manual" | "oura" | null
  ouraNapMinutes?: number | null
  sleepTotalMinutes?: number | null
  supplements: { [key: string]: SupplementData }
  mindHeadlineWord: string
  mindDescriptors: string[]
  mindToneScore: number | null
  mindNote: string
  primaryMoodTag: string | null
  moodModifiers: string[]
  moodIntensity: number | null
  moodTags: string[]
  bodyState: DailyBodyStateEntry[]
  symptoms: DailyBodyStateEntry[]
  events: EventWithUsage[]
  thoughts: string[]
  thoughtPriorities: string[]
}

type OuraEntrySummary = {
  readiness: number | null
  sleepScore: number | null
  sleepMinutes: number | null
  napMinutes: number | null
  activityScore: number | null
  steps: number | null
  sleepStartAt: string | null
  sleepEndAt: string | null
  updatedAt: string | null
}

const dailyBootstrapRequests = new Map<string, Promise<DailyBootstrapPayload>>()

const loadDailyBootstrap = (dateString: string) => {
  const existing = dailyBootstrapRequests.get(dateString)
  if (existing) return existing
  const request = getDailyBootstrap(dateString).finally(() => {
    dailyBootstrapRequests.delete(dateString)
  })
  dailyBootstrapRequests.set(dateString, request)
  return request
}

const TRAINING_REST_EVENT_ID = "rest_day"
const FITNESS_MANAGED_EVENT_IDS = new Set(["sauna", "hot_tub", "steam_room", TRAINING_REST_EVENT_ID])

const EVENT_CATEGORY_TONES: Record<string, string> = {
  physical_activity: "border-cyan-500/30 bg-cyan-500/15 text-cyan-200",
  health: "border-sky-500/30 bg-sky-500/15 text-sky-200",
  habit: "border-emerald-500/30 bg-emerald-500/15 text-emerald-200",
  vice: "border-rose-500/30 bg-rose-500/15 text-rose-200",
  social: "border-purple-500/30 bg-purple-500/15 text-purple-200",
  travel: "border-sky-400/30 bg-sky-400/10 text-sky-200",
}

const SAUNA_TONE = "border-[#b87333]/40 bg-[#b87333]/20 text-[#f3d0a5]"
const SEX_TONE = "border-purple-500/40 bg-purple-500/20 text-purple-200"
const WORKOUT_QUALITY_TONES: Record<string, string> = {
  good: "border-emerald-500/40 bg-emerald-500/20 text-emerald-200",
  mid: "border-amber-400/40 bg-amber-400/20 text-amber-200",
  bad: "border-rose-500/40 bg-rose-500/20 text-rose-200",
}

const formatSleepDuration = (minutes: number | null) => {
  if (typeof minutes !== "number" || minutes <= 0) return "—"
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  const hourLabel = hours > 0 ? `${hours}h` : ""
  const minLabel = mins > 0 ? `${mins}m` : ""
  return [hourLabel, minLabel].filter(Boolean).join(" ") || "0m"
}

const formatOuraTime = (value: string | null) => {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
}

const formatOuraTimestamp = (value: string | null) => {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
}

const APPETITE_LEVELS = [
  { value: 1, label: "Very low", color: "text-red-600 dark:text-red-400" },
  { value: 2, label: "Low", color: "text-orange-600 dark:text-orange-400" },
  { value: 3, label: "Adequate", color: "text-yellow-600 dark:text-yellow-400" },
  { value: 4, label: "High", color: "text-lime-600 dark:text-lime-400" },
  { value: 5, label: "Very high", color: "text-emerald-700 dark:text-emerald-400" },
] as const

const getAppetiteFill = (value: number) => {
  switch (value) {
    case 1:
      return "#7f1d1d"
    case 2:
      return "#b45309"
    case 3:
      return "#eab308"
    case 4:
      return "#65a30d"
    case 5:
      return "#16a34a"
    default:
      return "#334155"
  }
}

// Events are now handled by EventsSelector component

interface DailyEntryFormProps {
  selectedDate?: Date
  onDateChange?: (date: Date | undefined) => void
}

export function DailyEntryForm({ selectedDate, onDateChange }: DailyEntryFormProps) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { events, moods } = useConfig()
  const { calorieTrackingEnabled, appetiteTrackingEnabled, socialMediaTrackingEnabled } = useUserSettings()
  const { settings: appSettings } = useAppSettings()
  const [formData, setFormData] = useState<DailyEntryFormData>({
    morningWeight: "",
    proteinGrams: "",
    caloriesIn: "",
    caloriesOut: "",
    socialMediaUsage: "",
    appetiteLevel: "",
    energyRating: null,
    stressRating: null,
    focusRating: null,
    productivityRating: null,
    sleepHours: "",
    sleepMinutes: "",
    supplements: {},
    mindHeadlineWord: "",
    mindDescriptors: [],
    mindToneScore: null,
    mindNote: "",
    primaryMoodTag: null,
    moodModifiers: [],
    moodIntensity: null,
    moodTags: [],
    bodyState: [],
    symptoms: [],
    events: [],
    thoughts: [],
    thoughtPriorities: [],
  })
  const [isEventsModalOpen, setIsEventsModalOpen] = useState(false)
  const [isMindModalOpen, setIsMindModalOpen] = useState(false)
  const [isSleepSourceOpen, setIsSleepSourceOpen] = useState(false)
  const [isOuraPanelOpen, setIsOuraPanelOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [lastSaved, setLastSaved] = useState<Date | null>(null)
  const [ouraStatus, setOuraStatus] = useState<{
    connected: boolean
    lastSyncAt: string | null
    expiresAt: string | null
    scope: string | null
  } | null>(null)
  const [ouraStatusError, setOuraStatusError] = useState<string | null>(null)
  const [isOuraSyncing, setIsOuraSyncing] = useState(false)
  const [ouraData, setOuraData] = useState<OuraEntrySummary>({
    readiness: null,
    sleepScore: null,
    sleepMinutes: null,
    napMinutes: null,
    activityScore: null,
    steps: null,
    sleepStartAt: null,
    sleepEndAt: null,
    updatedAt: null,
  })
  const [sleepSource, setSleepSource] = useState<"manual" | "oura" | null>(null)
  const [currentDate, setCurrentDate] = useState<Date>(new Date())
  const [currentEntryId, setCurrentEntryId] = useState<string | null>(null)
  const [fitnessSummaryEvents, setFitnessSummaryEvents] = useState<EventWithUsage[]>([])
  const [travelSummaryEvents, setTravelSummaryEvents] = useState<EventWithUsage[]>([])
  const [locationIds, setLocationIds] = useState<string[]>([])
  const [manualLocationIds, setManualLocationIds] = useState<string[]>([])
  const [eventLocationIds, setEventLocationIds] = useState<string[]>([])
  const [gymDetailsById, setGymDetailsById] = useState<Record<string, GymRow>>({})
  const [placeDetailsById, setPlaceDetailsById] = useState<Record<string, PlaceRow>>({})
  const locationIdsRef = useRef<string[]>([])
  const manualLocationIdsRef = useRef<string[]>([])
  const eventLocationIdsRef = useRef<string[]>([])
  const saveTask = useDelayedTask()
  const locationSaveTask = useDelayedTask()
  const locationsInitializedRef = useRef(false)
  const lastLoadedDateRef = useRef<string | null>(null)
  const todayKey = formatDateForDB(new Date())
  const currentKey = formatDateForDB(currentDate)
  const canGoNext = currentKey < todayKey
  const canGoPrev = true
  const isToday = currentKey === todayKey
  const hasOuraData = [
    ouraData.readiness,
    ouraData.sleepScore,
    ouraData.sleepMinutes,
    ouraData.napMinutes,
    ouraData.activityScore,
    ouraData.steps,
  ].some((value) => typeof value === "number")
  const isOuraPending = Boolean(ouraStatus?.connected && isToday && !hasOuraData)
  const isOuraMissing = Boolean(ouraStatus?.connected && !isToday && !hasOuraData)
  const sleepSourceIndicator: "pending" | "oura" | "manual" =
    sleepSource === "manual" ? "manual" : sleepSource === "oura" ? "oura" : "pending"
  const ratingRows = [
    { key: "energyRating" as const, label: "Energy", value: formData.energyRating },
    { key: "stressRating" as const, label: "Stress", value: formData.stressRating },
    { key: "focusRating" as const, label: "Focus", value: formData.focusRating },
    { key: "productivityRating" as const, label: "Productivity", value: formData.productivityRating },
  ]
  const formatRatingScore = (value: number | null) =>
    typeof value === "number" ? `${Math.round(value * 2)}/10` : "—"
  const settingsReturnTo = useMemo(() => withReturnTo(pathname, searchParams), [pathname, searchParams])
  const dailySettings = useMemo(() => normalizeDailySettingsValue(appSettings.daily), [appSettings.daily])
  const [supplementDefinitions, setSupplementDefinitions] = useState<DailySupplementDefinition[]>([])
  const dailySettingsLinks = useMemo(
    () => ({
      core: buildScopedSettingsHref(settingsReturnTo, "daily", "core"),
      supplements: buildScopedSettingsHref(settingsReturnTo, "daily", "supplements"),
      mind: buildScopedSettingsHref(settingsReturnTo, "daily", "mind"),
      body: buildScopedSettingsHref(settingsReturnTo, "daily", "body"),
      context: buildScopedSettingsHref(settingsReturnTo, "daily", "context"),
      travel: buildScopedSettingsHref(settingsReturnTo, "daily", "travel"),
      intake: buildScopedSettingsHref(settingsReturnTo, "daily", "intake"),
      sync: buildScopedSettingsHref(settingsReturnTo, "daily", "sync"),
    }),
    [settingsReturnTo]
  )
  const eventCategoryById = useMemo(() => {
    const map = new Map<string, string>()
    events.forEach((event) => map.set(event.id, event.category))
    return map
  }, [events])
  const isTravelManagedEvent = useCallback(
    (event: EventWithUsage) => (eventCategoryById.get(event.id) ?? "") === "travel",
    [eventCategoryById]
  )

  const loadOuraStatus = useCallback(async () => {
    const perfTrace = startRoutePerfTrace("daily", "oura-status")
    let perfStatus: "success" | "error" = "success"
    try {
      const status = await getOuraStatus()
      setOuraStatus(status)
      setOuraStatusError(null)
    } catch (error) {
      perfStatus = "error"
      const message = error instanceof Error ? error.message : "Failed to load Oura status."
      setOuraStatusError(message)
    } finally {
      endRoutePerfTrace(perfTrace, perfStatus)
    }
  }, [])

  const getMoodLabel = useCallback(
    (moodId: string | null) => {
      if (!moodId) return null
      return moods.find((item) => item.id === moodId)?.name ?? moodId
    },
    [moods]
  )

  const sleepNightMinutes = useMemo(() => {
    const hours = formData.sleepHours ? parseInt(formData.sleepHours, 10) || 0 : 0
    const minutes = formData.sleepMinutes ? parseInt(formData.sleepMinutes, 10) || 0 : 0
    const manualMinutes = hours * 60 + minutes
    if (sleepSource === "manual") return manualMinutes > 0 ? manualMinutes : null
    if (typeof ouraData.sleepMinutes === "number" && ouraData.sleepMinutes > 0) return ouraData.sleepMinutes
    return manualMinutes > 0 ? manualMinutes : null
  }, [formData.sleepHours, formData.sleepMinutes, ouraData.sleepMinutes, sleepSource])

  const sleepTotalMinutes = useMemo(() => {
    const naps = typeof ouraData.napMinutes === "number" && ouraData.napMinutes > 0 ? ouraData.napMinutes : 0
    if (typeof sleepNightMinutes !== "number") return naps > 0 ? naps : null
    return sleepNightMinutes + naps
  }, [ouraData.napMinutes, sleepNightMinutes])

  // Load entry for selected date or today
  useEffect(() => {
    const dateToLoad = selectedDate || new Date()
    const dateString = formatDateForDB(dateToLoad)
    
    // Only load if date actually changed
    if (lastLoadedDateRef.current === dateString && !isLoading) {
      return
    }

    async function loadEntry() {
      setIsLoading(true)
      setTravelSummaryEvents([])
      locationsInitializedRef.current = false
      let didLoad = false
      const perfTrace = startRoutePerfTrace("daily", "entry-bootstrap", { date: dateString })
      let perfStatus: "success" | "error" = "success"
      
      try {
        const bootstrap = await loadDailyBootstrap(dateString)
        const entry = bootstrap.entry
        if (bootstrap.supplementDefinitions && bootstrap.supplementDefinitions.length > 0) {
          setSupplementDefinitions(bootstrap.supplementDefinitions)
        }
        setOuraStatus(bootstrap.ouraStatus)
        setOuraStatusError(bootstrap.ouraStatusError)
        setCurrentEntryId(entry.id)
        if (entry.date) {
          const entryDate = dateStringToDate(entry.date)
          setCurrentDate(entryDate)
        }

        const sleepDurationMinutes = entry.sleep_duration_minutes || 0
        const hasSleep = sleepDurationMinutes > 0
        const sleepHours = hasSleep ? Math.floor(sleepDurationMinutes / 60).toString() : ""
        const sleepMinutes = hasSleep ? (sleepDurationMinutes % 60).toString() : ""
        const primaryMoodTag = entry.primary_mood_tag ?? null
        const moodModifiers = Array.isArray(entry.mood_modifiers) ? (entry.mood_modifiers as string[]) : []
        const mindState = deriveMindStateFromEntry(entry, getMoodLabel)
        const mindCompatibility = buildMindCompatibilityPayload(mindState, moods)
        const moodTags = Array.from(
          new Set(
            [
              primaryMoodTag,
              ...moodModifiers,
              ...(entry.mood_tags || []),
              ...mindCompatibility.moodTags,
            ].filter(Boolean)
          )
        ) as string[]
        const bodyState = normalizeBodyStateEntries(entry.body_state ?? entry.symptoms)
        const nextFitnessSummaryEvents = bootstrap.fitnessSummaryEvents
        const nextTravelSummaryEvents = bootstrap.travelSummaryEvents

        setFitnessSummaryEvents(nextFitnessSummaryEvents)
        setTravelSummaryEvents(nextTravelSummaryEvents)
        setFormData({
          morningWeight: entry.morning_weight_lbs?.toString() || "",
          proteinGrams: entry.protein_grams?.toString() || "",
          caloriesIn: entry.calories_in?.toString() || "",
          caloriesOut: entry.calories_out?.toString() || "",
          socialMediaUsage: entry.social_media_usage?.toString() || "",
          appetiteLevel: entry.appetite_level?.toString() || "",
          energyRating: typeof entry.energy_rating === "number" ? entry.energy_rating : null,
          stressRating: typeof entry.stress_rating === "number" ? entry.stress_rating : null,
          focusRating: typeof entry.focus_rating === "number" ? entry.focus_rating : null,
          productivityRating: typeof entry.productivity_rating === "number" ? entry.productivity_rating : null,
          sleepHours: sleepHours || "",
          sleepMinutes: sleepMinutes || "",
          sleepSource: entry.sleep_duration_source ?? null,
          ouraNapMinutes: typeof entry.oura_nap_minutes === "number" ? entry.oura_nap_minutes : 0,
          sleepTotalMinutes:
            typeof entry.sleep_total_minutes === "number" ? entry.sleep_total_minutes : null,
          supplements:
            bootstrap.supplementLogs ?? {},
          mindHeadlineWord: mindState.headlineWord,
          mindDescriptors: mindState.descriptors,
          mindToneScore: mindState.toneScore,
          mindNote: mindState.note,
          primaryMoodTag: mindCompatibility.primaryMoodTag ?? primaryMoodTag,
          moodModifiers: mindCompatibility.moodModifiers.length > 0 ? mindCompatibility.moodModifiers : moodModifiers,
          moodIntensity: mindCompatibility.moodIntensity,
          moodTags,
          bodyState,
          symptoms: bodyState,
          events: bootstrap.editableEvents,
          thoughts: mindCompatibility.thoughts,
          thoughtPriorities: mindCompatibility.thoughtPriorities,
        })
        setOuraData({
          readiness: entry.oura_readiness ?? null,
          sleepScore: entry.oura_sleep_score ?? null,
          sleepMinutes: entry.oura_sleep_minutes ?? null,
          napMinutes: typeof entry.oura_nap_minutes === "number" ? entry.oura_nap_minutes : null,
          activityScore: entry.oura_activity_score ?? null,
          steps: entry.oura_steps ?? null,
          sleepStartAt: entry.oura_sleep_start_at ?? null,
          sleepEndAt: entry.oura_sleep_end_at ?? null,
          updatedAt: entry.oura_updated_at ?? null,
        })
        setSleepSource(entry.sleep_duration_source ?? null)
        setLastSaved(entry.updated_at ? new Date(entry.updated_at) : null)
        if (bootstrap.gyms.length > 0) {
          setGymDetailsById((prev) => {
            const next = { ...prev }
            bootstrap.gyms.forEach((gym) => {
              next[gym.id] = gym
            })
            return next
          })
        }
        if (bootstrap.places.length > 0) {
          setPlaceDetailsById((prev) => {
            const next = { ...prev }
            bootstrap.places.forEach((place) => {
              next[place.id] = place
            })
            return next
          })
        }

        const nextLocationIds = bootstrap.locationIds
        const nextManualIds = bootstrap.manualLocationIds
        const nextEventIds = bootstrap.eventLocationIds
        setLocationIds(nextLocationIds)
        setManualLocationIds(nextManualIds)
        setEventLocationIds(nextEventIds)
        locationIdsRef.current = nextLocationIds
        manualLocationIdsRef.current = nextManualIds
        eventLocationIdsRef.current = nextEventIds
        locationsInitializedRef.current = true
        didLoad = true
      } catch (error) {
        perfStatus = "error"
        console.error("Error loading entry:", error)
        lastLoadedDateRef.current = null // Reset on error to allow retry
      } finally {
        endRoutePerfTrace(perfTrace, perfStatus, {
          date: dateString,
          loaded: didLoad,
        })
        if (didLoad) {
          lastLoadedDateRef.current = dateString
        }
        setIsLoading(false)
      }
    }

    loadEntry()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate]) // Only depend on selectedDate, ref prevents duplicate loads

  const projectedEvents = useMemo(() => {
    return [...formData.events, ...fitnessSummaryEvents, ...travelSummaryEvents]
  }, [fitnessSummaryEvents, formData.events, travelSummaryEvents])

  useEffect(() => {
    locationIdsRef.current = locationIds
  }, [locationIds])

  useEffect(() => {
    manualLocationIdsRef.current = manualLocationIds
  }, [manualLocationIds])

  useEffect(() => {
    eventLocationIdsRef.current = eventLocationIds
  }, [eventLocationIds])

  useEffect(() => {
    let active = true
    const missingGymIds = Array.from(
      new Set(
        projectedEvents.reduce<string[]>((ids, event) => {
          const gymId = event.gymId
          if (typeof gymId === "string" && gymId.length > 0 && !gymDetailsById[gymId]) {
            ids.push(gymId)
          }
          return ids
        }, [])
      )
    )
    if (missingGymIds.length === 0) return

    const loadGyms = async () => {
      try {
        const gyms = await getGymsByIds(missingGymIds)
        if (!active || gyms.length === 0) return
        setGymDetailsById((prev) => {
          const next = { ...prev }
          gyms.forEach((gym) => {
            next[gym.id] = gym
          })
          return next
        })
      } catch (error) {
        console.error("Error loading gym details:", error)
      }
    }

    void loadGyms()
    return () => {
      active = false
    }
  }, [gymDetailsById, projectedEvents])

  useEffect(() => {
    const projectedEventLocationIds = deriveEventLocationIds(projectedEvents, (gymId) => gymDetailsById[gymId]?.place_id ?? null)
    const referencedPlaceIds = mergeIds(locationIds, projectedEventLocationIds).filter(
      (placeId) => !placeDetailsById[placeId]
    )
    if (referencedPlaceIds.length === 0) return
    let active = true
    const loadPlaces = async () => {
      try {
        const places = await getPlacesWithAncestorsByIds(referencedPlaceIds)
        if (!active || places.length === 0) return
        setPlaceDetailsById((prev) => {
          const next = { ...prev }
          places.forEach((place) => {
            next[place.id] = place
          })
          return next
        })
      } catch (error) {
        console.error("Error loading places:", error)
      }
    }
    void loadPlaces()
    return () => {
      active = false
    }
  }, [gymDetailsById, locationIds, placeDetailsById, projectedEvents])

  const getAutoSaveDelay = (field: keyof DailyEntryFormData) => {
    if (field === "energyRating" || field === "stressRating" || field === "focusRating" || field === "productivityRating") {
      return 500
    }
    if (field === "sleepHours" || field === "sleepMinutes") {
      return 800
    }
    if (
      field === "events" ||
      field === "bodyState" ||
      field === "mindHeadlineWord" ||
      field === "mindDescriptors" ||
      field === "mindToneScore" ||
      field === "mindNote" ||
      field === "symptoms" ||
      field === "moodTags" ||
      field === "moodModifiers" ||
      field === "thoughts" ||
      field === "thoughtPriorities" ||
      field === "supplements"
    ) {
      return 1400
    }
    return 1000
  }

  const updateField = async (field: keyof DailyEntryFormData, value: any) => {
    let newData = { ...formData, [field]: value }
    if (field === "sleepHours" || field === "sleepMinutes") {
      const hours = newData.sleepHours ? parseInt(newData.sleepHours, 10) || 0 : 0
      const minutes = newData.sleepMinutes ? parseInt(newData.sleepMinutes, 10) || 0 : 0
      const totalMinutes = hours * 60 + minutes
      const napMinutes = typeof ouraData.napMinutes === "number" ? ouraData.napMinutes : 0
      const nextSleepSource = totalMinutes > 0 ? "manual" : null
      setSleepSource(nextSleepSource)
      newData = {
        ...newData,
        sleepSource: nextSleepSource,
        ouraNapMinutes: napMinutes,
        sleepTotalMinutes: totalMinutes > 0 || napMinutes > 0 ? totalMinutes + napMinutes : null,
      }
    }
    setFormData(newData)

    // Auto-save after a delay to keep write volume manageable.
    const delay = getAutoSaveDelay(field)
    saveTask.schedule(async () => {
      // For sleep fields, always send both hours and minutes together
      if (field === "sleepHours" || field === "sleepMinutes") {
        await saveEntry({
          sleepHours: newData.sleepHours,
          sleepMinutes: newData.sleepMinutes,
          sleepSource: newData.sleepSource,
          ouraNapMinutes: newData.ouraNapMinutes,
          sleepTotalMinutes: newData.sleepTotalMinutes,
        } as Partial<DailyEntryFormData>)
      } else {
        // Only save the changed field to reduce payload size
        await saveEntry({ [field]: value } as Partial<DailyEntryFormData>)
      }
    }, delay)
  }

  const schedulePartialSave = (payload: Partial<DailyEntryFormData>, delay = 1200) => {
    saveTask.schedule(async () => {
      await saveEntry(payload)
    }, delay)
  }

  const prepareSaveData = useCallback(
    (payload: Partial<DailyEntryFormData> | DailyEntryFormData) => {
      const nextMindState = {
        headlineWord: payload.mindHeadlineWord ?? formData.mindHeadlineWord,
        descriptors: payload.mindDescriptors ?? formData.mindDescriptors,
        toneScore: payload.mindToneScore ?? formData.mindToneScore,
        note: payload.mindNote ?? formData.mindNote,
      }
      const mindCompatibility = buildMindCompatibilityPayload(nextMindState, moods)
      const nextBodyState = normalizeBodyStateEntries(
        payload.bodyState ?? payload.symptoms ?? formData.bodyState
      )
      return {
        ...payload,
        supplements:
          payload.supplements === undefined
            ? payload.supplements
            : buildSupplementSavePayload(payload.supplements, supplementDefinitions),
        mindHeadlineWord: mindCompatibility.mindHeadlineWord,
        mindDescriptors: mindCompatibility.mindDescriptors,
        mindToneScore: mindCompatibility.mindToneScore,
        mindNote: mindCompatibility.mindNote,
        primaryMoodTag: mindCompatibility.primaryMoodTag,
        moodModifiers: mindCompatibility.moodModifiers,
        moodIntensity: mindCompatibility.moodIntensity,
        moodTags: mindCompatibility.moodTags,
        thoughts: mindCompatibility.thoughts,
        thoughtPriorities: mindCompatibility.thoughtPriorities,
        bodyState: nextBodyState,
        symptoms: nextBodyState,
      }
    },
    [formData.bodyState, formData.mindDescriptors, formData.mindHeadlineWord, formData.mindNote, formData.mindToneScore, moods, supplementDefinitions]
  )

  const handleMindReflectionChange = (next: {
    headlineWord: string
    descriptors: string[]
    toneScore: number | null
    note: string
  }) => {
    const compatibility = buildMindCompatibilityPayload(next, moods)
    const nextData: DailyEntryFormData = {
      ...formData,
      mindHeadlineWord: next.headlineWord,
      mindDescriptors: next.descriptors,
      mindToneScore: next.toneScore,
      mindNote: next.note,
      primaryMoodTag: compatibility.primaryMoodTag,
      moodModifiers: compatibility.moodModifiers,
      moodIntensity: compatibility.moodIntensity,
      moodTags: compatibility.moodTags,
      thoughts: compatibility.thoughts,
      thoughtPriorities: compatibility.thoughtPriorities,
    }
    setFormData(nextData)
    schedulePartialSave(
      {
        mindHeadlineWord: next.headlineWord,
        mindDescriptors: next.descriptors,
        mindToneScore: next.toneScore,
        mindNote: next.note,
      },
      1200
    )
  }

  const handleBodyStateChange = (nextBodyState: DailyBodyStateEntry[]) => {
    const nextData: DailyEntryFormData = {
      ...formData,
      bodyState: nextBodyState,
      symptoms: nextBodyState,
    }
    setFormData(nextData)
    schedulePartialSave(
      {
        bodyState: nextBodyState,
      },
      1400
    )
  }

  const saveEntry = async (dataToSave?: Partial<DailyEntryFormData> | DailyEntryFormData) => {
    setIsSaving(true)
    try {
      // If partial data (from updateField), send as-is. Otherwise send full formData
      const rawData = dataToSave || formData
      const data = prepareSaveData(rawData)
      const dateString = formatDateForDB(currentDate)
      await updateEntryByDate(dateString, data as Partial<DailyEntryFormData>)
      if (rawData.supplements !== undefined) {
        await saveDailySupplementLogsByDate(dateString, data.supplements ?? {})
      }
      setLastSaved(new Date())
    } catch (error) {
      console.error("Error saving entry:", error)
    } finally {
      setIsSaving(false)
    }
  }

  const handleSave = async () => {
    await saveEntry()
  }

  const refreshOuraEntry = async () => {
    const dateString = formatDateForDB(currentDate)
    try {
      const entry = await getOrCreateEntryByDate(dateString)
      if (!entry) return
      setOuraData({
        readiness: entry.oura_readiness ?? null,
        sleepScore: entry.oura_sleep_score ?? null,
        sleepMinutes: entry.oura_sleep_minutes ?? null,
        napMinutes:
          typeof entry.oura_nap_minutes === "number" ? entry.oura_nap_minutes : null,
        activityScore: entry.oura_activity_score ?? null,
        steps: entry.oura_steps ?? null,
        sleepStartAt: entry.oura_sleep_start_at ?? null,
        sleepEndAt: entry.oura_sleep_end_at ?? null,
        updatedAt: entry.oura_updated_at ?? null,
      })
      const source = entry.sleep_duration_source ?? null
      setSleepSource(source)
      const sleepDurationMinutes = entry.sleep_duration_minutes || 0
      const hours = Math.floor(sleepDurationMinutes / 60)
      const minutes = sleepDurationMinutes % 60
      setFormData((prev) => ({
        ...prev,
        sleepSource: source,
        sleepHours:
          source !== "manual"
            ? sleepDurationMinutes > 0
              ? String(hours)
              : ""
            : prev.sleepHours,
        sleepMinutes:
          source !== "manual"
            ? sleepDurationMinutes > 0
              ? String(minutes)
              : ""
            : prev.sleepMinutes,
        ouraNapMinutes:
          typeof entry.oura_nap_minutes === "number" ? entry.oura_nap_minutes : prev.ouraNapMinutes,
        sleepTotalMinutes:
          typeof entry.sleep_total_minutes === "number" ? entry.sleep_total_minutes : prev.sleepTotalMinutes,
      }))
      if (entry.updated_at) {
        setLastSaved(new Date(entry.updated_at))
      }
    } catch (error) {
      console.error("Error refreshing Oura data:", error)
    }
  }

  const handleSyncOura = async () => {
    setIsOuraSyncing(true)
    try {
      await syncOuraForDate(currentKey)
      await refreshOuraEntry()
      await loadOuraStatus()
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to sync Oura."
      setOuraStatusError(message)
    } finally {
      setIsOuraSyncing(false)
    }
  }

  const handleUseOuraSleep = async () => {
    if (typeof ouraData.sleepMinutes !== "number") return
    const totalMinutes = ouraData.sleepMinutes
    const hours = Math.floor(totalMinutes / 60)
    const minutes = totalMinutes % 60
    const sleepHours = totalMinutes > 0 ? String(hours) : ""
    const sleepMinutes = totalMinutes > 0 ? String(minutes) : ""
    const napMinutes = typeof ouraData.napMinutes === "number" ? ouraData.napMinutes : 0
    const totalWithNaps = totalMinutes + Math.max(0, napMinutes)
    setFormData((prev) => ({
      ...prev,
      sleepHours,
      sleepMinutes,
      sleepSource: "oura",
      ouraNapMinutes: napMinutes,
      sleepTotalMinutes: totalWithNaps,
    }))
    setSleepSource("oura")
    await saveEntry({
      sleepHours,
      sleepMinutes,
      sleepSource: "oura",
      ouraNapMinutes: napMinutes,
      sleepTotalMinutes: totalWithNaps,
    } as Partial<DailyEntryFormData>)
  }

  const handleSetSleepSource = async (nextSource: "manual" | "oura") => {
    if (nextSource === "oura") {
      await handleUseOuraSleep()
      return
    }

    const hours = formData.sleepHours ? parseInt(formData.sleepHours, 10) || 0 : 0
    const minutes = formData.sleepMinutes ? parseInt(formData.sleepMinutes, 10) || 0 : 0
    const manualMinutes = hours * 60 + minutes
    const napMinutes = typeof ouraData.napMinutes === "number" ? ouraData.napMinutes : 0
    const totalWithNaps = manualMinutes > 0 || napMinutes > 0 ? manualMinutes + Math.max(0, napMinutes) : null

    setSleepSource("manual")
    setFormData((prev) => ({
      ...prev,
      sleepSource: "manual",
      ouraNapMinutes: napMinutes,
      sleepTotalMinutes: totalWithNaps,
    }))
    await saveEntry({
      sleepHours: formData.sleepHours,
      sleepMinutes: formData.sleepMinutes,
      sleepSource: "manual",
      ouraNapMinutes: napMinutes,
      sleepTotalMinutes: totalWithNaps,
    } as Partial<DailyEntryFormData>)
  }

  const handleWipeEntry = async () => {
    if (!currentEntryId) return
    
    const confirmed = window.confirm("Clear all data for this day? This cannot be undone.")
    if (!confirmed) return

    try {
      await wipeEntry(currentEntryId)
      // Reload the entry (will be empty now)
      const dateString = formatDateForDB(currentDate)
      const entry = await getOrCreateEntryByDate(dateString)
      
      if (entry) {
        setFormData({
          morningWeight: "",
          proteinGrams: "",
          caloriesIn: "",
          caloriesOut: "",
          socialMediaUsage: "",
          appetiteLevel: "",
          energyRating: null,
          stressRating: null,
          focusRating: null,
          productivityRating: null,
          sleepHours: "",
          sleepMinutes: "",
          sleepSource: null,
          ouraNapMinutes: 0,
          sleepTotalMinutes: null,
          supplements: {},
          mindHeadlineWord: "",
          mindDescriptors: [],
          mindToneScore: null,
          mindNote: "",
          primaryMoodTag: null,
          moodModifiers: [],
          moodIntensity: null,
          moodTags: [],
          bodyState: [],
          symptoms: [],
          events: [],
          thoughts: [],
          thoughtPriorities: [],
        })
        setOuraData({
          readiness: null,
          sleepScore: null,
          sleepMinutes: null,
          napMinutes: null,
          activityScore: null,
          steps: null,
          sleepStartAt: null,
          sleepEndAt: null,
          updatedAt: null,
        })
        setSleepSource(null)
        setFitnessSummaryEvents([])
        setTravelSummaryEvents([])
        setLocationIds([])
        setManualLocationIds([])
        setEventLocationIds([])
        locationIdsRef.current = []
        manualLocationIdsRef.current = []
        eventLocationIdsRef.current = []
        setLastSaved(null)
      }
    } catch (error) {
      console.error("Error wiping entry:", error)
      alert("Failed to clear entry. Please try again.")
    }
  }

  const areIdSetsEqual = (left: string[], right: string[]) => {
    if (left.length !== right.length) return false
    const leftSet = new Set(left)
    for (const value of right) {
      if (!leftSet.has(value)) return false
    }
    return true
  }

  const mergeIds = (left: string[], right: string[]) => Array.from(new Set([...left, ...right]))

  const scheduleLocationSave = useCallback((nextIds: string[]) => {
    if (!currentEntryId) return
    locationSaveTask.schedule(async () => {
      try {
        await setDailyEntryLocations(currentEntryId, nextIds)
      } catch (error) {
        console.error("Error saving locations:", error)
      }
    }, 1500)
  }, [currentEntryId, locationSaveTask])

  const syncLocationIds = useCallback((nextIds: string[]) => {
    if (areIdSetsEqual(nextIds, locationIdsRef.current)) return
    setLocationIds(nextIds)
    locationIdsRef.current = nextIds
    scheduleLocationSave(nextIds)
  }, [scheduleLocationSave])

  const updateManualLocations = (nextManualIds: string[]) => {
    setManualLocationIds(nextManualIds)
    manualLocationIdsRef.current = nextManualIds
    const merged = mergeIds(nextManualIds, eventLocationIdsRef.current)
    syncLocationIds(merged)
  }

  const isFitnessManagedEvent = useCallback(
    (event: EventWithUsage) =>
      (eventCategoryById.get(event.id) ?? "") === "physical_activity" || FITNESS_MANAGED_EVENT_IDS.has(event.id),
    [eventCategoryById]
  )

  const handleContextEventsSelection = (selected: EventWithUsage[]) => {
    const editableSelected = selected.filter(
      (event) => !isFitnessManagedEvent(event) && !isTravelManagedEvent(event)
    )
    updateField("events", editableSelected)
  }

  useEffect(() => {
    if (!locationsInitializedRef.current) return
    const nextEventIds = deriveEventLocationIds(projectedEvents, (gymId) => gymDetailsById[gymId]?.place_id ?? null)
    if (areIdSetsEqual(nextEventIds, eventLocationIdsRef.current)) return
    setEventLocationIds(nextEventIds)
    eventLocationIdsRef.current = nextEventIds
    const merged = mergeIds(manualLocationIdsRef.current, nextEventIds)
    syncLocationIds(merged)
  }, [gymDetailsById, projectedEvents, syncLocationIds])

  const handleApplyLodgingRange = async (
    eventId: string,
    value: { placeId: string | null; startDate?: string | null; endDate?: string | null },
    previousRange?: { startDate: string; endDate: string } | null
  ) => {
    if (!value?.startDate || !value?.endDate) return
    const existing = formData.events.find((event) => event.id === eventId)
    const payload: EventWithUsage = existing
      ? { ...existing, drilldown: { type: "lodging", value } }
      : { id: eventId, drilldown: { type: "lodging", value } }
    try {
      await applyEventToDateRange(value.startDate, value.endDate, payload, previousRange ?? undefined)
      setLastSaved(new Date())
    } catch (error) {
      console.error("Error applying lodging range:", error)
    }
  }

  const handleClearLodgingRange = async (
    eventId: string,
    previousRange: { startDate: string; endDate: string } | null
  ) => {
    if (!previousRange?.startDate || !previousRange.endDate) return
    try {
      await clearEventFromDateRange(previousRange.startDate, previousRange.endDate, eventId)
      setLastSaved(new Date())
    } catch (error) {
      console.error("Error clearing lodging range:", error)
    }
  }

  const shiftDate = (delta: number) => {
    const next = new Date(currentDate)
    next.setDate(next.getDate() + delta)
    if (delta > 0 && !canGoNext) return
    if (delta < 0 && !canGoPrev) return
    if (onDateChange) {
      onDateChange(next)
    } else {
      setCurrentDate(next)
      lastLoadedDateRef.current = null
    }
  }

  const goToToday = () => {
    if (isToday) return
    const next = new Date()
    if (onDateChange) {
      onDateChange(next)
    } else {
      setCurrentDate(next)
      lastLoadedDateRef.current = null
    }
  }

  const getGymLabel = (gymId: string | null | undefined) => {
    if (!gymId) return null
    const gym = gymDetailsById[gymId]
    if (!gym) return "Gym"
    return gym.name
  }

  const getPlaceNameFromId = (placeId: string | null | undefined) => {
    if (!placeId) return null
    return placeDetailsById[placeId]?.name ?? null
  }

  const getCityLabelFromPlaceId = (placeId: string | null | undefined) => {
    if (!placeId) return null
    const place = placeDetailsById[placeId]
    if (!place) return null
    const getCityLabel = (city: PlaceRow) => {
      let cursor: PlaceRow | undefined = city
      let stateName: string | null = null
      while (cursor?.parent_id) {
        const parentId: string | null = cursor.parent_id
        if (!parentId) break
        const parent: PlaceRow | undefined = placeDetailsById[parentId]
        if (!parent) break
        if (parent.place_type === "state") {
          stateName = parent.name
          break
        }
        cursor = parent
      }
      return stateName ? `${city.name}, ${stateName}` : city.name
    }
    if (place.place_type === "city") return getCityLabel(place)
    let cursor: PlaceRow | undefined = place
    while (cursor?.parent_id) {
      const parentId: string | null = cursor.parent_id
      if (!parentId) break
      const parent: PlaceRow | undefined = placeDetailsById[parentId]
      if (!parent) break
      if (parent.place_type === "city") {
        return `${place.name}, ${getCityLabel(parent)}`
      }
      cursor = parent
    }
    return place.name
  }

  const gymPlaceIds = useMemo(() => {
    const ids = new Set<string>()
    projectedEvents.forEach((event) => {
      if (!event.gymId) return
      const placeId = gymDetailsById[event.gymId]?.place_id
      if (placeId) ids.add(placeId)
    })
    return ids
  }, [gymDetailsById, projectedEvents])

  const placeHasHomeMarker = useCallback(
    (placeId: string) => {
      let cursor: PlaceRow | undefined = placeDetailsById[placeId]
      const visited = new Set<string>()
      while (cursor && !visited.has(cursor.id)) {
        visited.add(cursor.id)
        if (cursor.is_home) return true
        if (cursor.residency_status === "current") return true
        if (!cursor.parent_id) break
        cursor = placeDetailsById[cursor.parent_id]
      }
      return false
    },
    [placeDetailsById]
  )

  const hasHomeLocation = useMemo(
    () => locationIds.some((placeId) => placeHasHomeMarker(placeId)),
    [locationIds, placeHasHomeMarker]
  )

  const showHomeLocationWarning = locationIds.length === 0 || !hasHomeLocation

  const formatShortDate = (value: string | null | undefined) => {
    if (!value) return null
    const parsed = new Date(`${value}T00:00:00`)
    if (Number.isNaN(parsed.getTime())) return value
    return parsed.toLocaleDateString(undefined, { month: "short", day: "numeric" })
  }

  const formatWeedMethodLabel = (method: WeedUsageMethod) => {
    return getWeedMethodLabel(method)
  }

  const formatEventPreview = (event: EventWithUsage) => {
    const name = events.find((item) => item.id === event.id)?.name ?? event.id
    const labels: string[] = []

    if (event.drilldown) {
      if (event.drilldown.type === "distance") {
        const label =
          event.drilldown.value === "0_1"
            ? "0–1 mi"
          : event.drilldown.value === "1_2"
            ? "1–2 mi"
          : event.drilldown.value === "2_5"
            ? "2–5 mi"
            : "5+ mi"
        labels.push(label)
      } else if (event.drilldown.type === "weed_usage") {
        const value = event.drilldown.value as WeedUsageValue
        const usageLabel = value?.usageLevel === "wake_and_bake" ? "wake & bake" : value?.usageLevel
        if (usageLabel) labels.push(`Usage: ${usageLabel}`)
        const strainCount = value?.entries?.length ?? 0
        if (strainCount > 0) labels.push(`${strainCount} strain${strainCount === 1 ? "" : "s"}`)
        const methodSet = new Set<WeedUsageMethod>()
        value?.entries?.forEach((entry) => {
          entry.methods?.forEach((method) => methodSet.add(normalizeWeedMethod(method)))
        })
        if (methodSet.size > 0) {
          labels.push(
            Array.from(methodSet)
              .slice(0, 2)
              .map(formatWeedMethodLabel)
              .join(", ")
          )
        }
      } else if (event.drilldown.type === "lodging") {
        const value = event.drilldown.value as {
          placeId?: string | null
          startDate?: string | null
          endDate?: string | null
        }
        const placeLabel = value?.placeId ? getCityLabelFromPlaceId(value.placeId) : null
        if (placeLabel) labels.push(placeLabel)
        const start = formatShortDate(value?.startDate ?? null)
        const end = formatShortDate(value?.endDate ?? null)
        if (start && end) {
          labels.push(`${start}–${end}`)
        } else if (start || end) {
          labels.push(start ?? end ?? "")
        }
      } else if (event.drilldown.type === "swim") {
        const value = event.drilldown.value as {
          intensity?: "low" | "medium" | "high" | null
          laps?: number | null
        }
        if (value?.intensity) labels.push(`${value.intensity} intensity`)
        if (typeof value?.laps === "number") {
          labels.push(`${value.laps} lap${value.laps === 1 ? "" : "s"}`)
        }
      } else if (event.drilldown.type === "sauna") {
        const value = event.drilldown.value as {
          intensity?: "low" | "medium" | "high" | null
          durationMinutes?: number | null
          placeId?: string | null
        }
        const saunaPlaceId = value?.placeId ?? null
        const saunaPlace = saunaPlaceId ? getPlaceNameFromId(saunaPlaceId) : null
        if (saunaPlace && (!saunaPlaceId || !gymPlaceIds.has(saunaPlaceId))) {
          labels.push(saunaPlace)
        }
        if (value?.intensity) labels.push(`${value.intensity} intensity`)
        if (typeof value?.durationMinutes === "number") {
          labels.push(`${value.durationMinutes} min`)
        }
      } else if (event.drilldown.type === "duration") {
        const value = event.drilldown.value as { minutes?: number | null }
        if (typeof value?.minutes === "number") {
          labels.push(`${value.minutes} min`)
        }
      } else if (event.drilldown.type === "road_trip") {
        const value = event.drilldown.value as {
          start?: string | null
          end?: string | null
          stops?: Array<string | null>
          durationHours?: number | null
        }
        const stopLabels = (value?.stops ?? [])
          .map((stop) => (stop ? getCityLabelFromPlaceId(stop) : null))
          .filter((label): label is string => Boolean(label))
        const startLabel = value?.start ? getCityLabelFromPlaceId(value?.start) : null
        const endLabel = value?.end ? getCityLabelFromPlaceId(value?.end) : null
        const routeLabels = [startLabel, ...stopLabels, endLabel].filter((label): label is string => Boolean(label))
        const duration = typeof value?.durationHours === "number" ? value.durationHours : null
        if (routeLabels.length > 0) {
          labels.push(routeLabels.join(" → "))
        }
        if (value?.start && value?.end && value.start === value.end) {
          labels.push("Round trip")
        }
        if (duration) {
          const formatted = Number(duration.toFixed(1))
          labels.push(`${formatted}h`)
        }
      } else if (event.drilldown.type === "flight") {
        const legs = (event.drilldown.value as { legs?: Array<{ from: string | null; to: string | null }> })?.legs ?? []
        if (legs.length > 0) {
          labels.push(`${legs.length} ${legs.length === 1 ? "leg" : "legs"}`)
        }
      } else {
        labels.push(String(event.drilldown.value))
      }
    }

    const gymLabel = getGymLabel(event.gymId)
    if (gymLabel) labels.push(gymLabel)

    if (labels.length === 0) return name
    return `${name} • ${labels.join(" • ")}`
  }

  const buildEventPreviewItem = (event: EventWithUsage) => {
    let tone: string | undefined
    if (event.id === "sauna" || event.drilldown?.type === "sauna") {
      tone = SAUNA_TONE
    } else if (event.id === "sex") {
      tone = SEX_TONE
    } else if (event.drilldown?.type === "workout_quality") {
      const quality = String(event.drilldown.value ?? "")
      tone = WORKOUT_QUALITY_TONES[quality]
    }

    if (!tone) {
      const category = eventCategoryById.get(event.id) ?? ""
      tone = EVENT_CATEGORY_TONES[category]
    }

    return {
      label: formatEventPreview(event),
      tone,
    }
  }
  const fitnessManagedEvents = fitnessSummaryEvents
  const contextEvents = projectedEvents.filter((event) => !isFitnessManagedEvent(event))
  const travelEventCount = contextEvents.filter((event) => isTravelManagedEvent(event)).length
  const editableEventCount = Math.max(contextEvents.length - travelEventCount, 0)
  const symptomCount = formData.bodyState.length
  const eventsValue =
    contextEvents.length === 0 && symptomCount === 0
      ? "Select events or symptoms"
      : [
          editableEventCount > 0 ? `${editableEventCount} event${editableEventCount === 1 ? "" : "s"}` : null,
          symptomCount > 0 ? `${symptomCount} symptom${symptomCount === 1 ? "" : "s"}` : null,
          travelEventCount > 0 ? `${travelEventCount} travel` : null,
        ]
          .filter((item): item is string => Boolean(item))
          .join(" · ")
  const symptomPreviewItems = formData.bodyState.map((entry) => {
    const parts = [getSymptomLabel(entry.id, dailySettings.symptomDefinitions)]
    const severity = getBodySeverityLabel(entry.severity)
    if (severity) parts.push(severity)
    const trigger = getBodyTriggerLabel(entry.trigger)
    if (trigger) parts.push(trigger)
    return {
      label: parts.join(" · "),
      tone:
        entry.severity === "high" || entry.severity === "extreme" || entry.severity === "throw_up"
          ? "border-rose-500/40 bg-rose-500/10 text-rose-200"
          : entry.severity === "medium" || entry.severity === "moderate"
            ? "border-orange-500/40 bg-orange-500/10 text-orange-200"
            : entry.severity
              ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
              : "border-white/10 bg-black/80 text-muted-foreground"
    }
  })
  const eventsPreviewItems = [...contextEvents.map(buildEventPreviewItem), ...symptomPreviewItems]
  const fitnessHref = `/workouts?date=${currentKey}&from=daily`
  const mindPreviewItems = [
    formData.mindHeadlineWord || null,
    ...formData.mindDescriptors.slice(0, 3),
    formData.mindNote ? "note" : null,
  ]
    .filter((item): item is string => Boolean(item))
    .slice(0, 4)
  const mindValue =
    !formData.mindHeadlineWord && formData.mindDescriptors.length === 0 && formData.mindToneScore === null
      ? "Quick reflection"
      : [formData.mindHeadlineWord || null, formData.mindToneScore !== null ? getToneLabel(formData.mindToneScore) : null]
          .filter(Boolean)
          .join(" · ")
  const ouraPanelContent = (
    <>
      {!ouraStatus && !ouraStatusError ? (
        <div className="text-sm text-muted-foreground">Loading Oura status...</div>
      ) : ouraStatus?.connected ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-white/10 bg-black/60 px-3 py-2">
              <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Readiness</div>
              <div className="text-lg font-semibold text-foreground">
                {ouraData.readiness ?? "—"}
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/60 px-3 py-2">
              <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Sleep score</div>
              <div className="text-lg font-semibold text-foreground">
                {ouraData.sleepScore ?? "—"}
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/60 px-3 py-2">
              <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Activity</div>
              <div className="text-lg font-semibold text-foreground">
                {ouraData.activityScore ?? "—"}
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/60 px-3 py-2">
              <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Steps</div>
              <div className="text-lg font-semibold text-foreground">
                {typeof ouraData.steps === "number" ? ouraData.steps.toLocaleString() : "—"}
              </div>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 text-xs text-muted-foreground">
            <div className="rounded-lg border border-white/10 bg-black/60 px-3 py-2">
              <div className="text-[10px] uppercase tracking-[0.2em]">Night sleep</div>
              <div className="text-sm font-medium text-foreground">
                {formatSleepDuration(ouraData.sleepMinutes)}
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/60 px-3 py-2">
              <div className="text-[10px] uppercase tracking-[0.2em]">Naps</div>
              <div className="text-sm font-medium text-foreground">
                {formatSleepDuration(ouraData.napMinutes)}
              </div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/60 px-3 py-2">
              <div className="text-[10px] uppercase tracking-[0.2em]">Sleep window</div>
              <div className="text-sm font-medium text-foreground">
                {ouraData.sleepStartAt && ouraData.sleepEndAt
                  ? `${formatOuraTime(ouraData.sleepStartAt)} – ${formatOuraTime(ouraData.sleepEndAt)}`
                  : "—"}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>Last sync {formatOuraTimestamp(ouraStatus.lastSyncAt)}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={handleSyncOura}
              disabled={isOuraSyncing}
            >
              {isOuraSyncing ? "Syncing..." : "Sync Oura"}
            </Button>
          </div>
          {ouraData.updatedAt ? (
            <div className="text-xs text-muted-foreground">
              Oura updated {formatOuraTimestamp(ouraData.updatedAt)}
            </div>
          ) : null}
          {isOuraPending ? (
            <div className="text-xs text-amber-300">
              Oura data is pending. Ring sync can lag; we&apos;ll pull it on the next run.
            </div>
          ) : null}
          {isOuraMissing ? (
            <div className="text-xs text-muted-foreground">
              No Oura data found for this date.
            </div>
          ) : null}
          {ouraStatusError ? (
            <div className="text-xs text-rose-300">{ouraStatusError}</div>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3 text-sm text-muted-foreground">
          <p>Connect Oura to auto-fill sleep and activity.</p>
          <Button asChild size="sm" variant="secondary">
            <Link href="/api/oura/connect">Connect Oura</Link>
          </Button>
          {ouraStatusError ? (
            <div className="text-xs text-rose-300">{ouraStatusError}</div>
          ) : null}
        </div>
      )}
    </>
  )

  if (isLoading) {
    return (
      <div className="w-full pb-4 sm:pb-8">
        <Card className="border-0 bg-transparent shadow-none rounded-none">
          <CardContent className="p-4 sm:p-6">
            <div className="space-y-4 animate-pulse">
              {/* Date skeleton */}
              <div className="h-4 w-32 bg-muted rounded" />
              
              {/* Form fields skeleton */}
              <div className="space-y-3">
                <div className="h-10 bg-muted rounded" />
                <div className="grid grid-cols-2 gap-4">
                  <div className="h-10 bg-muted rounded" />
                  <div className="h-10 bg-muted rounded" />
                </div>
                <div className="h-10 bg-muted rounded" />
                <div className="h-10 bg-muted rounded" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="w-full pb-6 sm:pb-10">
      <Card className="border-0 bg-transparent shadow-none rounded-none">
        <CardContent className="space-y-5 p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <p className="text-lg sm:text-xl font-semibold lowercase">{formatDateLowercase(currentDate)}</p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => shiftDate(-1)}
                    disabled={!canGoPrev}
                    className={cn(
                      "flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground transition",
                      "hover:text-foreground",
                      !canGoPrev && "cursor-not-allowed opacity-40 blur-[1px]"
                    )}
                    aria-label="Previous day"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftDate(1)}
                    disabled={!canGoNext}
                    className={cn(
                      "flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground transition",
                      "hover:text-foreground",
                      !canGoNext && "cursor-not-allowed opacity-40 blur-[1px]"
                    )}
                    aria-label="Next day"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={goToToday}
                    disabled={isToday}
                    className={cn(
                      "ml-2 rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-[0.3em] transition",
                      isToday
                        ? "border-white/10 text-muted-foreground cursor-not-allowed opacity-40"
                        : "border-[hsl(var(--magenta))] text-[hsl(var(--magenta))] shadow-[0_0_12px_rgba(192,38,211,0.45)] hover:shadow-[0_0_16px_rgba(192,38,211,0.65)]"
                    )}
                  >
                    Today
                  </button>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Button
                asChild
                variant="outline"
                size="icon"
                className={cn(
                  "h-9 w-9 border-white/15 hover:bg-white/5",
                  fitnessManagedEvents.length > 0
                    ? "text-[hsl(var(--magenta))] border-[hsl(var(--magenta))]/35 bg-[hsl(var(--magenta))]/10 hover:bg-[hsl(var(--magenta))]/15"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Link href={fitnessHref} aria-label="Open Fitness for this date">
                  <Dumbbell className="h-4 w-4" />
                </Link>
              </Button>
              {lastSaved && (
                <span className="text-xs text-emerald-400/90">
                  Saved {lastSaved.toLocaleTimeString()}
                </span>
              )}
              {currentEntryId && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleWipeEntry}
                  className="border-white/15 text-destructive hover:text-destructive hover:bg-destructive/10"
                >
                  Clear
                </Button>
              )}
            </div>
          </div>

	          <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
	            <div className="space-y-5">
	              <Panel title="Core" settingsHref={dailySettingsLinks.core}>
	                <div className="grid gap-4">
	                  <div className="space-y-2">
	                    <Label htmlFor="weight" className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
	                      Weight
	                    </Label>
	                    <Input
	                      id="weight"
	                      type="number"
	                      step="0.1"
	                      placeholder="155.5"
	                      value={formData.morningWeight}
	                      onChange={(e) => updateField("morningWeight", e.target.value)}
	                    />
	                  </div>
	                  <div className="space-y-2.5 rounded-lg border border-white/10 bg-black/60 p-2.5">
                    <button
                      type="button"
                      onClick={() => setIsSleepSourceOpen((prev) => !prev)}
                      className="flex w-full items-center justify-between gap-3 text-left"
                      aria-expanded={isSleepSourceOpen}
                      aria-controls="sleep-source-panel"
                    >
                      <div className="flex items-center gap-2">
                        <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                          Sleep source
                        </div>
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-[0.2em]",
                            sleepSourceIndicator === "manual" &&
                              "border-[hsl(var(--magenta))/0.55] bg-[hsl(var(--magenta))/0.12] text-foreground",
                            sleepSourceIndicator === "oura" &&
                              "border-emerald-500/50 bg-emerald-500/12 text-emerald-300",
                            sleepSourceIndicator === "pending" &&
                              "border-amber-500/45 bg-amber-500/10 text-amber-300"
                          )}
                        >
                          {sleepSourceIndicator}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="text-xs text-muted-foreground">
                          Total {formatSleepDuration(sleepTotalMinutes)}
                        </div>
                        <ChevronDown
                          className={cn(
                            "h-4 w-4 text-muted-foreground transition-transform",
                            isSleepSourceOpen && "rotate-180"
                          )}
                        />
                      </div>
                    </button>

                    {isSleepSourceOpen ? (
                      <div id="sleep-source-panel" className="space-y-3 border-t border-white/10 pt-3">
                        <div className="grid gap-2 sm:grid-cols-2">
                          <button
                            type="button"
                            onClick={() => void handleSetSleepSource("oura")}
                            disabled={!ouraStatus?.connected || typeof ouraData.sleepMinutes !== "number"}
                            className={cn(
                              "rounded-lg border px-3 py-2 text-left transition",
                              sleepSource === "oura"
                                ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-300"
                                : "border-white/10 bg-black/70 text-muted-foreground hover:border-white/20",
                              (!ouraStatus?.connected || typeof ouraData.sleepMinutes !== "number") &&
                                "cursor-not-allowed opacity-50"
                            )}
                          >
                            <div className="text-xs uppercase tracking-[0.2em]">Auto (Oura)</div>
                            <div className="text-sm mt-1">
                              {formatSleepDuration(ouraData.sleepMinutes)} + naps {formatSleepDuration(ouraData.napMinutes)}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSetSleepSource("manual")}
                            className={cn(
                              "rounded-lg border px-3 py-2 text-left transition",
                              sleepSource === "manual"
                                ? "border-[hsl(var(--magenta))] bg-[hsl(var(--magenta))/0.12] text-foreground"
                                : "border-white/10 bg-black/70 text-muted-foreground hover:border-white/20"
                            )}
                          >
                            <div className="text-xs uppercase tracking-[0.2em]">Manual override</div>
                            <div className="mt-1 text-sm">Manual sleep is protected from cron overwrite.</div>
                          </button>
                        </div>
                        {sleepSource === "oura" ? (
                          <div className="text-xs text-muted-foreground">
                            Night {formatSleepDuration(ouraData.sleepMinutes)} · Naps {formatSleepDuration(ouraData.napMinutes)} · Total{" "}
                            {formatSleepDuration(sleepTotalMinutes)}
                          </div>
                        ) : (
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-2">
                              <Label htmlFor="sleepHours" className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                                Sleep hrs
                              </Label>
                              <Input
                                id="sleepHours"
                                type="number"
                                min="0"
                                placeholder="8"
                                value={formData.sleepHours}
                                onChange={(e) => updateField("sleepHours", e.target.value)}
                              />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="sleepMinutes" className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                                Sleep min
                              </Label>
                              <Input
                                id="sleepMinutes"
                                type="number"
                                min="0"
                                placeholder="30"
                                value={formData.sleepMinutes}
                                onChange={(e) => updateField("sleepMinutes", e.target.value)}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>
                </div>

                {appetiteTrackingEnabled && (
                  <SliderField
                    id="appetiteLevel"
                    label="Appetite"
                    value={formData.appetiteLevel === "" ? 3 : Number(formData.appetiteLevel)}
                    min={1}
                    max={5}
                    step={1}
                    displayValue={
                      formData.appetiteLevel === ""
                        ? "—"
                        : APPETITE_LEVELS.find((level) => level.value === Number(formData.appetiteLevel))?.label ?? "—"
                    }
                    onChange={(nextValue) => updateField("appetiteLevel", String(nextValue))}
                    track="hsl(var(--muted))"
                    fill={getAppetiteFill(formData.appetiteLevel === "" ? 3 : Number(formData.appetiteLevel))}
                    ticks={APPETITE_LEVELS.map((level) => ({
                      value: level.value,
                      label: level.label,
                      tone: level.color,
                    }))}
                  />
                )}

                {socialMediaTrackingEnabled && (
                  <SliderField
                    id="socialMediaUsage"
                    label="Social media"
                    value={formData.socialMediaUsage === "" ? 0 : Number(formData.socialMediaUsage)}
                    min={0}
                    max={10}
                    step={1}
                    displayValue={formData.socialMediaUsage === "" ? "—" : `${formData.socialMediaUsage}/10`}
                    onChange={(nextValue) => updateField("socialMediaUsage", String(nextValue))}
                    track="linear-gradient(90deg, hsl(var(--muted)) 0%, hsl(var(--muted-foreground)) 100%)"
                    fill="linear-gradient(90deg, hsl(var(--muted-foreground)) 0%, hsl(var(--magenta)) 100%)"
                    ticks={[
                      { value: 0, label: "0" },
                      { value: 5, label: "5" },
                      { value: 10, label: "10" },
                    ]}
                  />
	                )}
	              </Panel>

	              <DailySupplementsPanel
	                definitions={supplementDefinitions}
	                logs={formData.supplements}
	                onChange={(next) => void updateField("supplements", next)}
	                settingsHref={dailySettingsLinks.supplements}
	              />

	              <DailyMindFocusPanel
	                rows={ratingRows}
                onChange={(rowKey, nextValue) =>
                  updateField(rowKey as keyof DailyEntryFormData, nextValue)
                }
                formatScore={formatRatingScore}
                settingsHref={dailySettingsLinks.mind}
              />

              {calorieTrackingEnabled ? (
                <Panel title="Intake" settingsHref={dailySettingsLinks.intake}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="protein" className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                        Protein
                      </Label>
                      <Input
                        id="protein"
                        type="number"
                        placeholder="150"
                        value={formData.proteinGrams}
                        onChange={(e) => updateField("proteinGrams", e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="caloriesIn" className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                        Calories in
                      </Label>
                      <Input
                        id="caloriesIn"
                        type="number"
                        placeholder="2200"
                        value={formData.caloriesIn}
                        onChange={(e) => updateField("caloriesIn", e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="caloriesOut" className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                        Calories out
                      </Label>
                      <Input
                        id="caloriesOut"
                        type="number"
                        placeholder="2400"
                        value={formData.caloriesOut}
                        onChange={(e) => updateField("caloriesOut", e.target.value)}
                      />
                    </div>
                  </div>
                </Panel>
              ) : null}

              <div className="hidden md:block">
                <CollapsibleOuraPanel
                  panelId="desktop-oura-panel"
                  isOpen={isOuraPanelOpen}
                  onToggle={() => setIsOuraPanelOpen((prev) => !prev)}
                  settingsHref={dailySettingsLinks.sync}
                  summary={
                    ouraStatus?.connected
                      ? `Night ${formatSleepDuration(ouraData.sleepMinutes)} · Naps ${formatSleepDuration(ouraData.napMinutes)}`
                      : "Connect Oura to auto-fill sleep and activity."
                  }
                >
                  {ouraPanelContent}
                </CollapsibleOuraPanel>
              </div>
            </div>

            <div className="space-y-6">
              <DailyMindReflectionPanel
                value={mindValue}
                preview={mindPreviewItems}
                onOpen={() => setIsMindModalOpen(true)}
                settingsHref={dailySettingsLinks.mind}
              />

              <DailyContextPanel
                eventsValue={eventsValue}
                eventsPreviewItems={eventsPreviewItems}
                onOpenEvents={() => setIsEventsModalOpen(true)}
                locationIds={locationIds}
                onLocationChange={updateManualLocations}
                showHomeLocationWarning={showHomeLocationWarning}
                settingsHref={dailySettingsLinks.context}
              />
            </div>
          </div>

          <div className="md:hidden">
            <CollapsibleOuraPanel
              panelId="mobile-oura-panel"
              isOpen={isOuraPanelOpen}
              onToggle={() => setIsOuraPanelOpen((prev) => !prev)}
              settingsHref={dailySettingsLinks.sync}
              summary={
                ouraStatus?.connected
                  ? `Night ${formatSleepDuration(ouraData.sleepMinutes)} · Naps ${formatSleepDuration(ouraData.napMinutes)}`
                  : "Connect Oura to auto-fill sleep and activity."
              }
            >
              {ouraPanelContent}
            </CollapsibleOuraPanel>
          </div>

          <div className="sticky bottom-4 sm:bottom-6">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/60 px-4 py-3 backdrop-blur">
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span>{currentEntryId ? "Entry active" : "Draft"}</span>
                {lastSaved && <span>Saved {lastSaved.toLocaleTimeString()}</span>}
              </div>
              <Button
                className="w-full sm:w-auto"
                size="lg"
                onClick={handleSave}
                disabled={isSaving || isLoading}
              >
                {isSaving ? "Saving..." : "Save Entry"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Events + Context Selector Modal */}
      <EventsSelector
        selectedEvents={contextEvents}
        onSelectionChange={handleContextEventsSelection}
        onClose={() => setIsEventsModalOpen(false)}
        isOpen={isEventsModalOpen}
        activeDate={currentKey}
        allowedCategories={["health", "habit", "vice", "social", "travel"]}
        trainingManagedEventIds={[TRAINING_REST_EVENT_ID]}
        manageTravelEvents
        trainingRouteParams={{ from: "daily" }}
        title="Events & context"
        subtitle="Capture context and symptoms here. Travel opens in Travel."
        selectedSymptoms={formData.bodyState}
        symptomDefinitions={dailySettings.symptomDefinitions}
        onSymptomsChange={handleBodyStateChange}
        onApplyLodgingRange={handleApplyLodgingRange}
        onClearLodgingRange={handleClearLodgingRange}
        locationPickerVariant="daily"
      />

      <MindReflectionSelector
        value={{
          headlineWord: formData.mindHeadlineWord,
          descriptors: formData.mindDescriptors,
          toneScore: formData.mindToneScore,
          note: formData.mindNote,
        }}
        descriptors={dailySettings.mindDescriptors}
        onChange={handleMindReflectionChange}
        onClose={() => setIsMindModalOpen(false)}
        isOpen={isMindModalOpen}
      />
    </div>
  )
}
