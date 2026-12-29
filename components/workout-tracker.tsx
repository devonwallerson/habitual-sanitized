"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  BedSingle,
  CalendarDays,
  Check,
  Clock3,
  Cloud,
  ChevronsLeft,
  ChevronsRight,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Flame,
  HeartPulse,
  Waves,
  Wrench,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SelectorSheet } from "@/components/ui/selector-sheet"
import { StickyActionBar } from "@/components/ui/sticky-action-bar"
import { cn } from "@/lib/utils"
import { formatDateForDB } from "@/lib/calendar-utils"
import { CalendarModal } from "@/components/calendar-modal"
import { dateStringToDate } from "@/lib/date-utils"
import { startRoutePerfTrace, endRoutePerfTrace } from "@/lib/route-perf"
import { GymPicker } from "@/components/gym-picker"
import { LocationPicker } from "@/components/location-picker"
import { useConfig } from "@/components/config-provider"
import { DateRail } from "@/components/fitness/date-rail"
import { projectRecoveryEventsFromLogs } from "@/features/daily/domain/recovery-event-projection"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  DEFAULT_BAR_WEIGHT,
  PLATE_OPTIONS,
  type LiftDefinition,
  type LiftLog,
} from "@/lib/workouts"
import {
  deleteWorkoutEntry,
  getWorkoutBootstrap,
  saveWorkoutSessionWithContext,
  type WorkoutEntryRow,
} from "@/app/actions/workout-entries"
import {
  deleteFitnessSessionTag,
  listFitnessRoutineDaysAndExercises,
  upsertFitnessSessionTag,
  type FitnessDayType,
  type FitnessMeasurementProfileRow,
} from "@/app/actions/fitness-routines"
import {
  updateEntryByDate,
  type DailyEntryEventSnapshot,
} from "@/app/actions/daily-entries"
import { getGymsByIds, type GymAmenities, type GymRow } from "@/app/actions/gyms"
import { getPlacesByIds, type PlaceRow } from "@/app/actions/places"
import type { EventWithUsage } from "@/components/events-selector"

type DayId = string

type RuntimeProgramDay = {
  id: DayId
  name: string
  goal: string
  feel: string
  time: string
  dayType: FitnessDayType
  lifts: LiftDefinition[]
}

type DayLogs = Record<DayId, LiftLog[]>

const RECOVERY_EVENT_IDS = ["walking", "running", "swimming", "hiking"] as const
const AMENITY_EVENT_IDS = ["sauna", "hot_tub", "steam_room"] as const
const SPA_RECOVERY_AMENITY_IDS = ["sauna", "hot_tub", "steam_room"] as const
const REST_EVENT_IDS = ["rest_day"] as const
const LEGACY_WORKOUT_EVENT_ID = "legacy_workout"

type WorkoutQuality = "good" | "mid" | "bad"
type RecoveryIntensity = "low" | "medium" | "high"
const WORKOUT_QUALITY_OPTIONS: Array<{ value: WorkoutQuality; label: string; tone: string }> = [
  { value: "good", label: "Good", tone: "bg-emerald-500/20 text-emerald-600 border-emerald-500/40" },
  { value: "mid", label: "Mid", tone: "bg-amber-500/20 text-amber-600 border-amber-500/40" },
  { value: "bad", label: "Bad", tone: "bg-rose-500/20 text-rose-600 border-rose-500/40" },
]

const RECOVERY_INTENSITY_OPTIONS = [
  { value: "low", label: "Low", tone: "bg-yellow-500/20 text-yellow-600 border-yellow-500/40" },
  { value: "medium", label: "Medium", tone: "bg-orange-500/20 text-orange-600 border-orange-500/40" },
  { value: "high", label: "High", tone: "bg-red-500/20 text-red-600 border-red-500/40" },
] as const

const GYM_AMENITY_KEYS = ["pool", "sauna", "hot_tub"] as const

const LIFT_TYPES: LiftDefinition["type"][] = [
  "barbell",
  "dumbbell",
  "machine",
  "plate_loaded_machine",
  "bodyweight",
  "duration",
  "reps",
  "check",
]
const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const
const MIN_WORKOUT_DATE = "2026-01-01"
const STARTED_WORKOUT_STORAGE_KEY = "fitness_started_workouts_v1"
const WORKOUT_DRAFT_STORAGE_KEY = "fitness_workout_drafts_v1"
const UPPER_TIMELINE_VARIANT = {
  badge: "border-rose-400/60 bg-rose-500/30 text-rose-100",
  bar: "bg-rose-500/90",
}
const LOWER_TIMELINE_VARIANT = {
  badge: "border-violet-400/60 bg-violet-500/30 text-violet-100",
  bar: "bg-violet-500/90",
}
const LIFT_TIMELINE_VARIANTS = [
  {
    badge: "border-fuchsia-400/60 bg-fuchsia-500/30 text-fuchsia-100",
    bar: "bg-fuchsia-500/90",
  },
  {
    badge: "border-indigo-400/60 bg-indigo-500/30 text-indigo-100",
    bar: "bg-indigo-500/90",
  },
  {
    badge: "border-emerald-400/60 bg-emerald-500/30 text-emerald-100",
    bar: "bg-emerald-500/90",
  },
  {
    badge: "border-amber-400/60 bg-amber-500/30 text-amber-100",
    bar: "bg-amber-500/90",
  },
  {
    badge: "border-sky-400/60 bg-sky-500/30 text-sky-100",
    bar: "bg-sky-500/90",
  },
  {
    badge: "border-rose-400/60 bg-rose-500/30 text-rose-100",
    bar: "bg-rose-500/90",
  },
] as const

type TimelineLiftBadge = {
  dayKey: string
  shortLabel: string
  toneClass: string
  barClass: string
  fullLabel: string
}

type TimelineDaySnapshot = {
  date: string
  weekdayLabel: string
  dayNumber: number
  isSelected: boolean
  isToday: boolean
  isOutOfRange: boolean
  hasWorkout: boolean
  hasStarted: boolean
  hasLift: boolean
  hasRecovery: boolean
  liftBadges: TimelineLiftBadge[]
  hasRunning: boolean
  hasWalking: boolean
  hasSwimming: boolean
  hasHiking: boolean
  hasSauna: boolean
  hasHotTub: boolean
  hasSteam: boolean
  hasRest: boolean
  hasLegacy: boolean
  workoutQuality: WorkoutQuality | null
  bottomBarClass: string
}

type WorkoutDayDraft = {
  logs: LiftLog[]
  gymId: string | null
  quality: WorkoutQuality | null
  updatedAtMs: number
}

const isLiftType = (value: unknown): value is LiftDefinition["type"] =>
  typeof value === "string" && LIFT_TYPES.includes(value as LiftDefinition["type"])

const getWeekRange = (dateString: string) => {
  const date = dateStringToDate(dateString)
  if (Number.isNaN(date.getTime())) {
    const fallback = new Date()
    return { startDate: formatDateForDB(fallback), endDate: formatDateForDB(fallback) }
  }
  const start = new Date(date)
  const offsetToMonday = (start.getDay() + 6) % 7
  start.setDate(start.getDate() - offsetToMonday)
  const end = new Date(start)
  end.setDate(start.getDate() + 6)
  return {
    startDate: formatDateForDB(start),
    endDate: formatDateForDB(end),
  }
}

const toDayTypeForTimeline = (
  dayKey: string,
  dayLookup: Record<string, RuntimeProgramDay>
): FitnessDayType => {
  const mapped = dayLookup[dayKey]?.dayType
  if (mapped) return mapped
  if (dayKey === "active_recovery") return "active_recovery"
  if (dayKey === "rest" || dayKey === "rest_day" || dayKey === "full_rest") return "full_rest"
  if (dayKey === "spa_recovery") return "spa_recovery"
  if (dayKey === LEGACY_WORKOUT_EVENT_ID) return "legacy_tag"
  return "training"
}

const toLiftBadgeLabel = (dayLabel: string) => {
  const tokens = dayLabel
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean)
  const normalized = tokens.map((token) => token.toLowerCase())
  const suffix =
    [...tokens]
      .reverse()
      .find((token) => /^[A-Za-z0-9]$/.test(token))
      ?.toUpperCase() ?? ""
  const hasUpperBody = normalized.includes("upper") && normalized.includes("body")
  const hasLowerBody = normalized.includes("lower") && normalized.includes("body")
  if (hasUpperBody) return `UB${suffix}`.slice(0, 4)
  if (hasLowerBody) return `LB${suffix}`.slice(0, 4)

  const words = dayLabel
    .split(/\s+/)
    .map((word) => word.trim())
    .filter(Boolean)
  if (words.length === 0) return "L"
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase()
}

const toLiftTimelineTone = (dayKey: string) => {
  const hash = Array.from(dayKey).reduce((sum, char) => sum + char.charCodeAt(0), 0)
  return LIFT_TIMELINE_VARIANTS[hash % LIFT_TIMELINE_VARIANTS.length]
}

const resolveTrainingTimelineVariant = (dayKey: string, fullLabel: string) => {
  const normalized = fullLabel.toLowerCase()
  const hasUpperBody = normalized.includes("upper") && normalized.includes("body")
  const hasLowerBody = normalized.includes("lower") && normalized.includes("body")
  if (hasUpperBody) return UPPER_TIMELINE_VARIANT
  if (hasLowerBody) return LOWER_TIMELINE_VARIANT
  return toLiftTimelineTone(dayKey)
}

const toDisplayDayLabel = (dayKey: string) => dayKey.replaceAll("_", " ")

const isWorkoutQualityValue = (value: unknown): value is WorkoutQuality =>
  value === "good" || value === "mid" || value === "bad"

const clampWorkoutDate = (dateString: string, maxDate: string) => {
  if (dateString < MIN_WORKOUT_DATE) return MIN_WORKOUT_DATE
  if (dateString > maxDate) return maxDate
  return dateString
}

const readStartedWorkoutMap = (): Record<string, string> => {
  if (typeof window === "undefined") return {}
  try {
    const raw = window.localStorage.getItem(STARTED_WORKOUT_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, unknown>
    if (!parsed || typeof parsed !== "object") return {}
    const map: Record<string, string> = {}
    Object.entries(parsed).forEach(([date, dayId]) => {
      if (typeof date !== "string" || typeof dayId !== "string") return
      if (!date.length || !dayId.length) return
      map[date] = dayId
    })
    return map
  } catch {
    return {}
  }
}

const writeStartedWorkoutMap = (map: Record<string, string>) => {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(STARTED_WORKOUT_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // Ignore localStorage write failures.
  }
}

const readStartedWorkoutForDate = (date: string): string | null => {
  const map = readStartedWorkoutMap()
  return map[date] ?? null
}

const setStartedWorkoutForDate = (date: string, dayId: string | null) => {
  const next = readStartedWorkoutMap()
  if (!dayId) {
    delete next[date]
  } else {
    next[date] = dayId
  }
  writeStartedWorkoutMap(next)
}

const readWorkoutDraftMap = (): Record<string, WorkoutDayDraft> => {
  if (typeof window === "undefined") return {}
  try {
    const raw = window.localStorage.getItem(WORKOUT_DRAFT_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, WorkoutDayDraft>
    if (!parsed || typeof parsed !== "object") return {}
    return parsed
  } catch {
    return {}
  }
}

const writeWorkoutDraftMap = (map: Record<string, WorkoutDayDraft>) => {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(WORKOUT_DRAFT_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // Ignore localStorage write failures.
  }
}

const draftStorageKeyForDay = (date: string, dayId: string) => `${date}::${dayId}`

const readWorkoutDraftForDay = (date: string, dayId: string): WorkoutDayDraft | null => {
  const key = draftStorageKeyForDay(date, dayId)
  const map = readWorkoutDraftMap()
  const draft = map[key]
  if (!draft) return null
  if (!Array.isArray(draft.logs)) return null
  return {
    logs: draft.logs,
    gymId: draft.gymId ?? null,
    quality: draft.quality ?? null,
    updatedAtMs: Number(draft.updatedAtMs) || Date.now(),
  }
}

const writeWorkoutDraftForDay = (date: string, dayId: string, draft: WorkoutDayDraft | null) => {
  const key = draftStorageKeyForDay(date, dayId)
  const map = readWorkoutDraftMap()
  if (!draft) {
    delete map[key]
  } else {
    map[key] = draft
  }
  writeWorkoutDraftMap(map)
}

const getWorkoutQualityIconClass = (quality: WorkoutQuality | null) => {
  if (quality === "good") return "text-emerald-300"
  if (quality === "mid") return "text-amber-300"
  if (quality === "bad") return "text-rose-300"
  return "text-violet-200"
}

const inputKindToLiftType = (
  inputKind?: FitnessMeasurementProfileRow["input_kind"] | null
): LiftDefinition["type"] => {
  if (!inputKind) return "machine"
  if (inputKind === "barbell") return "barbell"
  if (inputKind === "dumbbell") return "dumbbell"
  if (inputKind === "plate_loaded_machine") return "plate_loaded_machine"
  if (inputKind === "duration" || inputKind === "distance") return "duration"
  if (inputKind === "checkbox") return "check"
  if (inputKind === "bodyweight_reps") return "reps"
  return "machine"
}

const normalizeVariantOptions = (value: unknown): LiftDefinition["variantOptions"] | undefined => {
  if (!Array.isArray(value)) return undefined
  const options = value
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null
      const record = entry as { value?: unknown; label?: unknown; inputType?: unknown }
      if (typeof record.value !== "string" || typeof record.label !== "string") return null
      const inputType: "distance" | "duration" | undefined =
        record.inputType === "distance"
          ? "distance"
          : record.inputType === "duration"
            ? "duration"
            : undefined
      return { value: record.value, label: record.label, inputType }
    })
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
  return options.length > 0 ? options : undefined
}

const toRuntimeProgramDays = (
  bundle: Awaited<ReturnType<typeof listFitnessRoutineDaysAndExercises>>
): RuntimeProgramDay[] => {
  if (!bundle) return []
  const profilesById = new Map(
    (bundle.measurementProfiles ?? []).map((profile) => [profile.id, profile])
  )

  const mapped = bundle.days
    .map(({ day, exercises }) => {
      const lifts = exercises.map((exercise) => {
        const config = (exercise.config ?? {}) as Record<string, unknown>
        const variantOptions = normalizeVariantOptions(config.variantOptions)
        const inputKind = exercise.measurement_profile_id
          ? profilesById.get(exercise.measurement_profile_id)?.input_kind
          : null
        const liftType = isLiftType(config.liftType)
          ? config.liftType
          : inputKindToLiftType(inputKind)
        const lift: LiftDefinition = {
          id: exercise.exercise_key,
          name: exercise.exercise_name,
          type: liftType,
          optional: exercise.is_optional,
          prescription: exercise.prescription ?? undefined,
          notes: exercise.notes ?? undefined,
          baseLoadLbs:
            typeof config.baseLoadLbs === "number" ? config.baseLoadLbs : undefined,
          variantLabel:
            typeof config.variantLabel === "string" ? config.variantLabel : undefined,
          variantOptions,
        }
        return lift
      })

      if (day.day_type === "active_recovery" && lifts.length === 0) {
        lifts.push({
          id: "active_recovery",
          name: "Recovery session",
          type: "duration",
          notes: "Pick one recovery activity and log the distance or minutes.",
          variantLabel: "Activity",
          variantOptions: [
            { value: "walking", label: "Walking", inputType: "distance" },
            { value: "running", label: "Running", inputType: "duration" },
            { value: "swimming", label: "Swimming", inputType: "duration" },
            { value: "hiking", label: "Hiking", inputType: "duration" },
          ],
        })
      }

      return {
        id: day.day_key,
        name: day.name,
        goal: day.goal ?? "Track session intent",
        feel: day.feel ?? "Log how it felt",
        time: day.time_label ?? "Flexible",
        dayType: day.day_type,
        lifts,
        isEnabled: day.is_enabled,
        position: day.position,
      }
    })
    .sort((a, b) => a.position - b.position)

  const enabled = mapped.filter((day) => day.isEnabled)
  const source = enabled.length > 0 ? enabled : mapped
  return source.map((day) => ({
    id: day.id,
    name: day.name,
    goal: day.goal,
    feel: day.feel,
    time: day.time,
    dayType: day.dayType,
    lifts: day.lifts,
  }))
}

const createDayRecord = <T,>(
  dayIds: string[],
  buildValue: (dayId: string) => T
): Record<string, T> =>
  Object.fromEntries(dayIds.map((dayId) => [dayId, buildValue(dayId)]))

const dayTypeToSessionType = (dayType: FitnessDayType) => {
  if (dayType === "active_recovery") return "active_recovery" as const
  if (dayType === "full_rest") return "full_rest" as const
  if (dayType === "spa_recovery") return "spa_recovery" as const
  if (dayType === "legacy_tag") return "legacy_tag" as const
  return "training" as const
}

const resolveFocusDay = (
  focus: string | null,
  hasEntry: Record<string, boolean>,
  events: EventWithUsage[],
  options: {
    availableDayIds: Set<string>
    recoveryDayId: string | null
    restDayId: string | null
  }
): string | null => {
  if (!focus) return null
  const normalized = focus.toLowerCase()
  if (normalized === "rest" || normalized === "rest_day") return options.restDayId
  if (normalized === "active_recovery") return options.recoveryDayId
  if (options.availableDayIds.has(normalized)) return normalized
  if (RECOVERY_EVENT_IDS.includes(normalized as (typeof RECOVERY_EVENT_IDS)[number])) {
    return options.recoveryDayId
  }
  if (AMENITY_EVENT_IDS.includes(normalized as (typeof AMENITY_EVENT_IDS)[number])) {
    if (
      options.restDayId &&
      (hasEntry[options.restDayId] || events.some((event) => event.id === "rest_day"))
    ) {
      return options.restDayId
    }
    return options.recoveryDayId
  }
  return null
}

const isPlateLoaded = (lift: LiftDefinition) =>
  lift.type === "barbell" || lift.type === "plate_loaded_machine"

const buildLogForLift = (lift: LiftDefinition, idOverride?: string): LiftLog => ({
  id: idOverride ?? lift.id,
  variant: undefined,
  plates: isPlateLoaded(lift) ? {} : undefined,
  dumbbellLbs: lift.type === "dumbbell" ? {} : undefined,
  loadLbs: undefined,
  durationMinutes: undefined,
  distanceMiles: undefined,
  recoveryIntensity: undefined,
  recoveryLaps: undefined,
  recoveryQuality: undefined,
  reps: undefined,
  checked: false,
  confirmedAt: undefined,
})

const buildDefaultLogs = (day: RuntimeProgramDay): LiftLog[] => {
  if (day.dayType === "active_recovery" && day.lifts[0]) {
    return [buildLogForLift(day.lifts[0])]
  }
  return day.lifts.map((lift) => buildLogForLift(lift))
}

const mergeLogs = (day: RuntimeProgramDay, saved: LiftLog[] | undefined): LiftLog[] => {
  if (day.dayType === "active_recovery") {
    if (saved && saved.length > 0) {
      return saved
    }
    return buildDefaultLogs(day)
  }
  if (!saved || saved.length === 0) return buildDefaultLogs(day)
  const savedMap = new Map(saved.map((lift) => [lift.id, lift]))
  return day.lifts.map((lift) => {
    const existing = savedMap.get(lift.id)
    return {
      id: lift.id,
      variant: existing?.variant,
      plates: isPlateLoaded(lift) ? existing?.plates || {} : undefined,
      dumbbellLbs: lift.type === "dumbbell" ? existing?.dumbbellLbs || {} : undefined,
      loadLbs: existing?.loadLbs,
      durationMinutes: existing?.durationMinutes,
      distanceMiles: existing?.distanceMiles,
      reps: existing?.reps,
      checked: existing?.checked,
      confirmedAt: existing?.confirmedAt,
    }
  })
}

const getPlateBaseLoad = (lift: LiftDefinition) => {
  if (lift.type === "barbell") return DEFAULT_BAR_WEIGHT
  if (lift.type === "plate_loaded_machine") return lift.baseLoadLbs ?? 0
  return 0
}

const calculatePlateTotal = (plates: LiftLog["plates"], baseLoadLbs: number): number => {
  if (!plates) return baseLoadLbs
  const plateTotal = Object.entries(plates).reduce((sum, [weight, count]) => {
    const numericWeight = Number(weight)
    const numericCount = Number(count)
    return sum + numericWeight * numericCount
  }, 0)
  return baseLoadLbs + plateTotal * 2
}

const formatLiftSummary = (
  lift: LiftDefinition,
  liftLog: LiftLog | undefined,
  totalLoad: number | undefined
) => {
  if (!liftLog) return "No data yet"
  if (lift.type === "check") {
    return liftLog.checked ? "Completed" : "Not marked"
  }
  if (lift.type === "reps") {
    return typeof liftLog.reps === "number" ? `${liftLog.reps} reps` : "Add reps"
  }
  if (lift.type === "duration") {
    const bits: string[] = []
    if (liftLog.variant) bits.push(liftLog.variant.replaceAll("_", " "))
    if (typeof liftLog.distanceMiles === "number") bits.push(`${liftLog.distanceMiles} mi`)
    if (typeof liftLog.durationMinutes === "number") bits.push(`${liftLog.durationMinutes} min`)
    if (typeof liftLog.recoveryLaps === "number") bits.push(`${liftLog.recoveryLaps} laps`)
    if (liftLog.recoveryIntensity) bits.push(`${liftLog.recoveryIntensity} intensity`)
    return bits.length > 0 ? bits.join(" · ") : "Pick activity"
  }
  if (lift.type === "dumbbell") {
    const left = liftLog.dumbbellLbs?.left
    const right = liftLog.dumbbellLbs?.right
    if (typeof left === "number" || typeof right === "number") {
      return `L ${left ?? "—"} · R ${right ?? "—"} lb`
    }
    return "Set DB load"
  }
  if (typeof totalLoad === "number" && totalLoad > 0) {
    return `${totalLoad} lb`
  }
  if (liftLog.variant) return liftLog.variant.replaceAll("_", " ")
  return "Set load"
}

export function WorkoutTracker() {
  const { events } = useConfig()
  const router = useRouter()
  const searchParams = useSearchParams()
  const dateParam = searchParams.get("date")
  const focusParam = searchParams.get("focus")
  const [selectedDate, setSelectedDate] = useState<string>(() => formatDateForDB(new Date()))
  const [isDateReady, setIsDateReady] = useState(false)
  const [isCalendarOpen, setIsCalendarOpen] = useState(false)
  const [programDays, setProgramDays] = useState<RuntimeProgramDay[]>([])
  const [expandedDay, setExpandedDay] = useState<string | null>(null)
  const [expandedLiftByDay, setExpandedLiftByDay] = useState<Record<string, string | null>>({})
  const [savingDay, setSavingDay] = useState<string | null>(null)
  const [deletingDay, setDeletingDay] = useState<string | null>(null)
  const [gymByDay, setGymByDay] = useState<Record<string, string | null>>({})
  const [savedGymByDay, setSavedGymByDay] = useState<Record<string, string | null>>({})
  const [lastSaved, setLastSaved] = useState<Record<string, string | null>>({})
  const [hasEntry, setHasEntry] = useState<Record<string, boolean>>({})
  const [dailyEvents, setDailyEvents] = useState<EventWithUsage[]>([])
  const dailyEventsRef = useRef<EventWithUsage[]>([])
  const [gymDetailsById, setGymDetailsById] = useState<Record<string, GymRow>>({})
  const [placeDetailsById, setPlaceDetailsById] = useState<Record<string, PlaceRow>>({})
  const [workoutQualityByDay, setWorkoutQualityByDay] = useState<Record<string, WorkoutQuality | null>>({})
  const [startedDayId, setStartedDayId] = useState<string | null>(null)
  const [saunaMinutesDraft, setSaunaMinutesDraft] = useState("")
  const [logsByDay, setLogsByDay] = useState<DayLogs>({})
  const [weekEntries, setWeekEntries] = useState<WorkoutEntryRow[]>([])
  const [weekEventSnapshots, setWeekEventSnapshots] = useState<DailyEntryEventSnapshot[]>([])
  const [isBootstrapLoading, setIsBootstrapLoading] = useState(true)
  const [isWeekLoading, setIsWeekLoading] = useState(true)
  const draftSaveTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  const dayLookup = useMemo(
    () => Object.fromEntries(programDays.map((day) => [day.id, day])) as Record<string, RuntimeProgramDay>,
    [programDays]
  )
  const dayOrder = useMemo(() => programDays.map((day) => day.id), [programDays])
  const trainingDayIds = useMemo(
    () => programDays.filter((day) => day.dayType === "training").map((day) => day.id),
    [programDays]
  )
  const recoveryDayId = useMemo(
    () => programDays.find((day) => day.dayType === "active_recovery")?.id ?? null,
    [programDays]
  )
  const restDayId = useMemo(
    () => programDays.find((day) => day.dayType === "full_rest")?.id ?? null,
    [programDays]
  )
  const legacyWorkoutEvent =
    dailyEvents.find((event) => event.id === LEGACY_WORKOUT_EVENT_ID) ?? null
  const legacyWorkoutGymId = legacyWorkoutEvent?.gymId ?? null
  const weekRange = useMemo(() => getWeekRange(selectedDate), [selectedDate])
  const todayDateString = useMemo(() => formatDateForDB(new Date()), [])
  const maxWorkoutDate = todayDateString

  const replaceEventsByIds = useCallback(
    (sourceEvents: EventWithUsage[], ids: readonly string[], entries: EventWithUsage[]) => {
      const remaining = sourceEvents.filter((event) => !ids.includes(event.id))
      return [...remaining, ...entries]
    },
    []
  )

  const patchWeekEventsForSelectedDate = useCallback(
    (events: EventWithUsage[]) => {
      setWeekEventSnapshots((prev) => {
        const next = prev.map((snapshot) =>
          snapshot.date === selectedDate ? { ...snapshot, events } : snapshot
        )
        if (next.some((snapshot) => snapshot.date === selectedDate)) return next
        return [...next, { date: selectedDate, events }]
      })
    },
    [selectedDate]
  )

  const persistWorkoutDraft = useCallback(
    (dayId: string, logs: LiftLog[], gymId: string | null, quality: WorkoutQuality | null) => {
      if (hasEntry[dayId]) {
        writeWorkoutDraftForDay(selectedDate, dayId, null)
        return
      }
      writeWorkoutDraftForDay(selectedDate, dayId, {
        logs,
        gymId,
        quality,
        updatedAtMs: Date.now(),
      })
    },
    [hasEntry, selectedDate]
  )

  const scheduleWorkoutDraft = useCallback(
    (dayId: string, logs: LiftLog[], gymId: string | null, quality: WorkoutQuality | null) => {
      const timerKey = draftStorageKeyForDay(selectedDate, dayId)
      const existingTimer = draftSaveTimersRef.current[timerKey]
      if (existingTimer) {
        clearTimeout(existingTimer)
      }
      draftSaveTimersRef.current[timerKey] = setTimeout(() => {
        persistWorkoutDraft(dayId, logs, gymId, quality)
      }, 450)
    },
    [persistWorkoutDraft, selectedDate]
  )

  useEffect(() => {
    if (dateParam) {
      const parsed = dateStringToDate(dateParam)
      if (!Number.isNaN(parsed.getTime())) {
        const normalized = clampWorkoutDate(formatDateForDB(parsed), maxWorkoutDate)
        setSelectedDate(normalized)
        setIsDateReady(true)
        return
      }
    }
    setSelectedDate((previous) => clampWorkoutDate(previous, maxWorkoutDate))
    setIsDateReady(true)
  }, [dateParam, maxWorkoutDate])

  useEffect(() => {
    if (!isDateReady) return
    if (dateParam !== selectedDate) {
      const focusQuery = focusParam ? `&focus=${focusParam}` : ""
      router.replace(`/workouts?date=${selectedDate}${focusQuery}`)
    }
  }, [dateParam, focusParam, isDateReady, router, selectedDate])

  useEffect(() => {
    const draftTimers = draftSaveTimersRef.current
    return () => {
      Object.values(draftTimers).forEach((timer) => {
        clearTimeout(timer)
      })
    }
  }, [])

  useEffect(() => {
    if (!isDateReady) return
    let isActive = true
    async function loadEntries() {
      setIsBootstrapLoading(true)
      setIsWeekLoading(true)
      const perfTrace = startRoutePerfTrace("fitness", "workout-bootstrap", {
        date: selectedDate,
      })
      let perfStatus: "success" | "error" = "success"
      try {
        const payload = await getWorkoutBootstrap(selectedDate)
        if (!isActive) return
        const runtimeDays = toRuntimeProgramDays(payload.routineBundle)
        setProgramDays(runtimeDays)
        const dayIds = runtimeDays.map((day) => day.id)
        setLastSaved(createDayRecord(dayIds, () => null))
        setExpandedLiftByDay((prev) => {
          const next = createDayRecord<string | null>(dayIds, () => null)
          dayIds.forEach((dayId) => {
            if (dayId in prev) {
              next[dayId] = prev[dayId]
            }
          })
          return next
        })

        const entriesMap = new Map(payload.entries.map((entry) => [entry.program_day, entry.lifts]))
        const gymMap = new Map(payload.entries.map((entry) => [entry.program_day, entry.gym_id ?? null]))
        const nextHasEntry = createDayRecord(dayIds, () => false) as Record<string, boolean>
        const nextLogs: DayLogs = {}
        const nextGyms = createDayRecord(dayIds, () => null) as Record<string, string | null>
        runtimeDays.forEach((day) => {
          const currentForDay = entriesMap.get(day.id)
          const fallbackForDay = payload.latestEntries[day.id]
          nextLogs[day.id] = mergeLogs(day, currentForDay || fallbackForDay)
          nextHasEntry[day.id] = Boolean(currentForDay)
          nextGyms[day.id] = gymMap.get(day.id) ?? null
        })
        let eventsForDay = (payload.dailyEntry?.events as EventWithUsage[]) || []
        const runtimeTrainingDayIds = runtimeDays
          .filter((day) => day.dayType === "training")
          .map((day) => day.id)
        const ghostWorkoutIds = new Set(
          runtimeTrainingDayIds.filter((dayId) => !nextHasEntry[dayId])
        )
        if (ghostWorkoutIds.size > 0) {
          const filtered = eventsForDay.filter((event) => !ghostWorkoutIds.has(event.id))
          if (filtered.length !== eventsForDay.length) {
            try {
              await updateEntryByDate(selectedDate, { events: filtered })
              eventsForDay = filtered
            } catch (error) {
              console.error("Error removing ghost workout events:", error)
            }
          }
        }
        const nextWorkoutQuality = createDayRecord(dayIds, () => null) as Record<
          string,
          WorkoutQuality | null
        >
        runtimeTrainingDayIds.forEach((dayId) => {
          nextWorkoutQuality[dayId] =
            getWorkoutQualityFromEvent(eventsForDay.find((event) => event.id === dayId)) ?? null
        })
        runtimeDays.forEach((day) => {
          if (nextHasEntry[day.id]) return
          const draft = readWorkoutDraftForDay(selectedDate, day.id)
          if (!draft) return
          nextLogs[day.id] = draft.logs
          nextGyms[day.id] = draft.gymId
          if (day.dayType === "training") {
            nextWorkoutQuality[day.id] = draft.quality
          }
        })

        setLogsByDay(nextLogs)
        setHasEntry(nextHasEntry)
        setGymByDay(nextGyms)
        setSavedGymByDay(nextGyms)
        setDailyEvents(eventsForDay)
        dailyEventsRef.current = eventsForDay
        setWorkoutQualityByDay(nextWorkoutQuality)
        setWeekEntries(payload.weekEntries)
        setWeekEventSnapshots(payload.weekEventSnapshots)
        setIsWeekLoading(false)

        const runtimeRecoveryDayId =
          runtimeDays.find((day) => day.dayType === "active_recovery")?.id ?? null
        const runtimeRestDayId =
          runtimeDays.find((day) => day.dayType === "full_rest")?.id ?? null
        const nextFocus = resolveFocusDay(focusParam, nextHasEntry, eventsForDay, {
          availableDayIds: new Set(dayIds),
          recoveryDayId: runtimeRecoveryDayId,
          restDayId: runtimeRestDayId,
        })
        const storedStartedDay = readStartedWorkoutForDate(selectedDate)
        const validStartedDay =
          storedStartedDay &&
          dayIds.includes(storedStartedDay) &&
          runtimeDays.some((day) => day.id === storedStartedDay && day.dayType === "training") &&
          !nextHasEntry[storedStartedDay]
            ? storedStartedDay
            : null
        if (storedStartedDay && !validStartedDay) {
          setStartedWorkoutForDate(selectedDate, null)
        }
        const firstLoggedTrainingDay =
          runtimeDays.find((day) => day.dayType === "training" && nextHasEntry[day.id])?.id ?? null
        const hasRecoveryLogged = Boolean(
          runtimeRecoveryDayId &&
            (nextHasEntry[runtimeRecoveryDayId] ||
              eventsForDay.some((event) =>
                RECOVERY_EVENT_IDS.includes(event.id as (typeof RECOVERY_EVENT_IDS)[number])
              ))
        )
        const hasRestLogged = Boolean(
          runtimeRestDayId &&
            (nextHasEntry[runtimeRestDayId] || eventsForDay.some((event) => event.id === "rest_day"))
        )
        const hasLegacyOnly = eventsForDay.some((event) => event.id === LEGACY_WORKOUT_EVENT_ID)
        const autoOpenDay =
          nextFocus ??
          firstLoggedTrainingDay ??
          (hasRecoveryLogged ? runtimeRecoveryDayId : null) ??
          (hasRestLogged ? runtimeRestDayId : null) ??
          validStartedDay ??
          (hasLegacyOnly ? LEGACY_WORKOUT_EVENT_ID : null)
        setStartedDayId(validStartedDay)
        setExpandedDay(autoOpenDay)
      } catch (error) {
        perfStatus = "error"
        console.error("Error loading workout entries:", error)
      } finally {
        endRoutePerfTrace(perfTrace, perfStatus, { date: selectedDate })
        if (isActive) {
          setIsBootstrapLoading(false)
          setIsWeekLoading(false)
        }
      }
    }

    loadEntries()
    return () => {
      isActive = false
    }
  }, [focusParam, isDateReady, selectedDate])

  useEffect(() => {
    const gymIds = Array.from(
      new Set([...Object.values(gymByDay).filter(Boolean), legacyWorkoutGymId].filter(Boolean))
    ) as string[]
    if (gymIds.length === 0) return
    let active = true
    const loadGyms = async () => {
      try {
        const missingGymIds = gymIds.filter((gymId) => !gymDetailsById[gymId])
        const fetchedGyms = missingGymIds.length > 0 ? await getGymsByIds(missingGymIds) : []
        if (!active) return
        if (fetchedGyms.length > 0) {
          setGymDetailsById((prev) => {
            const next = { ...prev }
            fetchedGyms.forEach((gym) => {
              next[gym.id] = gym
            })
            return next
          })
        }

        const knownGyms = [
          ...gymIds.map((gymId) => gymDetailsById[gymId]).filter(Boolean),
          ...fetchedGyms,
        ]
        const placeIds = Array.from(
          new Set(
            knownGyms
              .map((gym) => gym.place_id)
              .filter((placeId): placeId is string => typeof placeId === "string" && placeId.length > 0)
              .filter((placeId) => !placeDetailsById[placeId])
          )
        )
        if (placeIds.length === 0) return
        const fetchedPlaces = await getPlacesByIds(placeIds)
        if (!active || fetchedPlaces.length === 0) return
        setPlaceDetailsById((prev) => {
          const next = { ...prev }
          fetchedPlaces.forEach((place) => {
            next[place.id] = place
          })
          return next
        })
      } catch (error) {
        console.error("Failed to load gym details:", error)
      }
    }
    loadGyms()
    return () => {
      active = false
    }
  }, [gymByDay, gymDetailsById, legacyWorkoutGymId, placeDetailsById])

  const updateLift = (
    dayId: string,
    liftId: string,
    changes: Partial<LiftLog>,
    resetConfirm = true
  ) => {
    setLogsByDay((prev) => ({
      ...prev,
      [dayId]: (() => {
        const nextLogs = (prev[dayId] ?? []).map((lift) =>
          lift.id === liftId
            ? {
                ...lift,
                ...changes,
                confirmedAt: resetConfirm ? undefined : lift.confirmedAt,
              }
            : lift
        )
        scheduleWorkoutDraft(
          dayId,
          nextLogs,
          gymByDay[dayId] ?? null,
          workoutQualityByDay[dayId] ?? null
        )
        return nextLogs
      })(),
    }))
  }

  const confirmLift = async (dayId: string, liftId: string) => {
    const confirmedAt = new Date().toISOString()
    const nextLogs = (logsByDay[dayId] ?? []).map((lift) =>
      lift.id === liftId ? { ...lift, confirmedAt } : lift
    )
    setLogsByDay((prev) => ({
      ...prev,
      [dayId]: nextLogs,
    }))
    await handleSaveDay(dayId, nextLogs)
  }

  const addRecoverySession = () => {
    const day = programDays.find((item) => item.dayType === "active_recovery")
    if (!day?.lifts[0]) return
    const newId = `${day.id}_${Date.now()}`
    setLogsByDay((prev) => ({
      ...prev,
      [day.id]: (() => {
        const nextLogs = [...(prev[day.id] ?? []), buildLogForLift(day.lifts[0], newId)]
        scheduleWorkoutDraft(
          day.id,
          nextLogs,
          gymByDay[day.id] ?? null,
          workoutQualityByDay[day.id] ?? null
        )
        return nextLogs
      })(),
    }))
  }

  const removeRecoverySession = (dayId: string, liftId: string) => {
    setLogsByDay((prev) => ({
      ...prev,
      [dayId]: (() => {
        const nextLogs = (prev[dayId] ?? []).filter((log) => log.id !== liftId)
        scheduleWorkoutDraft(
          dayId,
          nextLogs,
          gymByDay[dayId] ?? null,
          workoutQualityByDay[dayId] ?? null
        )
        return nextLogs
      })(),
    }))
  }

  const syncDailyEventsForIds = async (ids: readonly string[], entries: EventWithUsage[]) => {
    const merged = replaceEventsByIds(dailyEventsRef.current, ids, entries)
    try {
      await updateEntryByDate(selectedDate, { events: merged })
      dailyEventsRef.current = merged
      setDailyEvents(merged)
      patchWeekEventsForSelectedDate(merged)
    } catch (error) {
      console.error("Error updating daily events:", error)
    }
  }

  const buildRecoveryEvents = (logs: LiftLog[]): EventWithUsage[] => {
    return projectRecoveryEventsFromLogs(logs, dailyEventsRef.current)
  }

  const amenityOptions = useMemo(() => {
    return events.filter((event) => AMENITY_EVENT_IDS.includes(event.id as (typeof AMENITY_EVENT_IDS)[number]))
  }, [events])

  const selectedAmenityIds = useMemo(() => {
    return dailyEvents
      .filter((event) => AMENITY_EVENT_IDS.includes(event.id as (typeof AMENITY_EVENT_IDS)[number]))
      .map((event) => event.id)
  }, [dailyEvents])

  const saunaValue = useMemo(() => {
    const saunaEvent = dailyEvents.find((event) => event.id === "sauna")
    if (saunaEvent?.drilldown?.type === "sauna" && typeof saunaEvent.drilldown.value === "object") {
      const value = saunaEvent.drilldown.value as {
        intensity?: RecoveryIntensity | null
        durationMinutes?: number | null
        placeId?: string | null
      }
      return {
        intensity: value.intensity ?? null,
        durationMinutes: value.durationMinutes ?? null,
        placeId: value.placeId ?? null,
      }
    }
    return { intensity: null, durationMinutes: null, placeId: null }
  }, [dailyEvents])

  useEffect(() => {
    setSaunaMinutesDraft(
      typeof saunaValue.durationMinutes === "number" ? String(saunaValue.durationMinutes) : ""
    )
  }, [saunaValue.durationMinutes])

  const toggleAmenity = async (amenityId: string, sourceDayId?: string) => {
    const next = selectedAmenityIds.includes(amenityId)
      ? selectedAmenityIds.filter((id) => id !== amenityId)
      : [...selectedAmenityIds, amenityId]
    const existingAmenityMap = new Map(
      dailyEventsRef.current
        .filter((event) => AMENITY_EVENT_IDS.includes(event.id as (typeof AMENITY_EVENT_IDS)[number]))
        .map((event) => [event.id, event])
    )
    const entries = next.map((id) => existingAmenityMap.get(id) ?? { id })
    await syncDailyEventsForIds(AMENITY_EVENT_IDS, entries)
    await syncSpaRecoverySessionTag(next, sourceDayId)
  }

  const updateSauna = (next: Partial<{ intensity: RecoveryIntensity | null; durationMinutes?: number | null; placeId?: string | null }>) => {
    const payload = {
      intensity: next.intensity === undefined ? saunaValue.intensity ?? null : next.intensity,
      durationMinutes:
        next.durationMinutes === undefined ? saunaValue.durationMinutes ?? null : next.durationMinutes,
      placeId: next.placeId === undefined ? saunaValue.placeId ?? null : next.placeId,
    }
    syncDailyEventsForIds(["sauna"], [{ id: "sauna", drilldown: { type: "sauna", value: payload } }])
  }

  const buildWorkoutEvent = (dayId: string): EventWithUsage => {
    const quality = workoutQualityByDay[dayId]
    const gymId = gymByDay[dayId] ?? null
    if (quality) {
      return gymId
        ? { id: dayId, gymId, drilldown: { type: "workout_quality", value: quality } }
        : { id: dayId, drilldown: { type: "workout_quality", value: quality } }
    }
    return gymId ? { id: dayId, gymId } : { id: dayId }
  }

  const getWorkoutQualityFromEvent = (event?: EventWithUsage | (EventWithUsage & { usage?: string }) | null) => {
    if (!event) return null
    if (event.drilldown?.type === "workout_quality") {
      return event.drilldown.value as WorkoutQuality
    }
    const legacy = (event as { usage?: string }).usage
    if (legacy === "good" || legacy === "mid" || legacy === "bad") {
      return legacy as WorkoutQuality
    }
    return null
  }

  const legacyWorkoutQuality = getWorkoutQualityFromEvent(legacyWorkoutEvent)
  const hasLegacyWorkout = Boolean(legacyWorkoutEvent)

  const syncLegacyWorkoutSessionTag = async (
    enabled: boolean,
    quality: WorkoutQuality | null,
    gymId: string | null
  ) => {
    if (!enabled) {
      await deleteFitnessSessionTag({
        logDate: selectedDate,
        dayKey: LEGACY_WORKOUT_EVENT_ID,
        sessionType: "legacy_tag",
      })
      return
    }

    await upsertFitnessSessionTag({
      logDate: selectedDate,
      dayKey: LEGACY_WORKOUT_EVENT_ID,
      sessionType: "legacy_tag",
      gymId,
      quality,
      isLegacyTag: true,
      notes: "Legacy quick-tag workout session.",
    })
  }

  const syncSpaRecoverySessionTag = async (nextAmenityIds: string[], sourceDayId?: string) => {
    const hasSpaRecovery = nextAmenityIds.some((id) =>
      SPA_RECOVERY_AMENITY_IDS.includes(id as (typeof SPA_RECOVERY_AMENITY_IDS)[number])
    )
    if (!hasSpaRecovery) {
      await deleteFitnessSessionTag({
        logDate: selectedDate,
        dayKey: "spa_recovery",
        sessionType: "spa_recovery",
      })
      return
    }

    await upsertFitnessSessionTag({
      logDate: selectedDate,
      dayKey: "spa_recovery",
      sessionType: "spa_recovery",
      gymId: sourceDayId ? gymByDay[sourceDayId] ?? null : restDayId ? gymByDay[restDayId] ?? null : null,
      notes: `Amenities: ${nextAmenityIds.join(", ")}`,
    })
  }

  const buildLegacyWorkoutEvent = (quality: WorkoutQuality | null, gymId: string | null): EventWithUsage => {
    const event: EventWithUsage = { id: LEGACY_WORKOUT_EVENT_ID }
    if (gymId) event.gymId = gymId
    if (quality) event.drilldown = { type: "workout_quality", value: quality }
    return event
  }

  const handleLegacyWorkoutToggle = async () => {
    if (hasLegacyWorkout) {
      await syncDailyEventsForIds([LEGACY_WORKOUT_EVENT_ID], [])
      await syncLegacyWorkoutSessionTag(false, null, null)
      return
    }
    const nextEvent = buildLegacyWorkoutEvent(legacyWorkoutQuality ?? null, legacyWorkoutGymId ?? null)
    await syncDailyEventsForIds([LEGACY_WORKOUT_EVENT_ID], [nextEvent])
    await syncLegacyWorkoutSessionTag(true, legacyWorkoutQuality ?? null, legacyWorkoutGymId ?? null)
  }

  const handleLegacyWorkoutQualitySelect = async (value: WorkoutQuality) => {
    const nextEvent = buildLegacyWorkoutEvent(value, legacyWorkoutGymId ?? null)
    await syncDailyEventsForIds([LEGACY_WORKOUT_EVENT_ID], [nextEvent])
    await syncLegacyWorkoutSessionTag(true, value, legacyWorkoutGymId ?? null)
  }

  const handleLegacyWorkoutGymSelect = async (gymId: string | null) => {
    const nextEvent = buildLegacyWorkoutEvent(legacyWorkoutQuality ?? null, gymId)
    await syncDailyEventsForIds([LEGACY_WORKOUT_EVENT_ID], [nextEvent])
    await syncLegacyWorkoutSessionTag(true, legacyWorkoutQuality ?? null, gymId)
  }

  const handleWorkoutQualitySelect = (dayId: string, value: WorkoutQuality) => {
    setWorkoutQualityByDay((prev) => ({
      ...prev,
      [dayId]: value,
    }))
    scheduleWorkoutDraft(dayId, logsByDay[dayId] ?? [], gymByDay[dayId] ?? null, value)
    const gymId = gymByDay[dayId] ?? null
    syncDailyEventsForIds(
      [dayId],
      [gymId ? { id: dayId, gymId, drilldown: { type: "workout_quality", value } } : { id: dayId, drilldown: { type: "workout_quality", value } }]
    )
  }

  const handleWorkoutStarted = (dayId: string) => {
    setStartedDayId(dayId)
    setStartedWorkoutForDate(selectedDate, dayId)
    setExpandedDay(dayId)
  }

  const clearWorkoutStarted = () => {
    setStartedDayId(null)
    setStartedWorkoutForDate(selectedDate, null)
  }

  const handleDayGymChange = (dayId: string, gymId: string | null) => {
    setGymByDay((prev) => ({
      ...prev,
      [dayId]: gymId,
    }))
    scheduleWorkoutDraft(
      dayId,
      logsByDay[dayId] ?? [],
      gymId,
      workoutQualityByDay[dayId] ?? null
    )
  }

  const computeGymScore = (data: GymAmenities | null) => {
    const ratings: number[] = []
    if (typeof data?.vibes_rating === "number") ratings.push(data.vibes_rating)
    if (typeof data?.equipment_rating === "number") ratings.push(data.equipment_rating)
    if (typeof data?.cleanliness_rating === "number") ratings.push(data.cleanliness_rating)
    GYM_AMENITY_KEYS.forEach((key) => {
      if (key === "sauna") return
      const entry = data?.amenities?.[key]
      if (entry?.enabled && typeof entry.rating === "number") {
        ratings.push(entry.rating)
      }
    })
    const saunaEntry = data?.amenities?.sauna
    const hasSauna = Boolean(saunaEntry?.enabled)
    const saunaRating = hasSauna ? saunaEntry?.rating ?? 0 : 0
    const hasPool = Boolean(data?.amenities?.pool?.enabled)
    const hasHotTub = Boolean(data?.amenities?.hot_tub?.enabled)
    if (ratings.length === 0 && !hasSauna && !hasPool && !hasHotTub) return null
    const avg = ratings.length > 0 ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length : 0
    const base = avg * 1.8
    const bonus = (hasPool ? 0.3 : 0) + (hasHotTub ? 0.3 : 0)
    const saunaBonus = Math.min(1, Math.max(0, saunaRating / 5))
    const cap = 9 + saunaBonus
    return Math.min(cap, Number((base + bonus + saunaBonus).toFixed(1)))
  }

  const getGymScoreColor = (score: number) => {
    if (score >= 9) return "text-emerald-400"
    if (score >= 8) return "text-lime-300"
    if (score >= 7) return "text-amber-400"
    if (score >= 6) return "text-orange-400"
    return "text-red-400"
  }

  const renderGymSummary = (gymId: string | null) => {
    if (!gymId) return null
    const gym = gymDetailsById[gymId]
    if (!gym) return null
    const place = gym.place_id ? placeDetailsById[gym.place_id] : null
    const score = computeGymScore(gym.amenities ?? null)
    const amenities = gym.amenities?.amenities ?? {}
    const saunaRating = amenities.sauna?.rating ?? null
    const poolEnabled = Boolean(amenities.pool?.enabled)
    const hotTubEnabled = Boolean(amenities.hot_tub?.enabled)
    const saunaEnabled = Boolean(amenities.sauna?.enabled)

    return (
      <div className="rounded-lg border border-border/60 bg-muted/30 px-3 py-3 text-xs text-muted-foreground space-y-2">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-foreground truncate">
              {gym.name}
              {gym.brand ? <span className="text-muted-foreground"> · {gym.brand}</span> : null}
            </div>
            {place ? (
              <div className="text-[11px] text-muted-foreground">
                {place.name}
              </div>
            ) : null}
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">Gym score</div>
            <div className={cn("text-sm font-semibold", score ? getGymScoreColor(score) : "text-muted-foreground")}>
              {score ?? "—"}
            </div>
          </div>
        </div>
        <div className="grid gap-1 text-[11px]">
          <div className="flex items-center justify-between">
            <span>Vibes</span>
            <span>{gym.amenities?.vibes_rating ?? "—"}</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Equipment</span>
            <span>{gym.amenities?.equipment_rating ?? "—"}</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Cleanliness</span>
            <span>{gym.amenities?.cleanliness_rating ?? "—"}</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Sauna</span>
            <span>{saunaRating ?? "—"}</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Amenities</span>
            <span>
              {[saunaEnabled && "Sauna", poolEnabled && "Pool", hotTubEnabled && "Hot tub"]
                .filter(Boolean)
                .join(", ") || "—"}
            </span>
          </div>
        </div>
      </div>
    )
  }

  const handleSaveDay = async (dayId: string, logsOverride?: LiftLog[]) => {
    setSavingDay(dayId)
    try {
      const day = dayLookup[dayId]
      if (!day) return
      const logsToSave = logsOverride ?? logsByDay[dayId] ?? []
      const nextGymId = gymByDay[dayId]
      const nextGymsByDay = { ...savedGymByDay, [dayId]: nextGymId ?? null }
      let nextDailyEvents = dailyEventsRef.current
      if (day.dayType === "active_recovery") {
        const recoveryEvents = buildRecoveryEvents(logsToSave)
        nextDailyEvents = replaceEventsByIds(nextDailyEvents, RECOVERY_EVENT_IDS, recoveryEvents)
        nextDailyEvents = replaceEventsByIds(nextDailyEvents, REST_EVENT_IDS, [])
      } else if (day.dayType === "full_rest") {
        nextDailyEvents = replaceEventsByIds(nextDailyEvents, REST_EVENT_IDS, [{ id: "rest_day" }])
        nextDailyEvents = replaceEventsByIds(nextDailyEvents, RECOVERY_EVENT_IDS, [])
      } else {
        nextDailyEvents = replaceEventsByIds(nextDailyEvents, REST_EVENT_IDS, [])
      }
      if (day.dayType === "training") {
        nextDailyEvents = replaceEventsByIds(nextDailyEvents, [dayId], [buildWorkoutEvent(dayId)])
      }

      const saveResult = await saveWorkoutSessionWithContext({
        dateString: selectedDate,
        programDay: dayId,
        lifts: logsToSave,
        gymId: nextGymId,
        sessionType: dayTypeToSessionType(day.dayType),
        dailyEvents: nextDailyEvents as unknown as Array<Record<string, unknown>>,
        previousGymIdsForDay: Array.from(new Set(Object.values(savedGymByDay).filter(Boolean))) as string[],
        nextGymIdsForDay: Array.from(new Set(Object.values(nextGymsByDay).filter(Boolean))) as string[],
        weekStartDate: weekRange.startDate,
        weekEndDate: weekRange.endDate,
      })

      setSavedGymByDay(nextGymsByDay)
      const refreshedEvents = saveResult.dailyEntryEvents as unknown as EventWithUsage[]
      dailyEventsRef.current = refreshedEvents
      setDailyEvents(refreshedEvents)
      setWeekEntries(saveResult.weekEntries)
      setWeekEventSnapshots(saveResult.weekEventSnapshots)
      writeWorkoutDraftForDay(selectedDate, dayId, null)
      if (startedDayId === dayId) {
        setStartedDayId(null)
        setStartedWorkoutForDate(selectedDate, null)
      }
      setLastSaved((prev) => ({ ...prev, [dayId]: new Date().toLocaleTimeString() }))
      setHasEntry((prev) => ({ ...prev, [dayId]: true }))
    } catch (error) {
      console.error("Error saving workout entry:", error)
    } finally {
      setSavingDay(null)
    }
  }

  const handleDeleteDay = async (dayId: string) => {
    if (!hasEntry[dayId]) return
    const confirmDelete = window.confirm("Remove the saved entry for this day?")
    if (!confirmDelete) return

    setDeletingDay(dayId)
    try {
      const day = dayLookup[dayId]
      if (!day) return
      await deleteWorkoutEntry(selectedDate, dayId)
      if (day.dayType === "active_recovery") {
        await syncDailyEventsForIds(RECOVERY_EVENT_IDS, [])
      } else if (day.dayType === "full_rest") {
        await syncDailyEventsForIds(REST_EVENT_IDS, [])
      }
      if (day.dayType === "training") {
        await syncDailyEventsForIds([dayId], [])
        setWorkoutQualityByDay((prev) => ({ ...prev, [dayId]: null }))
      }
      setLogsByDay((prev) => ({ ...prev, [dayId]: buildDefaultLogs(day) }))
      setWeekEntries((prev) =>
        prev.filter((entry) => !(entry.date === selectedDate && entry.program_day === dayId))
      )
      setHasEntry((prev) => ({ ...prev, [dayId]: false }))
      setSavedGymByDay((prev) => ({ ...prev, [dayId]: null }))
      setLastSaved((prev) => ({ ...prev, [dayId]: null }))
      writeWorkoutDraftForDay(selectedDate, dayId, null)
    } catch (error) {
      console.error("Error deleting workout entry:", error)
    } finally {
      setDeletingDay(null)
    }
  }

  const selectedDateLabel = useMemo(() => {
    const date = dateStringToDate(selectedDate)
    if (Number.isNaN(date.getTime())) return selectedDate
    return date.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })
  }, [selectedDate])

  const weekTimeline = useMemo<TimelineDaySnapshot[]>(() => {
    const entriesByDate = new Map<string, WorkoutEntryRow[]>()
    weekEntries.forEach((entry) => {
      const existing = entriesByDate.get(entry.date) ?? []
      existing.push(entry)
      entriesByDate.set(entry.date, existing)
    })

    const eventsByDate = new Map<string, EventWithUsage[]>()
    weekEventSnapshots.forEach((snapshot) => {
      eventsByDate.set(snapshot.date, (snapshot.events as EventWithUsage[]) ?? [])
    })

    const timeline: TimelineDaySnapshot[] = []
    const cursor = dateStringToDate(weekRange.startDate)
    const end = dateStringToDate(weekRange.endDate)
    const startedWorkoutMap = readStartedWorkoutMap()
    const activeStartedDayId = startedDayId

    while (cursor <= end) {
      const dateKey = formatDateForDB(cursor)
      const entriesForDay = entriesByDate.get(dateKey) ?? []
      const eventsForDay = eventsByDate.get(dateKey) ?? []
      const startedDayForDate =
        dateKey === selectedDate
          ? activeStartedDayId ?? startedWorkoutMap[dateKey] ?? null
          : startedWorkoutMap[dateKey] ?? null
      const liftKeys: string[] = []
      let hasRecoveryEntry = false
      let hasRestEntry = false
      let hasLegacyEntry = false

      entriesForDay.forEach((entry) => {
        const dayType = toDayTypeForTimeline(entry.program_day, dayLookup)
        if (dayType === "training") {
          liftKeys.push(entry.program_day)
        } else if (dayType === "active_recovery") {
          hasRecoveryEntry = true
        } else if (dayType === "full_rest") {
          hasRestEntry = true
        } else if (dayType === "legacy_tag") {
          hasLegacyEntry = true
        }
      })

      const uniqueLiftKeys = Array.from(new Set(liftKeys))
      const liftBadges = uniqueLiftKeys.slice(0, 2).map((dayKey) => {
        const fullLabel = dayLookup[dayKey]?.name ?? toDisplayDayLabel(dayKey)
        const variant = resolveTrainingTimelineVariant(dayKey, fullLabel)
        return {
          dayKey,
          fullLabel,
          shortLabel: toLiftBadgeLabel(fullLabel),
          toneClass: variant.badge,
          barClass: variant.bar,
        }
      })

      const recoveryEventIds = new Set(
        eventsForDay
          .filter((event) => RECOVERY_EVENT_IDS.includes(event.id as (typeof RECOVERY_EVENT_IDS)[number]))
          .map((event) => event.id)
      )
      const hasRecovery = hasRecoveryEntry || recoveryEventIds.size > 0
      const hasStarted = Boolean(
        startedDayForDate &&
          toDayTypeForTimeline(startedDayForDate, dayLookup) === "training" &&
          !entriesForDay.some((entry) => entry.program_day === startedDayForDate)
      )
      const workoutQuality =
        eventsForDay.reduce<WorkoutQuality | null>((quality, event) => {
          if (quality) return quality
          if (!uniqueLiftKeys.includes(event.id) && event.id !== LEGACY_WORKOUT_EVENT_ID) {
            return null
          }
          if (event.drilldown?.type !== "workout_quality") return null
          return isWorkoutQualityValue(event.drilldown.value) ? event.drilldown.value : null
        }, null) ?? null
      const bottomBarClass =
        liftBadges[0]?.barClass ??
        (hasRecovery
          ? "bg-sky-400/85"
          : hasStarted
            ? "bg-cyan-300/90"
          : hasRestEntry || eventsForDay.some((event) => event.id === "rest_day")
            ? "bg-cyan-400/75"
            : hasLegacyEntry || eventsForDay.some((event) => event.id === LEGACY_WORKOUT_EVENT_ID)
              ? "bg-[hsl(var(--magenta))]/80"
              : entriesForDay.length > 0
                ? "bg-white/45"
                : "bg-white/15")

      timeline.push({
        date: dateKey,
        weekdayLabel: WEEKDAY_LABELS[(cursor.getDay() + 6) % 7],
        dayNumber: cursor.getDate(),
        isSelected: dateKey === selectedDate,
        isToday: dateKey === todayDateString,
        isOutOfRange: dateKey < MIN_WORKOUT_DATE || dateKey > maxWorkoutDate,
        hasWorkout: entriesForDay.length > 0,
        hasStarted,
        hasLift: liftBadges.length > 0,
        hasRecovery,
        liftBadges,
        hasRunning: recoveryEventIds.has("running"),
        hasWalking: recoveryEventIds.has("walking") || hasRecovery,
        hasSwimming: recoveryEventIds.has("swimming"),
        hasHiking: recoveryEventIds.has("hiking"),
        hasSauna: eventsForDay.some((event) => event.id === "sauna"),
        hasHotTub: eventsForDay.some((event) => event.id === "hot_tub"),
        hasSteam: eventsForDay.some((event) => event.id === "steam_room"),
        hasRest: hasRestEntry || eventsForDay.some((event) => event.id === "rest_day"),
        hasLegacy: hasLegacyEntry || eventsForDay.some((event) => event.id === LEGACY_WORKOUT_EVENT_ID),
        workoutQuality,
        bottomBarClass,
      })

      cursor.setDate(cursor.getDate() + 1)
    }

    return timeline
  }, [
    dayLookup,
    maxWorkoutDate,
    selectedDate,
    startedDayId,
    todayDateString,
    weekEntries,
    weekEventSnapshots,
    weekRange.endDate,
    weekRange.startDate,
  ])

  const selectedSessionDayId =
    expandedDay && (dayOrder.includes(expandedDay) || expandedDay === LEGACY_WORKOUT_EVENT_ID)
      ? expandedDay
      : null
  const hasRoutineDays = dayOrder.length > 0

  const shiftSelectedDate = (offsetDays: number) => {
    const date = dateStringToDate(selectedDate)
    if (Number.isNaN(date.getTime())) return
    date.setDate(date.getDate() + offsetDays)
    setSelectedDate(clampWorkoutDate(formatDateForDB(date), maxWorkoutDate))
  }
  const canGoPrevDay = selectedDate > MIN_WORKOUT_DATE
  const canGoNextDay = selectedDate < maxWorkoutDate
  const canGoPrevWeek = selectedDate > MIN_WORKOUT_DATE
  const canGoNextWeek = selectedDate < maxWorkoutDate
  const isTodaySelected = selectedDate === todayDateString

  const legacyWorkoutCard = (
    <Card
      className={cn(
        "border shadow-sm rounded-lg",
        hasLegacyWorkout &&
          "border-[hsl(var(--magenta))]/60 shadow-[0_0_18px_rgba(192,38,211,0.35)]"
      )}
    >
      <CardContent className="p-4 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-semibold">Legacy workout</h2>
            <p className="text-sm text-muted-foreground">
              Use this for the old Workout event when it does not map to a program day.
            </p>
          </div>
          <Button
            type="button"
            variant={hasLegacyWorkout ? "outline" : "default"}
            size="sm"
            onClick={() => void handleLegacyWorkoutToggle()}
          >
            {hasLegacyWorkout ? "Remove" : "Log workout"}
          </Button>
        </div>
        {hasLegacyWorkout ? (
          <div className="space-y-4">
            <GymPicker
              value={legacyWorkoutGymId}
              onChange={(value) => void handleLegacyWorkoutGymSelect(value)}
              variant="fitness"
            />
            {renderGymSummary(legacyWorkoutGymId)}
            <div className="space-y-2">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Workout quality
              </span>
              <div className="flex flex-wrap gap-2">
                {WORKOUT_QUALITY_OPTIONS.map((option) => {
                  const isSelected = legacyWorkoutQuality === option.value
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => void handleLegacyWorkoutQualitySelect(option.value)}
                      className={cn(
                        "px-3 py-1.5 rounded-full text-xs font-medium border transition",
                        isSelected
                          ? option.tone
                          : "border-border/60 text-muted-foreground hover:bg-muted/60"
                      )}
                    >
                      {option.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            This keeps legacy workouts visible in the daily timeline without forcing a program day.
          </p>
        )}
      </CardContent>
    </Card>
  )

  // ─── Day type helpers ───────────────────────────────────────────────────────
  const getDayTypeChip = (dayType: FitnessDayType) => {
    if (dayType === "active_recovery") return { label: "Recovery", className: "border-emerald-500/40 bg-emerald-500/15 text-emerald-200", Icon: HeartPulse }
    if (dayType === "full_rest") return { label: "Rest day", className: "border-cyan-400/40 bg-cyan-500/15 text-cyan-200", Icon: BedSingle }
    if (dayType === "spa_recovery") return { label: "Spa", className: "border-amber-400/40 bg-amber-500/15 text-amber-200", Icon: Waves }
    if (dayType === "legacy_tag") return { label: "Legacy", className: "border-zinc-400/40 bg-zinc-500/15 text-zinc-200", Icon: Clock3 }
    return { label: "Lift day", className: "border-violet-400/40 bg-violet-500/15 text-violet-200", Icon: Dumbbell }
  }

  const getDayBorderTone = (dayType: FitnessDayType) => {
    if (dayType === "active_recovery") return "border-emerald-500/25 bg-emerald-500/5"
    if (dayType === "full_rest") return "border-cyan-500/25 bg-cyan-500/5"
    if (dayType === "spa_recovery") return "border-amber-500/25 bg-amber-500/5"
    return "border-white/10 bg-black/70"
  }

  return (
    <div className="w-full max-w-2xl mx-auto pb-32 space-y-4">

      {/* ── Date nav ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-3 px-0.5">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold truncate tracking-tight">{selectedDateLabel}</h1>
        </div>
        <div className="shrink-0 flex items-center gap-0.5 rounded-full border border-white/10 bg-black/70 p-0.5">
          <Button type="button" variant="ghost" size="icon" onClick={() => shiftSelectedDate(-7)} className="h-8 w-8 rounded-full" disabled={isBootstrapLoading || !canGoPrevWeek} aria-label="Previous week"><ChevronsLeft className="h-4 w-4" /></Button>
          <Button type="button" variant="ghost" size="icon" onClick={() => shiftSelectedDate(-1)} className="h-8 w-8 rounded-full" disabled={isBootstrapLoading || !canGoPrevDay} aria-label="Previous day"><ChevronLeft className="h-4 w-4" /></Button>
          <Button type="button" variant="ghost" size="icon" onClick={() => setIsCalendarOpen(true)} className="h-8 w-8 rounded-full" disabled={isBootstrapLoading} aria-label="Open calendar"><CalendarDays className="h-4 w-4" /></Button>
          <Button type="button" variant="ghost" size="icon" onClick={() => shiftSelectedDate(1)} className="h-8 w-8 rounded-full" disabled={isBootstrapLoading || !canGoNextDay} aria-label="Next day"><ChevronRight className="h-4 w-4" /></Button>
          <Button type="button" variant="ghost" size="icon" onClick={() => shiftSelectedDate(7)} className="h-8 w-8 rounded-full" disabled={isBootstrapLoading || !canGoNextWeek} aria-label="Next week"><ChevronsRight className="h-4 w-4" /></Button>
        </div>
      </div>

      {/* ── Date rail ────────────────────────────────────────────────────────── */}
      <div className="rounded-2xl border border-white/10 bg-black/60 px-2 py-3">
        <DateRail
          days={weekTimeline}
          onDateSelect={setSelectedDate}
          onPrevWeek={() => shiftSelectedDate(-7)}
          onNextWeek={() => shiftSelectedDate(7)}
          canGoPrev={canGoPrevWeek}
          canGoNext={canGoNextWeek}
          isLoading={isWeekLoading}
        />
        <div className="flex items-center justify-between px-1.5 pt-3 mt-2 border-t border-white/8">
          <Button asChild type="button" variant="ghost" size="sm" className="h-6 gap-1.5 px-2 text-[10px] font-medium text-muted-foreground hover:text-foreground rounded-full border border-white/10 hover:border-white/20">
            <Link href="/workouts/routines"><Wrench className="h-3 w-3" />Routines</Link>
          </Button>
          <Button
            type="button" variant="ghost" size="sm"
            onClick={() => setSelectedDate(todayDateString)}
            disabled={isBootstrapLoading || isTodaySelected}
            className={cn(
              "h-6 rounded-full border px-2.5 text-[10px] font-semibold tracking-[0.1em] uppercase transition-all",
              isTodaySelected
                ? "border-white/10 text-muted-foreground cursor-default"
                : "border-[hsl(var(--magenta))]/50 bg-[hsl(var(--magenta))]/12 text-[hsl(var(--magenta))] shadow-[0_0_12px_hsla(var(--magenta),0.3)] hover:bg-[hsl(var(--magenta))]/20"
            )}
          >
            Today
          </Button>
        </div>
      </div>

      {/* ── Session area ─────────────────────────────────────────────────────── */}
      {isBootstrapLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded-2xl border border-white/10 bg-black/60 p-4 space-y-3 animate-pulse">
              <div className="flex items-center gap-2">
                <div className="h-5 w-16 rounded-full bg-white/10" />
                <div className="h-5 w-12 rounded-full bg-white/10" />
              </div>
              <div className="h-6 w-44 rounded bg-white/10" />
              <div className="h-4 w-32 rounded bg-white/10" />
            </div>
          ))}
        </div>
      ) : !hasRoutineDays ? (
        <div className="rounded-2xl border border-white/10 bg-black/60 p-6 text-center space-y-3">
          <Dumbbell className="h-8 w-8 mx-auto text-muted-foreground/40" />
          <p className="text-sm text-muted-foreground">No routine set up yet.</p>
          <Button asChild size="sm" variant="outline"><Link href="/workouts/routines">Set up routine</Link></Button>
        </div>
      ) : expandedDay ? (
        /* ── Session view ─────────────────────────────────────────────────── */
        expandedDay === LEGACY_WORKOUT_EVENT_ID ? legacyWorkoutCard :
        (() => {
          const day = dayLookup[expandedDay]
          if (!day) return null
          const isLogged = hasEntry[day.id]
          const isStarted = startedDayId === day.id && !isLogged
          const chip = getDayTypeChip(day.dayType)
          const borderTone = getDayBorderTone(day.dayType)
          const canManageAmenities = day.dayType !== "legacy_tag"
          const hasSaunaOnDay = selectedAmenityIds.includes("sauna")
          const recoveryLift = day.dayType === "active_recovery" ? day.lifts[0] : null
          const liftEntries = day.dayType === "active_recovery" && recoveryLift
            ? (logsByDay[day.id] ?? []).map((log, index) => ({
                lift: { ...recoveryLift, id: log.id },
                log,
                label: `Session ${index + 1}`,
                canRemove: (logsByDay[day.id] ?? []).length > 1 && index > 0,
              }))
            : day.lifts.map((lift) => ({
                lift,
                log: (logsByDay[day.id] ?? []).find((entry) => entry.id === lift.id),
                label: null as string | null,
                canRemove: false,
              }))

          return (
            <div className="space-y-3">
              {/* Back */}
              <button
                type="button"
                onClick={() => setExpandedDay(null)}
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors touch-manipulation"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                All sessions
              </button>

              {/* Day header */}
              <div className={cn("rounded-2xl border p-4 space-y-2", borderTone, isLogged && "border-[hsl(var(--magenta))]/50 shadow-[0_0_20px_rgba(192,38,211,0.2)]")}>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold", chip.className)}>
                    <chip.Icon className="h-3 w-3" />
                    {chip.label}
                  </span>
                  {isLogged && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-200">
                      <Check className="h-3 w-3" />Logged
                    </span>
                  )}
                  {isStarted && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-cyan-200">
                      <Clock3 className="h-3 w-3" />In progress
                    </span>
                  )}
                </div>
                <h2 className="text-xl font-bold tracking-tight">{day.name}</h2>
                {day.goal ? <p className="text-sm text-muted-foreground">{day.goal}</p> : null}
              </div>

              {/* Session meta: gym + quality + amenities */}
              <div className="rounded-2xl border border-white/10 bg-black/60 overflow-hidden divide-y divide-white/8">
                {/* Gym */}
                <div className="px-4 py-3">
                  <GymPicker value={gymByDay[day.id] ?? null} onChange={(value) => handleDayGymChange(day.id, value)} variant="fitness" />
                </div>
                {gymByDay[day.id] ? (
                  <div className="px-4 py-3">
                    {renderGymSummary(gymByDay[day.id])}
                  </div>
                ) : null}
                {/* Quality (training days only) */}
                {day.dayType === "training" && (
                  <div className="flex items-center gap-3 px-4 py-3">
                    <span className="text-xs text-muted-foreground shrink-0 w-14">Quality</span>
                    <div className="flex gap-1.5">
                      {WORKOUT_QUALITY_OPTIONS.map((opt) => {
                        const isSelected = workoutQualityByDay[day.id] === opt.value
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => handleWorkoutQualitySelect(day.id, opt.value)}
                            className={cn(
                              "px-2.5 py-1 rounded-full text-xs font-medium border transition-all touch-manipulation",
                              isSelected ? opt.tone : "border-white/10 text-muted-foreground hover:border-white/20"
                            )}
                          >
                            {opt.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
                {/* Start / clear (training days) */}
                {day.dayType === "training" && (
                  <div className="flex items-center gap-3 px-4 py-3">
                    <span className="text-xs text-muted-foreground shrink-0 w-14">Session</span>
                    {isStarted ? (
                      <button type="button" onClick={clearWorkoutStarted} className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors">
                        Clear in-progress
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleWorkoutStarted(day.id)}
                        disabled={isLogged}
                        className={cn(
                          "text-xs transition-colors",
                          isLogged ? "text-muted-foreground/40 cursor-default" : "text-foreground/60 hover:text-foreground"
                        )}
                      >
                        Mark as started
                      </button>
                    )}
                  </div>
                )}
                {/* Amenities */}
                {canManageAmenities && amenityOptions.length > 0 && (
                  <div className="px-4 py-3 space-y-3">
                    <div className="flex flex-wrap gap-1.5">
                      {amenityOptions.map((amenity) => {
                        const isSelected = selectedAmenityIds.includes(amenity.id)
                        return (
                          <button
                            key={amenity.id}
                            type="button"
                            onClick={() => void toggleAmenity(amenity.id, day.id)}
                            className={cn(
                              "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all touch-manipulation",
                              amenity.id === "sauna"
                                ? isSelected
                                  ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                                  : "border-white/10 text-muted-foreground hover:border-white/20"
                                : amenity.id === "hot_tub"
                                  ? isSelected
                                    ? "border-sky-400/60 bg-sky-500/20 text-sky-200"
                                    : "border-white/10 text-muted-foreground hover:border-white/20"
                                  : isSelected
                                    ? "border-zinc-400/60 bg-zinc-500/20 text-zinc-200"
                                    : "border-white/10 text-muted-foreground hover:border-white/20"
                            )}
                          >
                            {amenity.id === "sauna" ? <Flame className="h-3 w-3" /> : amenity.id === "hot_tub" ? <Waves className="h-3 w-3" /> : <Cloud className="h-3 w-3" />}
                            {amenity.name}
                          </button>
                        )
                      })}
                    </div>
                    {/* Sauna details — inline when active */}
                    {hasSaunaOnDay && (
                      <div className="rounded-xl border border-amber-400/20 bg-amber-500/8 p-3 space-y-3">
                        <p className="text-[10px] font-semibold uppercase tracking-widest text-amber-300/70">Sauna details</p>
                        <div className="flex flex-wrap gap-1.5">
                          {RECOVERY_INTENSITY_OPTIONS.map((opt) => {
                            const isSelected = saunaValue.intensity === opt.value
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => updateSauna({ intensity: isSelected ? null : opt.value })}
                                className={cn(
                                  "px-2.5 py-1 rounded-full text-xs font-medium border transition-all",
                                  isSelected ? opt.tone : "border-white/10 text-muted-foreground hover:border-white/20"
                                )}
                              >
                                {opt.label}
                              </button>
                            )
                          })}
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-muted-foreground shrink-0">Duration</span>
                          <Input
                            type="number" min="0" step="5" placeholder="20 min" inputMode="numeric"
                            value={saunaMinutesDraft}
                            onChange={(e) => setSaunaMinutesDraft(e.target.value)}
                            onBlur={() => {
                              const parsed = saunaMinutesDraft.trim() ? Number(saunaMinutesDraft.trim()) : null
                              updateSauna({ durationMinutes: Number.isFinite(parsed) ? parsed : null })
                            }}
                            onKeyDown={(e) => {
                              if (e.key !== "Enter") return
                              const parsed = saunaMinutesDraft.trim() ? Number(saunaMinutesDraft.trim()) : null
                              updateSauna({ durationMinutes: Number.isFinite(parsed) ? parsed : null })
                            }}
                            className="h-8 border-white/15 bg-black/60 text-sm"
                          />
                        </div>
                        <LocationPicker
                          variant="fitness" mode="single"
                          selectedIds={saunaValue.placeId ? [saunaValue.placeId] : []}
                          onSelectionChange={(ids) => updateSauna({ placeId: ids[0] ?? null })}
                          placeholder="Sauna location"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Exercise list */}
              {day.lifts.length > 0 && (
                <div className="rounded-2xl border border-white/10 bg-black/60 overflow-hidden">
                  {liftEntries.map(({ lift, log: liftLog, label, canRemove }, entryIndex) => {
                    const baseLoadLbs = getPlateBaseLoad(lift)
                    const plateTotal = calculatePlateTotal(liftLog?.plates, baseLoadLbs)
                    const totalLoad = typeof liftLog?.loadLbs === "number" ? liftLog.loadLbs : isPlateLoaded(lift) ? plateTotal : undefined
                    const isLiftExpanded = expandedLiftByDay[day.id] === lift.id
                    const liftSummary = formatLiftSummary(lift, liftLog, totalLoad)
                    const isConfirmed = Boolean(liftLog?.confirmedAt)
                    return (
                      <div key={lift.id} className={cn(entryIndex > 0 && "border-t border-white/8")}>
                        <button
                          type="button"
                          onClick={() => setExpandedLiftByDay((prev) => ({ ...prev, [day.id]: isLiftExpanded ? null : lift.id }))}
                          className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left touch-manipulation hover:bg-white/4 active:bg-white/6 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className={cn("text-sm font-medium", isConfirmed && "text-emerald-300")}>{lift.name}</span>
                              {lift.optional && <span className="text-[10px] text-muted-foreground/50">(opt)</span>}
                              {label && <span className="text-[10px] text-muted-foreground">{label}</span>}
                            </div>
                            {lift.prescription && <p className="text-xs text-muted-foreground/60 mt-0.5">{lift.prescription}</p>}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {canRemove && (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); removeRecoverySession(day.id, lift.id) }}
                                className="text-xs text-muted-foreground/50 hover:text-rose-400 transition-colors px-1"
                              >
                                Remove
                              </button>
                            )}
                            <span className={cn("text-xs tabular-nums", isConfirmed ? "text-emerald-400" : "text-muted-foreground")}>
                              {liftSummary}
                            </span>
                            {isConfirmed
                              ? <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                              : <ChevronRight className="h-4 w-4 text-muted-foreground/40 shrink-0" />
                            }
                          </div>
                        </button>

                        <SelectorSheet
                          isOpen={isLiftExpanded}
                          onClose={() => setExpandedLiftByDay((prev) => ({ ...prev, [day.id]: null }))}
                          title={lift.name}
                          subtitle={label ?? undefined}
                        >
                          {isPlateLoaded(lift) ? (
                            <div className="space-y-3">
                              {lift.variantOptions && (
                                <div className="grid gap-2 sm:grid-cols-[140px_1fr] sm:items-center">
                                  <label className="text-xs font-medium text-muted-foreground">{lift.variantLabel ?? "Variant"}</label>
                                  <Select value={liftLog?.variant} onValueChange={(value) => updateLift(day.id, lift.id, { variant: value })}>
                                    <SelectTrigger className="h-9"><SelectValue placeholder="Select" /></SelectTrigger>
                                    <SelectContent>{lift.variantOptions.map((opt) => <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>)}</SelectContent>
                                  </Select>
                                </div>
                              )}
                              <PlateSelector plates={liftLog?.plates || {}} onChange={(plates) => updateLift(day.id, lift.id, { plates, loadLbs: calculatePlateTotal(plates, baseLoadLbs) })} />
                              <div className="flex items-center justify-between text-sm">
                                <span className="text-muted-foreground">Total load</span>
                                <span className="font-semibold">{totalLoad ?? "—"} lb</span>
                              </div>
                              <Button type="button" variant="outline" size="sm" onClick={() => confirmLift(day.id, lift.id)} disabled={isConfirmed}>
                                {isConfirmed ? "Confirmed" : "Confirm load"}
                              </Button>
                            </div>
                          ) : lift.type === "dumbbell" ? (
                            <div className="space-y-3">
                              {lift.variantOptions && (
                                <div className="grid gap-2 sm:grid-cols-[140px_1fr] sm:items-center">
                                  <label className="text-xs font-medium text-muted-foreground">{lift.variantLabel ?? "Variant"}</label>
                                  <Select value={liftLog?.variant} onValueChange={(value) => updateLift(day.id, lift.id, { variant: value })}>
                                    <SelectTrigger className="h-9"><SelectValue placeholder="Select" /></SelectTrigger>
                                    <SelectContent>{lift.variantOptions.map((opt) => <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>)}</SelectContent>
                                  </Select>
                                </div>
                              )}
                              <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                  <label className="text-xs font-medium text-muted-foreground">Left (lb)</label>
                                  <Input type="number" min="0" placeholder="55" value={liftLog?.dumbbellLbs?.left ?? ""} onChange={(e) => updateLift(day.id, lift.id, { dumbbellLbs: { ...liftLog?.dumbbellLbs, left: e.target.value ? Number(e.target.value) : undefined } })} />
                                </div>
                                <div className="space-y-1.5">
                                  <label className="text-xs font-medium text-muted-foreground">Right (lb)</label>
                                  <Input type="number" min="0" placeholder="55" value={liftLog?.dumbbellLbs?.right ?? ""} onChange={(e) => updateLift(day.id, lift.id, { dumbbellLbs: { ...liftLog?.dumbbellLbs, right: e.target.value ? Number(e.target.value) : undefined } })} />
                                </div>
                              </div>
                              <Button type="button" variant="outline" size="sm" onClick={() => confirmLift(day.id, lift.id)} disabled={isConfirmed}>
                                {isConfirmed ? "Confirmed" : "Confirm"}
                              </Button>
                            </div>
                          ) : lift.type === "duration" ? (
                            <div className="space-y-3">
                              {lift.variantOptions && (
                                <div className="space-y-1.5">
                                  <label className="text-xs font-medium text-muted-foreground">{lift.variantLabel ?? "Activity"}</label>
                                  <Select value={liftLog?.variant} onValueChange={(value) => updateLift(day.id, lift.id, { variant: value })}>
                                    <SelectTrigger className="h-9"><SelectValue placeholder="Select activity" /></SelectTrigger>
                                    <SelectContent>
                                      {lift.variantOptions.map((opt) => <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>)}
                                    </SelectContent>
                                  </Select>
                                </div>
                              )}
                              {(liftLog?.variant === "swimming" || lift.id === "swimming") ? (
                                <div className="space-y-3">
                                  <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground">Intensity</label>
                                    <div className="flex gap-1.5">
                                      {RECOVERY_INTENSITY_OPTIONS.map((opt) => (
                                        <button key={opt.value} type="button" onClick={() => updateLift(day.id, lift.id, { recoveryIntensity: liftLog?.recoveryIntensity === opt.value ? undefined : opt.value as RecoveryIntensity })} className={cn("px-2.5 py-1 rounded-full text-xs font-medium border transition-all", liftLog?.recoveryIntensity === opt.value ? opt.tone : "border-white/10 text-muted-foreground")}>
                                          {opt.label}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                  <div className="grid gap-2 sm:grid-cols-[140px_1fr] sm:items-center">
                                    <label className="text-xs font-medium text-muted-foreground">Laps</label>
                                    <Input type="number" min="0" placeholder="20" value={liftLog?.recoveryLaps ?? ""} onChange={(e) => updateLift(day.id, lift.id, { recoveryLaps: e.target.value ? Number(e.target.value) : undefined })} />
                                  </div>
                                </div>
                              ) : (liftLog?.variant === "walking" || lift.id === "walking") ? (
                                <div className="grid gap-2 sm:grid-cols-[140px_1fr] sm:items-center">
                                  <label className="text-xs font-medium text-muted-foreground">Distance (mi)</label>
                                  <Input type="number" min="0" step="0.1" placeholder="2.5" value={liftLog?.distanceMiles ?? ""} onChange={(e) => updateLift(day.id, lift.id, { distanceMiles: e.target.value ? Number(e.target.value) : undefined })} />
                                </div>
                              ) : (
                                <div className="grid gap-2 sm:grid-cols-[140px_1fr] sm:items-center">
                                  <label className="text-xs font-medium text-muted-foreground">Duration (min)</label>
                                  <Input type="number" min="0" placeholder="30" value={liftLog?.durationMinutes ?? ""} onChange={(e) => updateLift(day.id, lift.id, { durationMinutes: e.target.value ? Number(e.target.value) : undefined })} />
                                </div>
                              )}
                            </div>
                          ) : lift.type === "reps" ? (
                            <div className="grid gap-2 sm:grid-cols-[140px_1fr] sm:items-center">
                              <label className="text-xs font-medium text-muted-foreground">Reps (first set)</label>
                              <Input type="number" min="0" placeholder="10" value={liftLog?.reps ?? ""} onChange={(e) => updateLift(day.id, lift.id, { reps: e.target.value ? Number(e.target.value) : undefined })} />
                            </div>
                          ) : lift.type === "check" ? (
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-muted-foreground">Completed</span>
                              <Button type="button" variant={liftLog?.checked ? "default" : "outline"} size="sm" onClick={() => updateLift(day.id, lift.id, { checked: !liftLog?.checked })}>
                                {liftLog?.checked ? "Done" : "Mark done"}
                              </Button>
                            </div>
                          ) : (
                            <div className="space-y-3">
                              {lift.variantOptions && (
                                <div className="space-y-1.5">
                                  <label className="text-xs font-medium text-muted-foreground">{lift.variantLabel ?? "Variant"}</label>
                                  <Select value={liftLog?.variant} onValueChange={(value) => updateLift(day.id, lift.id, { variant: value })}>
                                    <SelectTrigger className="h-9"><SelectValue placeholder="Select" /></SelectTrigger>
                                    <SelectContent>{lift.variantOptions.map((opt) => <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>)}</SelectContent>
                                  </Select>
                                </div>
                              )}
                              <div className="grid gap-2 sm:grid-cols-[140px_1fr] sm:items-center">
                                <label className="text-xs font-medium text-muted-foreground">Load (lb)</label>
                                <Input type="number" min="0" placeholder="135" value={liftLog?.loadLbs ?? ""} onChange={(e) => updateLift(day.id, lift.id, { loadLbs: e.target.value ? Number(e.target.value) : undefined })} />
                              </div>
                            </div>
                          )}
                        </SelectorSheet>
                      </div>
                    )
                  })}
                  {day.dayType === "active_recovery" && (
                    <div className="border-t border-white/8 px-4 py-3">
                      <Button type="button" variant="ghost" size="sm" onClick={addRecoverySession} className="text-xs text-muted-foreground hover:text-foreground gap-1.5">
                        + Add session
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* Sticky action bar */}
              <StickyActionBar>
                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs text-muted-foreground">
                    {lastSaved[day.id]
                      ? <span className="text-emerald-400 flex items-center gap-1"><Check className="h-3 w-3" />Saved {lastSaved[day.id]}</span>
                      : isStarted ? <span className="text-cyan-400">Session in progress</span>
                      : "Unsaved changes"
                    }
                  </div>
                  <div className="flex items-center gap-2">
                    {isLogged && (
                      <Button type="button" variant="outline" size="sm" onClick={() => handleDeleteDay(day.id)} disabled={deletingDay === day.id || savingDay === day.id}>
                        {deletingDay === day.id ? "Removing..." : "Remove"}
                      </Button>
                    )}
                    <Button type="button" size="sm" onClick={() => handleSaveDay(day.id)} disabled={savingDay === day.id || deletingDay === day.id}>
                      {savingDay === day.id ? "Saving..." : isLogged ? "Update" : "Save session"}
                    </Button>
                  </div>
                </div>
              </StickyActionBar>
            </div>
          )
        })()
      ) : (
        /* ── Day list (no session selected) ──────────────────────────────── */
        <div className="space-y-2">
          {dayOrder.map((dayId) => {
            const day = dayLookup[dayId]
            if (!day) return null
            const isLogged = hasEntry[dayId]
            const isStarted = startedDayId === dayId && !isLogged
            const chip = getDayTypeChip(day.dayType)
            return (
              <button
                key={dayId}
                type="button"
                onClick={() => setExpandedDay(dayId)}
                className={cn(
                  "w-full flex items-center justify-between gap-3 rounded-2xl border px-4 py-4 text-left touch-manipulation transition-all",
                  isLogged
                    ? "border-[hsl(var(--magenta))]/40 bg-[hsl(var(--magenta))]/6 shadow-[0_0_16px_rgba(192,38,211,0.12)]"
                    : isStarted
                      ? "border-cyan-400/35 bg-cyan-500/6"
                      : "border-white/10 bg-black/60 hover:border-white/20 hover:bg-black/80 active:bg-white/5"
                )}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border", chip.className)}>
                    <chip.Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{day.name}</div>
                    {day.goal ? <div className="text-xs text-muted-foreground/60 truncate mt-0.5">{day.goal}</div> : null}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {isLogged && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                      <Check className="h-2.5 w-2.5" />Logged
                    </span>
                  )}
                  {isStarted && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-200">
                      <Clock3 className="h-2.5 w-2.5" />Started
                    </span>
                  )}
                  <ChevronRight className="h-4 w-4 text-muted-foreground/40" />
                </div>
              </button>
            )
          })}
          {hasLegacyWorkout && (
            <button
              type="button"
              onClick={() => setExpandedDay(LEGACY_WORKOUT_EVENT_ID)}
              className="w-full flex items-center justify-between gap-3 rounded-2xl border border-[hsl(var(--magenta))]/35 bg-[hsl(var(--magenta))]/6 px-4 py-4 text-left touch-manipulation"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[hsl(var(--magenta))]/40 bg-[hsl(var(--magenta))]/15">
                  <Clock3 className="h-4 w-4 text-[hsl(var(--magenta))]" />
                </div>
                <div className="text-sm font-semibold">Legacy workout</div>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground/40" />
            </button>
          )}
        </div>
      )}

      <CalendarModal
        isOpen={isCalendarOpen}
        onClose={() => setIsCalendarOpen(false)}
        onDateSelect={(date) => setSelectedDate(clampWorkoutDate(formatDateForDB(date), maxWorkoutDate))}
        selectedDate={dateStringToDate(selectedDate)}
        mode="workouts"
      />
    </div>
  )
}

function PlateSelector({
  plates,
  onChange,
}: {
  plates: NonNullable<LiftLog["plates"]>
  onChange: (next: NonNullable<LiftLog["plates"]>) => void
}) {
  const updatePlate = (weight: number, delta: number) => {
    const current = plates[weight] || 0
    const nextCount = Math.max(0, current + delta)
    const nextPlates = { ...plates }
    if (nextCount === 0) {
      delete nextPlates[weight]
    } else {
      nextPlates[weight] = nextCount
    }
    onChange(nextPlates)
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Plates per side</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {PLATE_OPTIONS.map((plate) => (
          <div
            key={plate}
            className="flex items-center justify-between gap-2 rounded-md border border-border/60 px-3 py-2"
          >
            <span className="text-sm font-medium">{plate} lb</span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => updatePlate(plate, -1)}
                className="h-8 w-8"
              >
                -
              </Button>
              <span className="text-sm font-semibold w-6 text-center">
                {plates[plate] || 0}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => updatePlate(plate, 1)}
                className="h-8 w-8"
              >
                +
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function DumbbellSelector({
  values,
  onChange,
}: {
  values: NonNullable<LiftLog["dumbbellLbs"]>
  onChange: (next: NonNullable<LiftLog["dumbbellLbs"]>) => void
}) {
  const updateSide = (side: "left" | "right", delta: number) => {
    const current = values[side] || 0
    const nextValue = Math.max(0, current + delta)
    onChange({ ...values, [side]: nextValue })
  }

  const setSide = (side: "left" | "right", value: string) => {
    const numeric = value === "" ? undefined : Number(value)
    onChange({ ...values, [side]: numeric })
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">Dumbbell weight per side</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {(["left", "right"] as const).map((side) => (
          <div
            key={side}
            className="flex items-center justify-between gap-2 rounded-md border border-border/60 px-3 py-2"
          >
            <span className="text-sm font-medium capitalize">{side}</span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => updateSide(side, -2.5)}
                className="h-8 w-8"
              >
                -
              </Button>
              <Input
                type="number"
                min="0"
                step="2.5"
                value={values[side] ?? ""}
                onChange={(e) => setSide(side, e.target.value)}
                className="h-8 w-20"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => updateSide(side, 2.5)}
                className="h-8 w-8"
              >
                +
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
