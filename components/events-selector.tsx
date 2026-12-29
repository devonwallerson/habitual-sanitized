"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { ArrowRight, Check, Search } from "lucide-react"
import { useRouter } from "next/navigation"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useConfig } from "@/components/config-provider"
import { useUserSettings } from "@/components/user-settings-provider"
import { iconMap } from "@/lib/config/icons"
import type { EventConfigItem } from "@/lib/config/types"
import { SelectorShell } from "@/components/selector-shell"
import { GymPicker } from "@/components/gym-picker"
import { LocationPicker } from "@/components/location-picker"
import { getAirports, getPlaces, type AirportRow, type PlaceRow } from "@/app/actions/places"
import { getWeedBrands, getWeedStrains } from "@/app/actions/weed"
import type { DailySymptomDefinition } from "@/lib/daily-settings"
import {
  DAILY_BODY_STATE_SEVERITY_OPTIONS,
  DAILY_BODY_STATE_TIMING_OPTIONS,
  DAILY_BODY_STATE_TRIGGER_OPTIONS,
  getBodySeverityLabel,
  getBodyTimingLabel,
  getBodyTriggerLabel,
  type DailyBodyStateEntry,
  type DailyBodyStateSeverity,
} from "@/lib/daily-reflection"
import {
  WEED_USAGE_METHODS,
  getWeedMethodLabel,
  normalizeWeedMethod,
  type WeedBrand,
  type WeedStrain,
  type WeedUsageEntry,
  type WeedUsageMethod,
  type WeedUsageValue,
} from "@/lib/weed"

export type UsageLevel = "high" | "medium" | "low" | "wake_and_bake"
export type IntensityLevel = "high" | "medium" | "low"
export type WorkoutType = "upper" | "lower"
export type LibidoLevel = "high" | "medium" | "low"
export type WorkoutQuality = "good" | "mid" | "bad"
export type DistanceRange = "0_1" | "1_2" | "2_5" | "5_plus"
export type FlightLeg = { from: string | null; to: string | null }
export type FlightDrilldownValue = { legs: FlightLeg[] }
export type RoadTripDrilldownValue = {
  start: string | null
  end: string | null
  stops: Array<string | null>
  durationHours?: number | null
}
export type LodgingDrilldownValue = {
  placeId: string | null
  startDate?: string | null
  endDate?: string | null
}
export type SwimDrilldownValue = {
  intensity: IntensityLevel | null
  laps?: number | null
}
export type SaunaDrilldownValue = {
  intensity: IntensityLevel | null
  durationMinutes?: number | null
  placeId?: string | null
}
export type DurationDrilldownValue = {
  minutes: number | null
}

export type DrilldownValue =
  | UsageLevel
  | IntensityLevel
  | WorkoutType
  | LibidoLevel
  | WorkoutQuality
  | DistanceRange
  | FlightDrilldownValue
  | RoadTripDrilldownValue
  | LodgingDrilldownValue
  | SwimDrilldownValue
  | SaunaDrilldownValue
  | DurationDrilldownValue
  | WeedUsageValue

export type DrilldownType =
  | "usage"
  | "weed_usage"
  | "intensity"
  | "workout_type"
  | "libido"
  | "workout_quality"
  | "distance"
  | "flight"
  | "road_trip"
  | "lodging"
  | "swim"
  | "sauna"
  | "duration"

export interface EventWithUsage {
  id: string
  gymId?: string | null
  drilldown?: {
    type: DrilldownType
    value: DrilldownValue
  }
}

export interface Event {
  id: string
  name: string
  category: "habit" | "vice" | "health" | "social" | "travel" | "physical_activity"
  icon: React.ComponentType<{ className?: string }>
  drilldownType?: DrilldownType
  visibility?: "always" | "vice_only"
}

const LEGACY_WORKOUT_EVENT_ID = "legacy_workout"

const EVENT_CATEGORIES = [
  { id: "all", label: "All", color: "bg-white/10 text-muted-foreground" },
  { id: "physical_activity", label: "Physical Activity", color: "bg-cyan-500/20 text-cyan-700 dark:text-cyan-400" },
  { id: "habit", label: "Habits", color: "bg-green-500/20 text-green-700 dark:text-green-400" },
  { id: "vice", label: "Vices", color: "bg-red-500/20 text-red-700 dark:text-red-400" },
  { id: "health", label: "Health & Wellness", color: "bg-blue-500/20 text-blue-700 dark:text-blue-400" },
  { id: "symptoms", label: "Symptoms", color: "bg-[hsl(var(--magenta))]/15 text-[hsl(var(--magenta))]" },
  { id: "travel", label: "Travel", color: "bg-sky-500/20 text-sky-700 dark:text-sky-400" },
  { id: "social", label: "Social", color: "bg-purple-500/20 text-purple-700 dark:text-purple-400" },
] as const

const SYMPTOM_CATEGORY_LABELS: Record<string, string> = {
  general: "General",
  gi: "GI",
  neuro: "Neuro",
  respiratory: "Respiratory",
  musculoskeletal: "Musculoskeletal",
  travel_environment: "Travel / environment",
}

const getPreferredCategoryId = (
  categories: Array<{ id: string }>
) => {
  if (categories.some((category) => category.id === "physical_activity")) {
    return "physical_activity"
  }
  const firstNonAll = categories.find((category) => category.id !== "all")
  return firstNonAll?.id ?? categories[0]?.id ?? "all"
}

const mapEventConfig = (event: EventConfigItem): Event => ({
  ...event,
  icon: iconMap[event.icon as keyof typeof iconMap] ?? iconMap.Sparkles,
})

interface EventsSelectorProps {
  selectedEvents: EventWithUsage[]
  selectedSymptoms?: DailyBodyStateEntry[]
  onSelectionChange: (selected: EventWithUsage[]) => void
  onSymptomsChange?: (selected: DailyBodyStateEntry[]) => void
  onClose: () => void
  isOpen: boolean
  activeDate?: string
  allowedEventIds?: string[]
  allowedCategories?: Event["category"][]
  hideAllCategory?: boolean
  manageTrainingEvents?: boolean
  manageTravelEvents?: boolean
  includeManagedEvents?: boolean
  trainingManagedEventIds?: string[]
  trainingRouteParams?: Record<string, string>
  title?: string
  subtitle?: string
  symptomDefinitions?: DailySymptomDefinition[]
  onApplyLodgingRange?: (
    eventId: string,
    value: LodgingDrilldownValue,
    previousRange?: { startDate: string; endDate: string } | null
  ) => Promise<void> | void
  onClearLodgingRange?: (
    eventId: string,
    previousRange: { startDate: string; endDate: string }
  ) => Promise<void> | void
  locationPickerVariant?: "default" | "daily" | "fitness" | "travel"
}

export function EventsSelector({
  selectedEvents,
  selectedSymptoms,
  onSelectionChange,
  onSymptomsChange,
  onClose,
  isOpen,
  activeDate,
  allowedEventIds,
  allowedCategories,
  hideAllCategory,
  manageTrainingEvents,
  manageTravelEvents,
  includeManagedEvents,
  trainingManagedEventIds,
  trainingRouteParams,
  title,
  subtitle,
  symptomDefinitions,
  onApplyLodgingRange,
  onClearLodgingRange,
  locationPickerVariant = "default",
}: EventsSelectorProps) {
  const router = useRouter()
  const { events } = useConfig()
  const { viceModeEnabled } = useUserSettings()
  const [activeCategory, setActiveCategory] = useState<string>("physical_activity")
  const [searchTerm, setSearchTerm] = useState("")
  const [airports, setAirports] = useState<AirportRow[]>([])
  const [isAirportsLoading, setIsAirportsLoading] = useState(false)
  const [places, setPlaces] = useState<PlaceRow[]>([])
  const [isPlacesLoading, setIsPlacesLoading] = useState(false)
  const [weedStrains, setWeedStrains] = useState<WeedStrain[]>([])
  const [weedBrands, setWeedBrands] = useState<WeedBrand[]>([])
  const [isWeedLoading, setIsWeedLoading] = useState(false)
  const [saunaDurationDraftByEvent, setSaunaDurationDraftByEvent] = useState<Record<string, string>>({})
  const [applyingRangeId, setApplyingRangeId] = useState<string | null>(null)
  const [resettingRangeId, setResettingRangeId] = useState<string | null>(null)
  const [lodgingAppliedSignatures, setLodgingAppliedSignatures] = useState<Record<string, string>>({})
  const autoApplyLockRef = useRef(false)
  const prevSelectedEventsRef = useRef<EventWithUsage[]>([])

  const TRAINING_WORKOUT_EVENT_IDS = new Set(["upper_a", "lower_a", "upper_b", "lower_b"])
  const TRAINING_RECOVERY_EVENT_IDS = new Set(["walking", "running", "swimming", "basketball"])
  const TRAINING_MANAGED_EVENT_IDS = useMemo(
    () => new Set(trainingManagedEventIds ?? ["sauna", "hot_tub", "steam_room", "rest_day"]),
    [trainingManagedEventIds]
  )
  const manageTraining = manageTrainingEvents ?? true
  const manageTravel = manageTravelEvents ?? false
  const showManagedEvents = includeManagedEvents ?? false
  const symptomEntries = selectedSymptoms ?? []
  const activeSymptomDefinitions = useMemo(
    () =>
      (symptomDefinitions ?? [])
        .filter((definition) => definition.active)
        .sort((left, right) => left.sortOrder - right.sortOrder || left.label.localeCompare(right.label)),
    [symptomDefinitions]
  )
  const hasSymptomsSection = Boolean(onSymptomsChange && activeSymptomDefinitions.length > 0)
  const allowedCategorySet = useMemo(
    () => (allowedCategories && allowedCategories.length > 0 ? new Set(allowedCategories) : null),
    [allowedCategories]
  )
  const getManagedTarget = (event: Event): "training" | "travel" | null => {
    if (manageTraining && (event.category === "physical_activity" || TRAINING_MANAGED_EVENT_IDS.has(event.id))) {
      return "training"
    }
    if (manageTravel && event.category === "travel") {
      return "travel"
    }
    return null
  }
  const getTrainingFocusParam = (eventId: string) => {
    if (TRAINING_WORKOUT_EVENT_IDS.has(eventId)) return eventId
    if (eventId === "rest_day") return "rest"
    if (TRAINING_RECOVERY_EVENT_IDS.has(eventId)) return "active_recovery"
    if (TRAINING_MANAGED_EVENT_IDS.has(eventId)) {
      const hasRest = selectedEvents.some((event) => event.id === "rest_day")
      return hasRest ? "rest" : "active_recovery"
    }
    return null
  }
  const buildTrainingQuery = (focus: string | null) => {
    const params = new URLSearchParams()
    if (activeDate) params.set("date", activeDate)
    if (focus) params.set("focus", focus)
    if (trainingRouteParams) {
      Object.entries(trainingRouteParams).forEach(([key, value]) => {
        if (value) params.set(key, value)
      })
    }
    const query = params.toString()
    return query ? `?${query}` : ""
  }

  useEffect(() => {
    if (!onApplyLodgingRange) return
    if (!isOpen) return
    if (autoApplyLockRef.current) return

    const pending = selectedEvents
      .map((event) => {
        if (event.drilldown?.type !== "lodging") return null
        const value = event.drilldown.value as LodgingDrilldownValue
        if (!value?.placeId || !value?.startDate || !value?.endDate) return null
        const signature = `${value.placeId}|${value.startDate}|${value.endDate}`
        if (lodgingAppliedSignatures[event.id] === signature) return null
        const previousRange = getRangeFromSignature(lodgingAppliedSignatures[event.id])
        return { eventId: event.id, value, signature, previousRange }
      })
      .filter(
        (item): item is { eventId: string; value: LodgingDrilldownValue; signature: string; previousRange: { startDate: string; endDate: string } | null } =>
          Boolean(item)
      )

    if (pending.length === 0) return

    autoApplyLockRef.current = true
    void (async () => {
      try {
        for (const item of pending) {
          setApplyingRangeId(item.eventId)
          await onApplyLodgingRange(item.eventId, item.value, item.previousRange)
          setAppliedSignature(item.eventId, item.signature)
        }
      } finally {
        setApplyingRangeId(null)
        autoApplyLockRef.current = false
      }
    })()
  }, [isOpen, lodgingAppliedSignatures, onApplyLodgingRange, selectedEvents])

  useEffect(() => {
    const previous = prevSelectedEventsRef.current
    prevSelectedEventsRef.current = selectedEvents
    if (!onClearLodgingRange) return

    const nextIds = new Set(selectedEvents.map((event) => event.id))
    const removed = previous.filter(
      (event) => event.drilldown?.type === "lodging" && !nextIds.has(event.id)
    )

    removed.forEach((event) => {
      const signature = lodgingAppliedSignatures[event.id]
      const previousRange =
        getRangeFromSignature(signature) ??
        getRangeFromLodgingValue(event.drilldown?.value as LodgingDrilldownValue)
      if (!previousRange) return
      void onClearLodgingRange(event.id, previousRange)
      clearAppliedSignature(event.id)
    })

    selectedEvents.forEach((event) => {
      if (event.drilldown?.type !== "lodging") return
      const value = event.drilldown.value as LodgingDrilldownValue
      const hasRange = Boolean(value?.placeId && value?.startDate && value?.endDate)
      const signature = lodgingAppliedSignatures[event.id]
      if (hasRange || !signature) return
      const previousRange = getRangeFromSignature(signature)
      if (!previousRange) return
      void onClearLodgingRange(event.id, previousRange)
      clearAppliedSignature(event.id)
    })
  }, [lodgingAppliedSignatures, onClearLodgingRange, selectedEvents])

  useEffect(() => {
    const next: Record<string, string> = {}
    selectedEvents.forEach((event) => {
      if (event.drilldown?.type !== "sauna" || typeof event.drilldown.value !== "object") return
      const value = event.drilldown.value as SaunaDrilldownValue
      next[event.id] = typeof value.durationMinutes === "number" ? String(value.durationMinutes) : ""
    })
    setSaunaDurationDraftByEvent(next)
  }, [selectedEvents])

  const allEvents = useMemo(() => {
    const mapped = events.map(mapEventConfig)
    const visible = viceModeEnabled ? mapped : mapped.filter((event) => event.visibility !== "vice_only")
    const categoryFiltered = allowedCategorySet
      ? visible.filter((event) => allowedCategorySet.has(event.category))
      : visible
    if (!allowedEventIds || allowedEventIds.length === 0) {
      return categoryFiltered
    }
    const allowSet = new Set(allowedEventIds)
    return categoryFiltered.filter((event) => allowSet.has(event.id))
  }, [allowedCategorySet, allowedEventIds, events, viceModeEnabled])

  const selectedDrilldownTypes = useMemo(() => {
    const eventTypeMap = new Map(allEvents.map((event) => [event.id, event.drilldownType ?? null]))
    const types = new Set<DrilldownType>()
    selectedEvents.forEach((entry) => {
      const configuredType = eventTypeMap.get(entry.id)
      if (configuredType) {
        types.add(configuredType)
      } else if (entry.drilldown?.type) {
        types.add(entry.drilldown.type)
      }
    })
    return types
  }, [allEvents, selectedEvents])

  const shouldLoadAirports = isOpen && selectedDrilldownTypes.has("flight")
  const shouldLoadPlaces =
    isOpen && (selectedDrilldownTypes.has("road_trip") || selectedDrilldownTypes.has("lodging"))

  const filteredEvents = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase()
    const selectedIds = new Set(selectedEvents.map((event) => event.id))
    const categoryFiltered =
      activeCategory === "all"
        ? allEvents.filter((event) => event.category !== "vice")
        : allEvents.filter((event) => event.category === activeCategory)
    return categoryFiltered
      .filter((event) => {
        const isTrainingManaged =
          manageTraining &&
          (event.category === "physical_activity" || TRAINING_MANAGED_EVENT_IDS.has(event.id))
        if (isTrainingManaged && !showManagedEvents && !selectedIds.has(event.id)) {
          return false
        }
        return normalizedSearch ? event.name.toLowerCase().includes(normalizedSearch) : true
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [activeCategory, allEvents, manageTraining, searchTerm, selectedEvents, showManagedEvents, TRAINING_MANAGED_EVENT_IDS])

  const filteredSymptomGroups = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase()
    const filtered = activeSymptomDefinitions.filter((definition) =>
      normalizedSearch ? definition.label.toLowerCase().includes(normalizedSearch) : true
    )
    const grouped = new Map<string, DailySymptomDefinition[]>()
    filtered.forEach((definition) => {
      const bucket = grouped.get(definition.category) ?? []
      bucket.push(definition)
      grouped.set(definition.category, bucket)
    })
    return Array.from(grouped.entries())
  }, [activeSymptomDefinitions, searchTerm])

  const visibleCategories = useMemo(() => {
    const availableCategories = new Set(allEvents.map((event) => event.category))
    const base = viceModeEnabled ? EVENT_CATEGORIES : EVENT_CATEGORIES.filter((category) => category.id !== "vice")
    return base.filter((category) => {
      if (category.id === "all") {
        return !hideAllCategory
      }
      if (category.id === "symptoms") {
        return hasSymptomsSection
      }
      if (allowedCategorySet && !allowedCategorySet.has(category.id)) return false
      return availableCategories.has(category.id)
    })
  }, [allEvents, allowedCategorySet, hasSymptomsSection, hideAllCategory, viceModeEnabled])

  useEffect(() => {
    if (!viceModeEnabled && activeCategory === "vice") {
      setActiveCategory(getPreferredCategoryId(visibleCategories))
    }
  }, [activeCategory, viceModeEnabled, visibleCategories])

  useEffect(() => {
    if (activeCategory === "all" && hideAllCategory) {
      setActiveCategory(getPreferredCategoryId(visibleCategories))
      return
    }
    if (!visibleCategories.some((category) => category.id === activeCategory)) {
      setActiveCategory(getPreferredCategoryId(visibleCategories))
    }
  }, [activeCategory, hideAllCategory, visibleCategories])

  useEffect(() => {
    if (!isOpen) return
    if (activeCategory !== "all") return
    setActiveCategory(getPreferredCategoryId(visibleCategories))
  }, [activeCategory, isOpen, visibleCategories])

  useEffect(() => {
    if (!shouldLoadAirports) return
    let active = true
    const loadAirports = async () => {
      setIsAirportsLoading(true)
      try {
        const data = await getAirports()
        if (active) setAirports(data)
      } catch (error) {
        console.error("Failed to load airports:", error)
      } finally {
        if (active) setIsAirportsLoading(false)
      }
    }
    loadAirports()
    return () => {
      active = false
    }
  }, [shouldLoadAirports])

  useEffect(() => {
    if (typeof window === "undefined") return
    const stored = window.localStorage.getItem("lodgingAppliedSignatures")
    if (!stored) return
    try {
      const parsed = JSON.parse(stored) as Record<string, string>
      setLodgingAppliedSignatures(parsed)
    } catch (error) {
      console.error("Failed to parse lodging applied cache:", error)
    }
  }, [])

  useEffect(() => {
    if (!shouldLoadPlaces) return
    let active = true
    const loadPlaces = async () => {
      setIsPlacesLoading(true)
      try {
        const data = await getPlaces()
        if (active) setPlaces(data)
      } catch (error) {
        console.error("Failed to load places:", error)
      } finally {
        if (active) setIsPlacesLoading(false)
      }
    }
    loadPlaces()
    return () => {
      active = false
    }
  }, [shouldLoadPlaces])

  useEffect(() => {
    if (!isOpen) return
    if (!selectedEvents.some((event) => event.id === "weed")) return
    if (weedStrains.length > 0) return
    let active = true
    const loadWeedData = async () => {
      setIsWeedLoading(true)
      try {
        const [strainData, brandData] = await Promise.all([getWeedStrains(), getWeedBrands()])
        if (!active) return
        setWeedStrains(strainData)
        setWeedBrands(brandData)
      } catch (error) {
        console.error("Failed to load weed strains:", error)
      } finally {
        if (active) setIsWeedLoading(false)
      }
    }
    loadWeedData()
    return () => {
      active = false
    }
  }, [isOpen, selectedEvents, weedStrains.length])

  const airportMap = useMemo(() => {
    const map = new Map<string, AirportRow>()
    airports.forEach((airport) => map.set(airport.id, airport))
    return map
  }, [airports])

  const placeMap = useMemo(() => {
    const map = new Map<string, PlaceRow>()
    places.forEach((place) => map.set(place.id, place))
    return map
  }, [places])

  const weedBrandMap = useMemo(() => {
    const map = new Map<string, WeedBrand>()
    weedBrands.forEach((brand) => map.set(brand.id, brand))
    return map
  }, [weedBrands])

  const getAirportLabel = (airport: AirportRow) => {
    if (airport.airport_code) {
      return `${airport.airport_code} — ${airport.name}`
    }
    return airport.name
  }

  const getAirportShortLabel = (airportId: string | null | undefined) => {
    if (!airportId) return null
    const airport = airportMap.get(airportId)
    if (!airport) return null
    return airport.airport_code || airport.name
  }

  const weedMethodLabels = useMemo(
    () => new Map<WeedUsageMethod, string>(WEED_USAGE_METHODS.map((method) => [method.value, method.label])),
    []
  )

  const normalizeWeedMethods = (
    methods: Array<string | WeedUsageMethod> | null | undefined
  ): WeedUsageMethod[] => {
    return (methods ?? [])
      .map((method) => normalizeWeedMethod(method as WeedUsageMethod))
      .filter((method) => weedMethodLabels.has(method as WeedUsageMethod))
  }

  const getWeedStrainLabel = (strainId: string | null) => {
    if (!strainId) return "Select strain"
    const strain = weedStrains.find((entry) => entry.id === strainId)
    if (!strain) return "Unknown strain"
    const brand = strain.brandId ? weedBrandMap.get(strain.brandId) ?? null : null
    return brand ? `${brand.name} — ${strain.name}` : strain.name
  }

  const formatShortDate = (value: string | null | undefined) => {
    if (!value) return null
    const parsed = new Date(`${value}T00:00:00`)
    if (Number.isNaN(parsed.getTime())) return value
    return parsed.toLocaleDateString(undefined, { month: "short", day: "numeric" })
  }

  const getRangeDays = (start?: string | null, end?: string | null) => {
    if (!start || !end) return null
    const startDate = new Date(`${start}T00:00:00`)
    const endDate = new Date(`${end}T00:00:00`)
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return null
    const diffMs = Math.abs(endDate.getTime() - startDate.getTime())
    return Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1
  }

  const setAppliedSignature = (eventId: string, signature: string) => {
    setLodgingAppliedSignatures((prev) => {
      const next = { ...prev, [eventId]: signature }
      if (typeof window !== "undefined") {
        window.localStorage.setItem("lodgingAppliedSignatures", JSON.stringify(next))
      }
      return next
    })
  }

  const clearAppliedSignature = (eventId: string) => {
    setLodgingAppliedSignatures((prev) => {
      if (!prev[eventId]) return prev
      const next = { ...prev }
      delete next[eventId]
      if (typeof window !== "undefined") {
        window.localStorage.setItem("lodgingAppliedSignatures", JSON.stringify(next))
      }
      return next
    })
  }

  const getRangeFromSignature = (signature: string | null | undefined) => {
    if (!signature) return null
    const parts = signature.split("|")
    if (parts.length < 3) return null
    const startDate = parts[1]
    const endDate = parts[2]
    if (!startDate || !endDate) return null
    return { startDate, endDate }
  }

  const getRangeFromLodgingValue = (value?: LodgingDrilldownValue | null) => {
    if (!value?.startDate || !value?.endDate) return null
    return { startDate: value.startDate, endDate: value.endDate }
  }

  const getCityLabel = (city: PlaceRow) => {
    if (city.place_type !== "city") return city.name
    let cursor: PlaceRow | undefined = city
    let stateName: string | null = null
    while (cursor?.parent_id) {
      const parent = placeMap.get(cursor.parent_id)
      if (!parent) break
      if (parent.place_type === "state") {
        stateName = parent.name
        break
      }
      cursor = parent
    }
    return stateName ? `${city.name}, ${stateName}` : city.name
  }

  const getCityLabelFromPlaceId = (placeId: string | null | undefined) => {
    if (!placeId) return null
    const place = placeMap.get(placeId)
    if (!place) return null
    if (place.place_type === "city") return getCityLabel(place)
    let cursor: PlaceRow | undefined = place
    let city: PlaceRow | undefined
    while (cursor?.parent_id) {
      const parent = placeMap.get(cursor.parent_id)
      if (!parent) break
      if (parent.place_type === "city") {
        city = parent
        break
      }
      cursor = parent
    }
    const cityLabel = city ? getCityLabel(city) : null
    if (cityLabel && place.place_type !== "state") {
      return `${place.name}, ${cityLabel}`
    }
    return cityLabel ?? place.name
  }

  const getPlaceNameFromId = (placeId: string | null | undefined) => {
    if (!placeId) return null
    return placeMap.get(placeId)?.name ?? null
  }

  const isSymptomSelected = (symptomId: string) => symptomEntries.some((entry) => entry.id === symptomId)

  const getSymptomEntry = (symptomId: string) =>
    symptomEntries.find((entry) => entry.id === symptomId) ?? null

  const toggleSymptom = (symptomId: string) => {
    if (!onSymptomsChange) return
    if (isSymptomSelected(symptomId)) {
      onSymptomsChange(symptomEntries.filter((entry) => entry.id !== symptomId))
      return
    }
    onSymptomsChange([...symptomEntries, { id: symptomId }])
  }

  const removeSymptom = (symptomId: string) => {
    if (!onSymptomsChange) return
    onSymptomsChange(symptomEntries.filter((entry) => entry.id !== symptomId))
  }

  const updateSymptomEntry = (symptomId: string, patch: Partial<DailyBodyStateEntry>) => {
    if (!onSymptomsChange) return
    const existingIndex = symptomEntries.findIndex((entry) => entry.id === symptomId)
    if (existingIndex >= 0) {
      const next = [...symptomEntries]
      next[existingIndex] = { ...next[existingIndex], ...patch }
      onSymptomsChange(next)
      return
    }
    onSymptomsChange([...symptomEntries, { id: symptomId, ...patch }])
  }

  const isEventSelected = (eventId: string) => {
    return selectedEvents.some(e => e.id === eventId)
  }

  const getEventDrilldown = (eventId: string) => {
    return selectedEvents.find(e => e.id === eventId)?.drilldown
  }

  const getEventGymId = (eventId: string) => {
    return selectedEvents.find(e => e.id === eventId)?.gymId ?? null
  }

  const handleEventClick = (event: Event) => {
    const managedTarget = getManagedTarget(event)
    if (managedTarget) {
      if (managedTarget === "training") {
        const focus = getTrainingFocusParam(event.id)
        router.push(`/workouts${buildTrainingQuery(focus)}`)
      } else {
        const dateParam = activeDate ? `?date=${activeDate}` : ""
        router.push(`/travel${dateParam}`)
      }
      onClose()
      return
    }

    const isSelected = isEventSelected(event.id)

    if (isSelected) {
      onSelectionChange(selectedEvents.filter(e => e.id !== event.id))
      return
    }

    onSelectionChange([...selectedEvents, { id: event.id }])
  }

  const handleDrilldownSelect = (eventId: string, drilldownType: DrilldownType, value: DrilldownValue) => {
    const existingIndex = selectedEvents.findIndex(e => e.id === eventId)
    
    if (existingIndex >= 0) {
      // Update existing - preserve quality for workouts
      const updated = [...selectedEvents]
      updated[existingIndex] = {
        ...updated[existingIndex],
        id: eventId,
        drilldown: {
          type: drilldownType,
          value,
        },
      }
      onSelectionChange(updated)
    } else {
      // Add new
      onSelectionChange([
        ...selectedEvents,
        {
          id: eventId,
          drilldown: {
            type: drilldownType,
            value,
          },
        },
      ])
    }
  }

  const handleGymSelect = (eventId: string, gymId: string | null) => {
    const existingIndex = selectedEvents.findIndex(e => e.id === eventId)

    if (existingIndex >= 0) {
      const updated = [...selectedEvents]
      updated[existingIndex] = {
        ...updated[existingIndex],
        id: eventId,
        gymId,
      }
      onSelectionChange(updated)
    } else {
      onSelectionChange([...selectedEvents, { id: eventId, gymId }])
    }
  }

  const getDrilldownColor = (value: DrilldownValue, type: DrilldownType) => {
    if (type === "weed_usage") {
      const usageLevel = (value as WeedUsageValue)?.usageLevel
      if (usageLevel) return getDrilldownColor(usageLevel, "usage")
      return "bg-white/10"
    }
    if (type === "usage" || type === "libido" || type === "intensity") {
      switch (value) {
        case "low": return "bg-yellow-500"
        case "medium": return "bg-orange-500"
        case "high": return "bg-red-500"
        case "wake_and_bake": return "bg-red-700"
      }
    } else if (type === "workout_type") {
      switch (value) {
        case "upper": return "bg-blue-500"
        case "lower": return "bg-purple-500"
      }
    } else if (type === "workout_quality") {
      switch (value) {
        case "good": return "bg-green-500"
        case "mid": return "bg-yellow-500"
        case "bad": return "bg-red-500"
      }
    } else if (type === "distance") {
      switch (value) {
        case "0_1": return "bg-sky-400"
        case "1_2": return "bg-sky-500"
        case "2_5": return "bg-sky-600"
        case "5_plus": return "bg-sky-700"
      }
    } else if (type === "swim") {
      const intensity = (value as SwimDrilldownValue)?.intensity ?? null
      if (!intensity) return "bg-white/20"
      switch (intensity) {
        case "low": return "bg-emerald-400"
        case "medium": return "bg-emerald-500"
        case "high": return "bg-emerald-600"
      }
    } else if (type === "duration") {
      return "bg-white/20"
    } else if (type === "lodging") {
      return "bg-sky-500"
    } else if (type === "flight" || type === "road_trip") {
      return "bg-white/40"
    }
    return "bg-white/10"
  }

  const renderGymSelector = (event: Event) => {
    const showGym = event.id === LEGACY_WORKOUT_EVENT_ID || event.drilldownType === "lodging"
    if (!showGym) return null
    const isSelected = isEventSelected(event.id)
    if (!isSelected) return null
    const gymId = getEventGymId(event.id)
    const label = event.id === LEGACY_WORKOUT_EVENT_ID ? "Gym" : "Lodging gym"

    return (
      <div className="mt-3 border-t border-white/10 px-4 pb-4 pt-3 w-full space-y-2">
        <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{label}</div>
        <GymPicker
          value={gymId}
          onChange={(nextGym) => handleGymSelect(event.id, nextGym)}
          variant="fitness"
          presentation="inline"
        />
      </div>
    )
  }

  const renderSymptomDetails = (definition: DailySymptomDefinition) => {
    const entry = getSymptomEntry(definition.id)
    if (!entry) return null

    return (
      <div className="mt-3 w-full space-y-4 border-t border-white/10 px-4 pb-4 pt-3">
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">Symptom details</p>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              removeSymptom(definition.id)
            }}
            className="rounded-full border border-white/10 bg-black/70 px-2 py-0.5 text-[10px] uppercase tracking-[0.2em] text-muted-foreground hover:border-white/20"
          >
            Clear
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Select
            value={entry.severity ?? "__none__"}
            onValueChange={(next) =>
              updateSymptomEntry(definition.id, {
                severity: next === "__none__" ? undefined : (next as DailyBodyStateSeverity),
              })
            }
          >
            <SelectTrigger className="border-white/10 bg-black/70">
              <SelectValue placeholder="Severity" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">No severity</SelectItem>
              {DAILY_BODY_STATE_SEVERITY_OPTIONS.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={entry.trigger ?? "__none__"}
            onValueChange={(next) => updateSymptomEntry(definition.id, { trigger: next === "__none__" ? null : next })}
          >
            <SelectTrigger className="border-white/10 bg-black/70">
              <SelectValue placeholder="Trigger" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">No trigger</SelectItem>
              {DAILY_BODY_STATE_TRIGGER_OPTIONS.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={entry.timing ?? "__none__"}
            onValueChange={(next) => updateSymptomEntry(definition.id, { timing: next === "__none__" ? null : next })}
          >
            <SelectTrigger className="border-white/10 bg-black/70">
              <SelectValue placeholder="Timing" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">No timing</SelectItem>
              {DAILY_BODY_STATE_TIMING_OPTIONS.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Input
          value={entry.note ?? ""}
          onChange={(event) => updateSymptomEntry(definition.id, { note: event.target.value || null })}
          placeholder={`Optional note about ${definition.label.toLowerCase()}`}
          className="border-white/10 bg-black/70"
        />
      </div>
    )
  }

  const renderDrilldownSelector = (event: Event) => {
    const currentDrilldown = getEventDrilldown(event.id)
    const isSelected = isEventSelected(event.id)
    if (!isSelected || !event.drilldownType) return null

    if (event.drilldownType === "road_trip") {
      const tripValue =
        currentDrilldown?.type === "road_trip" && typeof currentDrilldown.value === "object"
          ? (currentDrilldown.value as RoadTripDrilldownValue)
          : { start: null, end: null, stops: [], durationHours: null }
      const stopLabels = (tripValue.stops ?? [])
        .map((stop) => (stop ? getCityLabelFromPlaceId(stop) : null))
        .filter((label): label is string => Boolean(label))
      const routeLabels = [
        tripValue.start ? getCityLabelFromPlaceId(tripValue.start) : null,
        ...stopLabels,
        tripValue.end ? getCityLabelFromPlaceId(tripValue.end) : null,
      ].filter((label): label is string => Boolean(label))
      const stopCount = stopLabels.length
      const isRoundTrip = Boolean(tripValue.start && tripValue.end && tripValue.start === tripValue.end)
      const dateParam = activeDate ? `?date=${activeDate}&compose=road_trip` : "?compose=road_trip"

      return (
        <div className="mt-3 border-t border-white/10 px-4 pb-4 pt-3 w-full space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">Road trip route</p>
            <button
              onClick={(e) => {
                e.stopPropagation()
                onSelectionChange(selectedEvents.filter(e => e.id !== event.id))
              }}
              className="rounded-full border border-white/10 bg-black/70 px-2 py-0.5 text-[10px] uppercase tracking-[0.2em] text-muted-foreground hover:border-white/20"
            >
              Clear
            </button>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/60 px-3 py-3 text-xs text-muted-foreground space-y-2">
            {routeLabels.length === 0 ? (
              <div>Route details are managed in Travel.</div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {routeLabels.map((label, index) => (
                  <div key={`${label}-${index}`} className="flex items-center gap-2">
                    <span className="text-foreground">{label}</span>
                    {index < routeLabels.length - 1 && <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />}
                  </div>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <span>{stopCount} stop{stopCount === 1 ? "" : "s"}</span>
              {isRoundTrip ? <span>Round trip</span> : null}
              {typeof tripValue.durationHours === "number" ? <span>{tripValue.durationHours}h drive</span> : null}
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/60 px-3 py-3">
            <p className="text-xs text-muted-foreground">Open Travel to create or edit the route.</p>
            <Button
              type="button"
              size="sm"
              className="border border-[hsl(var(--magenta))]/35 bg-[hsl(var(--magenta))]/10 text-foreground"
              onClick={(e) => {
                e.stopPropagation()
                router.push(`/travel${dateParam}`)
                onClose()
              }}
            >
              Open Travel
            </Button>
          </div>
        </div>
      )
    }

    if (event.drilldownType === "flight") {
      const flightValue =
        currentDrilldown?.type === "flight" && typeof currentDrilldown.value === "object"
          ? (currentDrilldown.value as FlightDrilldownValue)
          : { legs: [{ from: null, to: null }] }
      const legs = flightValue.legs.length > 0 ? flightValue.legs : [{ from: null, to: null }]

      const updateLegs = (nextLegs: FlightLeg[]) => {
        handleDrilldownSelect(event.id, "flight", { legs: nextLegs })
      }

      const updateLeg = (index: number, field: "from" | "to", value: string | null) => {
        const nextLegs = legs.map((leg, legIndex) =>
          legIndex === index ? { ...leg, [field]: value } : leg
        )
        updateLegs(nextLegs)
      }

      const addLeg = () => {
        updateLegs([...legs, { from: null, to: null }])
      }

      const removeLeg = (index: number) => {
        const nextLegs = legs.filter((_, legIndex) => legIndex !== index)
        updateLegs(nextLegs.length > 0 ? nextLegs : [{ from: null, to: null }])
      }

      return (
        <div className="mt-3 border-t border-white/10 px-4 pb-4 pt-3 w-full space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">Flight legs</p>
            <button
              onClick={(e) => {
                e.stopPropagation()
                onSelectionChange(selectedEvents.filter(e => e.id !== event.id))
              }}
              className="rounded-full border border-white/10 bg-black/70 px-2 py-0.5 text-[10px] uppercase tracking-[0.2em] text-muted-foreground hover:border-white/20"
            >
              Clear
            </button>
          </div>

          {isAirportsLoading ? (
            <div className="text-xs text-muted-foreground">Loading airports...</div>
          ) : airports.length === 0 ? (
            <div className="rounded-lg border border-dashed border-white/10 px-3 py-2 text-xs text-muted-foreground">
              No airports yet. Add airports in Places to build flight legs.
            </div>
          ) : (
            <div className="space-y-3">
              {legs.map((leg, index) => (
                <div key={`${event.id}-leg-${index}`} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] items-center">
                  <Select
                    value={leg.from ?? ""}
                    onValueChange={(value) => updateLeg(index, "from", value || null)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="From airport" />
                    </SelectTrigger>
                    <SelectContent>
                      {airports.map((airport) => (
                        <SelectItem key={airport.id} value={airport.id}>
                          {getAirportLabel(airport)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={leg.to ?? ""}
                    onValueChange={(value) => updateLeg(index, "to", value || null)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="To airport" />
                    </SelectTrigger>
                    <SelectContent>
                      {airports.map((airport) => (
                        <SelectItem key={airport.id} value={airport.id}>
                          {getAirportLabel(airport)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full sm:w-auto"
                    onClick={(e) => {
                      e.stopPropagation()
                      removeLeg(index)
                    }}
                    disabled={legs.length === 1}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={(e) => {
                e.stopPropagation()
                addLeg()
              }}
              disabled={airports.length === 0}
            >
              Add leg
            </Button>
          </div>
        </div>
      )
    }

    if (event.drilldownType === "lodging") {
      const lodgingValue =
        currentDrilldown?.type === "lodging" && typeof currentDrilldown.value === "object"
          ? (currentDrilldown.value as LodgingDrilldownValue)
          : { placeId: null, startDate: null, endDate: null }

      const updateLodging = (next: Partial<LodgingDrilldownValue>) => {
        handleDrilldownSelect(event.id, "lodging", {
          placeId: next.placeId ?? lodgingValue.placeId ?? null,
          startDate: next.startDate ?? lodgingValue.startDate ?? null,
          endDate: next.endDate ?? lodgingValue.endDate ?? null,
        })
      }

      const isRangeValid =
        Boolean(lodgingValue.placeId && lodgingValue.startDate && lodgingValue.endDate)
      const isApplying = applyingRangeId === event.id
      const isResetting = resettingRangeId === event.id
      const signature = isRangeValid
        ? `${lodgingValue.placeId}|${lodgingValue.startDate}|${lodgingValue.endDate}`
        : null
      const appliedSignature = signature ? lodgingAppliedSignatures[event.id] : null
      const rangeDays = getRangeDays(lodgingValue.startDate, lodgingValue.endDate)
      const previousRange = getRangeFromSignature(lodgingAppliedSignatures[event.id])
      const canResetRange = Boolean(previousRange || getRangeFromLodgingValue(lodgingValue))

      const applyRange = async () => {
        if (!onApplyLodgingRange || !isRangeValid) return
        setApplyingRangeId(event.id)
        try {
          await onApplyLodgingRange(event.id, lodgingValue, previousRange)
          if (signature) setAppliedSignature(event.id, signature)
        } finally {
          setApplyingRangeId(null)
        }
      }

      const resetRange = async () => {
        const rangeToClear = previousRange ?? getRangeFromLodgingValue(lodgingValue)
        if (!rangeToClear) {
          updateLodging({ startDate: null, endDate: null })
          clearAppliedSignature(event.id)
          return
        }
        if (onClearLodgingRange) {
          setResettingRangeId(event.id)
          try {
            await onClearLodgingRange(event.id, rangeToClear)
          } finally {
            setResettingRangeId(null)
          }
        }
        clearAppliedSignature(event.id)
        updateLodging({ startDate: null, endDate: null })
      }

      return (
        <div className="mt-3 border-t border-white/10 px-4 pb-4 pt-3 w-full space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">Lodging details</p>
            <button
              onClick={(e) => {
                e.stopPropagation()
                onSelectionChange(selectedEvents.filter(e => e.id !== event.id))
              }}
              className="rounded-full border border-white/10 bg-black/70 px-2 py-0.5 text-[10px] uppercase tracking-[0.2em] text-muted-foreground hover:border-white/20"
            >
              Clear
            </button>
          </div>

          {isPlacesLoading ? (
            <div className="text-xs text-muted-foreground">Loading places...</div>
          ) : places.length === 0 ? (
            <div className="rounded-lg border border-dashed border-white/10 px-3 py-2 text-xs text-muted-foreground">
              No places yet. Add a hotel, Airbnb, or city in Places first.
            </div>
          ) : (
            <div className="space-y-3">
              <LocationPicker
                variant={locationPickerVariant}
                mode="single"
                presentation="inline"
                selectedIds={lodgingValue.placeId ? [lodgingValue.placeId] : []}
                onSelectionChange={(ids) => updateLodging({ placeId: ids[0] ?? null })}
                placeholder="Select hotel, Airbnb, or city"
                allowedTypes={["poi", "neighborhood", "city", "borough"]}
              />

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Check-in</Label>
                  <Input
                    type="date"
                    value={lodgingValue.startDate ?? ""}
                    onChange={(event) => updateLodging({ startDate: event.target.value || null })}
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Check-out</Label>
                  <Input
                    type="date"
                    value={lodgingValue.endDate ?? ""}
                    onChange={(event) => updateLodging({ endDate: event.target.value || null })}
                  />
                </div>
              </div>

              {signature && appliedSignature === signature && (
                <div className="text-xs text-emerald-400">
                  Applied ✓{rangeDays ? ` to ${rangeDays} days` : ""}
                </div>
              )}

              {(onApplyLodgingRange || onClearLodgingRange) && (
                <div className="flex items-center justify-end gap-2">
                  {onClearLodgingRange && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={(event) => {
                        event.stopPropagation()
                        void resetRange()
                      }}
                      disabled={!canResetRange || isApplying || isResetting}
                    >
                      {isResetting ? "Resetting..." : "Reset range"}
                    </Button>
                  )}
                  {onApplyLodgingRange && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={(event) => {
                        event.stopPropagation()
                        void applyRange()
                      }}
                      disabled={!isRangeValid || isApplying || isResetting}
                    >
                      {isApplying ? "Applying..." : "Apply date range"}
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )
    }

    if (event.drilldownType === "sauna") {
      const saunaValue =
        currentDrilldown?.type === "sauna" && typeof currentDrilldown.value === "object"
          ? (currentDrilldown.value as SaunaDrilldownValue)
          : { intensity: null, durationMinutes: null, placeId: null }
      const saunaMinutesDraft =
        saunaDurationDraftByEvent[event.id] ??
        (typeof saunaValue.durationMinutes === "number" ? String(saunaValue.durationMinutes) : "")

      const updateSauna = (next: Partial<SaunaDrilldownValue>) => {
        const nextDuration =
          next.durationMinutes === undefined
            ? saunaValue.durationMinutes ?? null
            : next.durationMinutes
        handleDrilldownSelect(event.id, "sauna", {
          intensity: next.intensity ?? saunaValue.intensity ?? null,
          durationMinutes: nextDuration ?? null,
          placeId: next.placeId ?? saunaValue.placeId ?? null,
        })
      }

      const setIntensity = (value: IntensityLevel) => {
        updateSauna({ intensity: saunaValue.intensity === value ? null : value })
      }

      return (
        <div className="mt-3 border-t border-white/10 px-4 pb-4 pt-3 w-full space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">Sauna details</p>
            <button
              onClick={(e) => {
                e.stopPropagation()
                onSelectionChange(selectedEvents.filter(e => e.id !== event.id))
              }}
              className="rounded-full border border-white/10 bg-black/70 px-2 py-0.5 text-[10px] uppercase tracking-[0.2em] text-muted-foreground hover:border-white/20"
            >
              Clear
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-[1.2fr_0.8fr]">
            <div className="space-y-2">
              <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Intensity</div>
              <div className="grid grid-cols-3 gap-2">
                {(["low", "medium", "high"] as const).map((option) => {
                  const selected = saunaValue.intensity === option
                  const color =
                    option === "low"
                      ? "bg-yellow-500 border-yellow-500 hover:bg-yellow-600"
                      : option === "medium"
                        ? "bg-orange-500 border-orange-500 hover:bg-orange-600"
                        : "bg-red-500 border-red-500 hover:bg-red-600"
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation()
                        setIntensity(option)
                      }}
                      className={cn(
                        "rounded-full border-2 px-3 py-2 text-xs capitalize transition",
                        selected ? color : "border-white/10 bg-black/70 hover:border-white/20"
                      )}
                    >
                      {option}
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Minutes</Label>
              <Input
                type="number"
                inputMode="numeric"
                min="0"
                step="5"
                placeholder="0"
                value={saunaMinutesDraft}
                onChange={(inputEvent) => {
                  setSaunaDurationDraftByEvent((prev) => ({
                    ...prev,
                    [event.id]: inputEvent.target.value,
                  }))
                }}
                onBlur={(inputEvent) => {
                  const trimmed = inputEvent.target.value.trim()
                  const parsed = trimmed ? Number(trimmed) : null
                  updateSauna({ durationMinutes: Number.isFinite(parsed) ? parsed : null })
                }}
                onKeyDown={(inputEvent) => {
                  if (inputEvent.key !== "Enter") return
                  const trimmed = inputEvent.currentTarget.value.trim()
                  const parsed = trimmed ? Number(trimmed) : null
                  updateSauna({ durationMinutes: Number.isFinite(parsed) ? parsed : null })
                }}
              />
            </div>
          </div>
        </div>
      )
    }

    if (event.drilldownType === "swim") {
      const swimValue =
        currentDrilldown?.type === "swim" && typeof currentDrilldown.value === "object"
          ? (currentDrilldown.value as SwimDrilldownValue)
          : { intensity: null, laps: null }

      const updateSwim = (next: Partial<SwimDrilldownValue>) => {
        const nextLaps =
          next.laps === undefined
            ? swimValue.laps ?? null
            : next.laps
        handleDrilldownSelect(event.id, "swim", {
          intensity: next.intensity ?? swimValue.intensity ?? null,
          laps: nextLaps ?? null,
        })
      }

      const setIntensity = (value: IntensityLevel) => {
        updateSwim({ intensity: swimValue.intensity === value ? null : value })
      }

      return (
        <div className="mt-3 border-t border-white/10 px-4 pb-4 pt-3 w-full space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">Swim details</p>
            <button
              onClick={(e) => {
                e.stopPropagation()
                onSelectionChange(selectedEvents.filter(e => e.id !== event.id))
              }}
              className="rounded-full border border-white/10 bg-black/70 px-2 py-0.5 text-[10px] uppercase tracking-[0.2em] text-muted-foreground hover:border-white/20"
            >
              Clear
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-[1.2fr_0.8fr]">
            <div className="space-y-2">
              <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Intensity</div>
              <div className="grid grid-cols-3 gap-2">
                {(["low", "medium", "high"] as const).map((option) => {
                  const selected = swimValue.intensity === option
                  const color =
                    option === "low"
                      ? "bg-yellow-500 border-yellow-500 hover:bg-yellow-600"
                      : option === "medium"
                        ? "bg-orange-500 border-orange-500 hover:bg-orange-600"
                        : "bg-red-500 border-red-500 hover:bg-red-600"
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation()
                        setIntensity(option)
                      }}
                      className={cn(
                        "rounded-full border-2 px-3 py-2 text-xs capitalize transition",
                        selected ? color : "border-white/10 bg-black/70 hover:border-white/20"
                      )}
                    >
                      {option}
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Laps</Label>
              <Input
                type="number"
                inputMode="numeric"
                min="0"
                placeholder="0"
                value={typeof swimValue.laps === "number" ? swimValue.laps : ""}
                onChange={(event) => {
                  const trimmed = event.target.value.trim()
                  const parsed = trimmed ? Number(trimmed) : null
                  updateSwim({ laps: Number.isFinite(parsed) ? parsed : null })
                }}
              />
            </div>
          </div>
        </div>
      )
    }

    if (event.drilldownType === "weed_usage") {
      const weedValue =
        currentDrilldown?.type === "weed_usage" && typeof currentDrilldown.value === "object"
          ? (currentDrilldown.value as WeedUsageValue)
          : currentDrilldown?.type === "usage" && typeof currentDrilldown.value === "string"
            ? { usageLevel: currentDrilldown.value as UsageLevel, entries: [] }
            : { usageLevel: null, entries: [] }
      const entries = (weedValue.entries ?? []).map((entry) => ({
        strainId: entry.strainId ?? null,
        methods: normalizeWeedMethods(entry.methods),
      }))

      const updateWeedUsage = (next: Partial<WeedUsageValue>) => {
        handleDrilldownSelect(event.id, "weed_usage", {
          usageLevel: next.usageLevel ?? weedValue.usageLevel ?? null,
          entries: next.entries ?? entries,
        })
      }

      const updateEntry = (index: number, next: Partial<WeedUsageEntry>) => {
        const nextEntries = entries.map((entry, entryIndex) =>
          entryIndex === index ? { ...entry, ...next } : entry
        )
        updateWeedUsage({ entries: nextEntries })
      }

      const toggleMethod = (index: number, method: WeedUsageMethod) => {
        const entry = entries[index]
        const methods = entry?.methods ?? []
        const nextMethods = methods.includes(method)
          ? methods.filter((item) => item !== method)
          : [...methods, method]
        updateEntry(index, { methods: nextMethods })
      }

      const addEntry = () => {
        updateWeedUsage({ entries: [...entries, { strainId: null, methods: [] }] })
      }

      const removeEntry = (index: number) => {
        updateWeedUsage({ entries: entries.filter((_, entryIndex) => entryIndex !== index) })
      }

      return (
        <div className="mt-3 border-t border-white/10 px-4 pb-4 pt-3 w-full space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">Weed details</p>
            <button
              onClick={(e) => {
                e.stopPropagation()
                onSelectionChange(selectedEvents.filter((entry) => entry.id !== event.id))
              }}
              className="rounded-full border border-white/10 bg-black/70 px-2 py-0.5 text-[10px] uppercase tracking-[0.2em] text-muted-foreground hover:border-white/20"
            >
              Clear
            </button>
          </div>

          <div className="space-y-2">
            <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Usage level</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(["low", "medium", "high", "wake_and_bake"] as const).map((option) => {
                const selected = weedValue.usageLevel === option
                const color =
                  option === "low"
                    ? "bg-yellow-500 border-yellow-500 hover:bg-yellow-600"
                    : option === "medium"
                      ? "bg-orange-500 border-orange-500 hover:bg-orange-600"
                      : option === "high"
                        ? "bg-red-500 border-red-500 hover:bg-red-600"
                        : "bg-red-700 border-red-700 hover:bg-red-800"
                const label = option === "wake_and_bake" ? "Wake & bake" : option
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation()
                      updateWeedUsage({ usageLevel: option })
                    }}
                    className={cn(
                      "rounded-full border-2 px-3 py-2 text-xs capitalize transition",
                      selected ? color : "border-white/10 bg-black/70 hover:border-white/20"
                    )}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Strains</div>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation()
                  addEntry()
                }}
                className="rounded-full border border-white/10 bg-black/70 px-3 py-1 text-[10px] uppercase tracking-[0.2em] text-muted-foreground hover:border-white/20"
              >
                Add strain
              </button>
            </div>

            {isWeedLoading ? (
              <div className="text-xs text-muted-foreground">Loading strains...</div>
            ) : weedStrains.length === 0 ? (
              <div className="rounded-lg border border-dashed border-white/10 px-3 py-2 text-xs text-muted-foreground">
                No strains yet. Add strains in the Weed app.
              </div>
            ) : (
              <div className="space-y-3">
                {entries.length === 0 && (
                  <div className="rounded-lg border border-dashed border-white/10 px-3 py-2 text-xs text-muted-foreground">
                    Add the strains you used today.
                  </div>
                )}
                {entries.map((entry, index) => (
                  <div key={`${entry.strainId ?? "strain"}-${index}`} className="rounded-xl border border-white/10 bg-black/60 p-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="text-xs text-muted-foreground">Strain</div>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation()
                          removeEntry(index)
                        }}
                        className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground"
                      >
                        Remove
                      </button>
                    </div>
                    <Select
                      value={entry.strainId ?? "none"}
                      onValueChange={(value) => {
                        updateEntry(index, { strainId: value === "none" ? null : value })
                      }}
                    >
                      <SelectTrigger className="w-full bg-black/70 border-white/10 text-left">
                        <SelectValue placeholder={getWeedStrainLabel(entry.strainId)} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Select strain</SelectItem>
                        {weedStrains.map((strain) => (
                          <SelectItem key={strain.id} value={strain.id}>
                            {getWeedStrainLabel(strain.id)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <div className="space-y-2">
                      <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Methods</div>
                      <div className="flex flex-wrap gap-2">
                        {WEED_USAGE_METHODS.map((method) => {
                          const selected = entry.methods.includes(method.value)
                          return (
                            <button
                              key={method.value}
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation()
                                toggleMethod(index, method.value)
                              }}
                              className={cn(
                                "rounded-full border px-3 py-1 text-[11px] font-medium transition-colors",
                                selected
                                  ? "border-[hsl(var(--magenta))] text-[hsl(var(--magenta))] bg-white/5"
                                  : "border-white/10 text-muted-foreground hover:text-foreground"
                              )}
                            >
                              {method.label}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )
    }

    const getDrilldownConfig = () => {
      switch (event.drilldownType) {
        case "usage":
        case "libido":
        case "intensity":
          return {
            label:
              event.drilldownType === "libido"
                ? "Select libido"
                : event.drilldownType === "intensity"
                  ? "Select intensity"
                  : "Select usage",
            options: (["low", "medium", "high"] as const),
            getColor: (value: string) => {
              switch (value) {
                case "low": return "bg-yellow-500 border-yellow-500 hover:bg-yellow-600"
                case "medium": return "bg-orange-500 border-orange-500 hover:bg-orange-600"
                case "high": return "bg-red-500 border-red-500 hover:bg-red-600"
                default: return "border-white/10 bg-black/70"
              }
            }
          }
        case "workout_type":
          return {
            label: "Select type",
            options: ["upper", "lower"] as const,
            getColor: (value: string) => {
              switch (value) {
                case "upper": return "bg-blue-500 border-blue-500 hover:bg-blue-600"
                case "lower": return "bg-purple-500 border-purple-500 hover:bg-purple-600"
                default: return "border-white/10 bg-black/70"
              }
            }
          }
        case "workout_quality":
          return {
            label: "Select quality",
            options: ["good", "mid", "bad"] as const,
            getColor: (value: string) => {
              switch (value) {
                case "good": return "bg-green-500 border-green-500 hover:bg-green-600"
                case "mid": return "bg-yellow-500 border-yellow-500 hover:bg-yellow-600"
                case "bad": return "bg-red-500 border-red-500 hover:bg-red-600"
                default: return "border-white/10 bg-black/70"
              }
            }
          }
        case "distance":
          return {
            label: "Select distance",
            options: ["0_1", "1_2", "2_5", "5_plus"] as const,
            getColor: (value: string) => {
              switch (value) {
                case "0_1": return "bg-sky-400 border-sky-400 hover:bg-sky-500"
                case "1_2": return "bg-sky-500 border-sky-500 hover:bg-sky-600"
                case "2_5": return "bg-sky-600 border-sky-600 hover:bg-sky-700"
                case "5_plus": return "bg-sky-700 border-sky-700 hover:bg-sky-800"
                default: return "border-white/10 bg-black/70"
              }
            }
          }
        default:
          return null
      }
    }

    const config = getDrilldownConfig()
    if (!config) return null

    return (
      <div className="mt-3 border-t border-white/10 px-4 pb-4 pt-3 w-full space-y-4">
        {/* Workout Type or Other Drilldown Selector */}
        <div className="flex flex-col items-center gap-2 mb-3">
          <div className="flex items-center gap-2">
            <p className="text-xs text-muted-foreground">{config.label}</p>
            {isSelected && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onSelectionChange(selectedEvents.filter(e => e.id !== event.id))
                }}
                className="rounded-full border border-white/10 bg-black/70 px-2 py-0.5 text-[10px] uppercase tracking-[0.2em] text-muted-foreground hover:border-white/20"
              >
                Clear
              </button>
            )}
          </div>
        </div>
        {config.options.length > 3 ? (
          <div className="w-full">
            <Select
              value={
                currentDrilldown?.type === event.drilldownType
                  ? String(currentDrilldown.value)
                  : undefined
              }
              onValueChange={(value) =>
                handleDrilldownSelect(event.id, event.drilldownType!, value as DrilldownValue)
              }
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select usage" />
              </SelectTrigger>
              <SelectContent>
                {config.options.map((option) => {
                  const optionValue = String(option)
                  const dotColor =
                    optionValue === "low"
                      ? "bg-yellow-500"
                      : optionValue === "medium"
                        ? "bg-orange-500"
                        : optionValue === "high"
                          ? "bg-red-500"
                          : "bg-white/10"
                  return (
                    <SelectItem key={optionValue} value={optionValue}>
                      <span className="inline-flex items-center gap-2 capitalize">
                        <span className={cn("h-2.5 w-2.5 rounded-full", dotColor)} />
                        {optionValue}
                      </span>
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </Select>
          </div>
        ) : (
          <div
            className={cn(
              "grid items-center justify-center",
              config.options.length === 2 && "grid-cols-2 gap-4",
              config.options.length === 3 && "grid-cols-3 gap-2 sm:gap-3"
            )}
          >
            {config.options.map((option) => {
              const optionValue = String(option)
              const isOptionSelected =
                currentDrilldown?.type === event.drilldownType &&
                String(currentDrilldown?.value) === optionValue
              
              return (
                <div key={optionValue} className="flex flex-col items-center gap-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      handleDrilldownSelect(event.id, event.drilldownType!, optionValue as DrilldownValue)
                    }}
                    className={cn(
                      "relative rounded-full border-2 transition-all duration-200",
                      "hover:scale-110 active:scale-95 touch-manipulation",
                      config.options.length === 2 
                        ? "h-11 w-11 sm:h-12 sm:w-12"
                        : "h-10 w-10 sm:h-11 sm:w-11",
                      isOptionSelected
                        ? `${config.getColor(option)} shadow-lg`
                        : "border-white/10 bg-black/70 hover:border-white/20"
                    )}
                  >
                    {isOptionSelected && (
                      <div className="absolute inset-0 rounded-full bg-black/10 animate-pulse" />
                    )}
                  </button>
                <span className="text-xs font-medium text-muted-foreground capitalize">
                  {optionValue === "0_1"
                      ? "0–1 mi"
                      : optionValue === "1_2"
                        ? "1–2 mi"
                        : optionValue === "2_5"
                          ? "2–5 mi"
                          : optionValue === "5_plus"
                            ? "5+ mi"
                            : optionValue}
                </span>
                </div>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  const formatDrilldownLabel = (drilldown?: { type: DrilldownType; value: DrilldownValue }) => {
    if (!drilldown) return null
    if (drilldown.type === "workout_quality") {
      return `Quality: ${drilldown.value}`
    }
    if (drilldown.type === "workout_type") {
      return `Type: ${drilldown.value}`
    }
    if (drilldown.type === "weed_usage") {
      const value = drilldown.value as WeedUsageValue
      const usageLabel = value?.usageLevel === "wake_and_bake" ? "wake & bake" : value?.usageLevel
      const strainCount = value?.entries?.length ?? 0
      const methodSet = new Set<WeedUsageMethod>()
      value?.entries?.forEach((entry) => {
        entry.methods?.forEach((method) => methodSet.add(normalizeWeedMethod(method)))
      })
      const methodLabels = Array.from(methodSet).map(getWeedMethodLabel).slice(0, 2)
      const parts: string[] = []
      if (usageLabel) parts.push(`Usage: ${usageLabel}`)
      if (strainCount > 0) parts.push(`${strainCount} strain${strainCount === 1 ? "" : "s"}`)
      if (methodLabels.length > 0) parts.push(methodLabels.join(", "))
      return parts.length > 0 ? parts.join(" · ") : "Weed"
    }
    if (drilldown.type === "usage") {
      return `Usage: ${drilldown.value === "wake_and_bake" ? "wake & bake" : drilldown.value}`
    }
    if (drilldown.type === "intensity") {
      return `Intensity: ${drilldown.value}`
    }
    if (drilldown.type === "libido") {
      return `Libido: ${drilldown.value}`
    }
    if (drilldown.type === "distance") {
      const label =
        drilldown.value === "0_1"
          ? "0–1 mi"
          : drilldown.value === "1_2"
            ? "1–2 mi"
            : drilldown.value === "2_5"
              ? "2–5 mi"
              : "5+ mi"
      return `Distance: ${label}`
    }
    if (drilldown.type === "road_trip") {
      const value = drilldown.value as RoadTripDrilldownValue
      const stopLabels = (value?.stops ?? [])
        .map((stop) => (stop ? getCityLabelFromPlaceId(stop) : null))
        .filter((label): label is string => Boolean(label))
      const startLabel = value?.start ? getCityLabelFromPlaceId(value?.start) ?? "Start" : null
      const endLabel = value?.end ? getCityLabelFromPlaceId(value?.end) ?? "End" : null
      const routeLabels = [startLabel, ...stopLabels, endLabel].filter((label): label is string => Boolean(label))
      const duration = typeof value?.durationHours === "number" ? value.durationHours : null
      if (routeLabels.length === 0) return "Road trip"
      let label = `Road trip: ${routeLabels.join(" → ")}`
      if (value?.start && value?.end && value.start === value.end) {
        label += " · Round trip"
      }
      if (duration) {
        const formatted = Number(duration.toFixed(1))
        label += ` · ${formatted}h`
      }
      return label
    }
    if (drilldown.type === "flight") {
      const value = drilldown.value as FlightDrilldownValue
      const legs = value?.legs ?? []
      if (legs.length === 0) return "Flight"
      const first = legs[0]
      const fromLabel = getAirportShortLabel(first?.from) ?? "From"
      const toLabel = getAirportShortLabel(first?.to) ?? "To"
      if (legs.length === 1) {
        return `Flight: ${fromLabel} → ${toLabel}`
      }
      const extraCount = legs.length - 1
      return `Flight: ${fromLabel} → ${toLabel} +${extraCount} ${extraCount === 1 ? "leg" : "legs"}`
    }
    if (drilldown.type === "lodging") {
      const value = drilldown.value as LodgingDrilldownValue
      const placeLabel = value?.placeId ? getCityLabelFromPlaceId(value.placeId) ?? "Stay" : "Stay"
      const start = formatShortDate(value?.startDate ?? null)
      const end = formatShortDate(value?.endDate ?? null)
      const range = start && end ? `${start}–${end}` : start ?? end
      return range ? `Stay: ${placeLabel} · ${range}` : `Stay: ${placeLabel}`
    }
    if (drilldown.type === "swim") {
      const value = drilldown.value as SwimDrilldownValue
      const parts: string[] = []
      if (value?.intensity) {
        parts.push(`${value.intensity} intensity`)
      }
      if (typeof value?.laps === "number") {
        parts.push(`${value.laps} lap${value.laps === 1 ? "" : "s"}`)
      }
      return parts.length > 0 ? `Swim: ${parts.join(" · ")}` : "Swim"
    }
    if (drilldown.type === "sauna") {
      const value = drilldown.value as SaunaDrilldownValue
      const parts: string[] = []
      if (value?.placeId) {
        const label = getPlaceNameFromId(value.placeId)
        if (label) parts.push(label)
      }
      if (value?.intensity) {
        parts.push(`${value.intensity} intensity`)
      }
      if (typeof value?.durationMinutes === "number") {
        parts.push(`${value.durationMinutes} min`)
      }
      return parts.length > 0 ? `Sauna: ${parts.join(" · ")}` : "Sauna"
    }
    if (drilldown.type === "duration") {
      const value = drilldown.value as DurationDrilldownValue
      if (typeof value?.minutes === "number") {
        return `Duration: ${value.minutes}m`
      }
      return "Duration"
    }
    return String(drilldown.value)
  }

  const toolbar = (
    <div className="flex gap-2 min-w-max">
      {visibleCategories.map((category) => (
        <button
          key={category.id}
          onClick={() => setActiveCategory(category.id)}
          className={cn(
            "px-3 py-1.5 rounded-full text-sm font-medium transition-all duration-200",
            "whitespace-nowrap",
            activeCategory === category.id
              ? `${category.color} border border-current`
              : "bg-black/60 text-muted-foreground hover:bg-black/70"
          )}
        >
          {category.label}
        </button>
      ))}
    </div>
  )

  const search = (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        placeholder={activeCategory === "symptoms" ? "Search symptoms" : "Search events"}
        className="pl-9 pr-8"
      />
      {searchTerm ? (
        <button
          type="button"
          onClick={() => setSearchTerm("")}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:text-foreground"
          aria-label="Clear search"
        >
          <span className="text-xs">×</span>
        </button>
      ) : null}
    </div>
  )

  const hasClearableEvents = selectedEvents.some((selected) => {
    const config = allEvents.find((event) => event.id === selected.id)
    if (!config) return true
    return !getManagedTarget(config)
  })
  const hasClearableSymptoms = symptomEntries.length > 0

  const clearSelections = () => {
    const remaining = selectedEvents.filter((selected) => {
      const config = allEvents.find((event) => event.id === selected.id)
      if (!config) return true
      return Boolean(getManagedTarget(config))
    })
    onSelectionChange(remaining)
    onSymptomsChange?.([])
  }

  const footerSummary = [
    selectedEvents.length > 0 ? `${selectedEvents.length} event${selectedEvents.length === 1 ? "" : "s"}` : null,
    symptomEntries.length > 0 ? `${symptomEntries.length} symptom${symptomEntries.length === 1 ? "" : "s"}` : null,
  ]
    .filter((item): item is string => Boolean(item))
    .join(" · ")

  return (
    <SelectorShell
      isOpen={isOpen}
      onClose={onClose}
      title={title ?? "Events"}
      subtitle={subtitle ?? "Mark what happened today."}
      toolbar={toolbar}
      search={search}
      footer={
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">{footerSummary || "Nothing selected"}</span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={clearSelections}
              disabled={
                (selectedEvents.length === 0 && symptomEntries.length === 0) ||
                (!hasClearableEvents && !hasClearableSymptoms)
              }
            >
              Clear
            </Button>
            <Button onClick={onClose} size="sm">
              Done
            </Button>
          </div>
        </div>
      }
    >
      {activeCategory === "symptoms" && hasSymptomsSection ? (
        filteredSymptomGroups.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/10 px-4 py-6 text-center text-sm text-muted-foreground">
            No symptoms match this search.
          </div>
        ) : (
          <div className="space-y-4">
            {filteredSymptomGroups.map(([category, definitions]) => (
              <div key={category} className="space-y-2">
                <div className="px-1 text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                  {SYMPTOM_CATEGORY_LABELS[category] ?? category}
                </div>
                <div className="space-y-3">
                  {definitions.map((definition) => {
                    const entry = getSymptomEntry(definition.id)
                    const isSelected = Boolean(entry)
                    const rowClass = isSelected
                      ? "border-primary/60 bg-primary/10 hover:border-primary/60 hover:bg-primary/10"
                      : "border-white/10 bg-black/70 hover:border-white/20 hover:bg-black/80"
                    const detailParts = [
                      entry?.severity ? getBodySeverityLabel(entry.severity) : null,
                      entry?.trigger ? getBodyTriggerLabel(entry.trigger) : null,
                      entry?.timing ? getBodyTimingLabel(entry.timing) : null,
                    ].filter((item): item is string => Boolean(item))

                    return (
                      <div key={definition.id} className={cn("rounded-xl border transition", rowClass)}>
                        <button
                          type="button"
                          onClick={() => toggleSymptom(definition.id)}
                          className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left"
                        >
                          <div>
                            <p className="text-sm font-medium text-foreground">{definition.label}</p>
                            <div className="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                              <span>{SYMPTOM_CATEGORY_LABELS[definition.category] ?? definition.category}</span>
                              {detailParts.length > 0 ? (
                                <span className="inline-flex items-center gap-1 normal-case">
                                  {detailParts.join(" · ")}
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            {isSelected ? (
                              <span className="inline-flex items-center gap-1 text-emerald-400">
                                <Check className="h-3.5 w-3.5" />
                                Selected
                              </span>
                            ) : (
                              <span>Add</span>
                            )}
                          </div>
                        </button>
                        {renderSymptomDetails(definition)}
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )
      ) : filteredEvents.length === 0 ? (
        <div className="rounded-lg border border-dashed border-white/10 px-4 py-6 text-center text-sm text-muted-foreground">
          No events match this search.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredEvents.map((event) => {
            const Icon = event.icon
            const isSelected = isEventSelected(event.id)
            const drilldown = getEventDrilldown(event.id)
            const gymId = getEventGymId(event.id)
            const managedTarget = getManagedTarget(event)
            const isManaged = Boolean(managedTarget)
            const categoryLabel =
              EVENT_CATEGORIES.find((category) => category.id === event.category)?.label ?? event.category

            const rowClass = isSelected
              ? "border-primary/60 bg-primary/10 hover:border-primary/60 hover:bg-primary/10"
              : "border-white/10 bg-black/70 hover:border-white/20 hover:bg-black/80"

            return (
              <div
                key={event.id}
                className={cn(
                  "rounded-xl border",
                  "transition",
                  rowClass
                )}
              >
                <button
                  onClick={() => handleEventClick(event)}
                  className="w-full px-4 py-3 text-left flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/5 text-muted-foreground">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">{event.name}</p>
                      <div className="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                        <span>{categoryLabel}</span>
                        {drilldown && (
                          <span className="inline-flex items-center gap-1 normal-case">
                            <span className={cn("h-2 w-2 rounded-full", getDrilldownColor(drilldown.value, drilldown.type))} />
                            {formatDrilldownLabel(drilldown)}
                          </span>
                        )}
                        {gymId && (
                          <span className="inline-flex items-center gap-1 normal-case">
                            <span className="h-2 w-2 rounded-full bg-emerald-500" />
                            Gym
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    {isManaged ? (
                      <span className="inline-flex items-center gap-1 text-[hsl(var(--magenta))]">
                        Open {managedTarget === "travel" ? "Travel" : "Fitness"}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    ) : isSelected ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400">
                        <Check className="h-3.5 w-3.5" />
                        Selected
                      </span>
                    ) : (
                      <span>Add</span>
                    )}
                  </div>
                </button>

                {!isManaged && renderDrilldownSelector(event)}
                {!isManaged && renderGymSelector(event)}
              </div>
            )
          })}
        </div>
      )}
    </SelectorShell>
  )
}
