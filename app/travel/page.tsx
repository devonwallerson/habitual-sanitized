"use client"

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { ArrowRight, Calendar, CalendarDays, ChevronDown, ChevronLeft, ChevronUp, ListChecks, MapPin, PlaneTakeoff, RotateCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { CalendarModal } from "@/components/calendar-modal"
import {
  EventsSelector,
  type EventWithUsage,
  type RoadTripDrilldownValue,
} from "@/components/events-selector"
import { LocationPicker } from "@/components/location-picker"
import { useAuth } from "@/components/auth-provider"
import { useConfig } from "@/components/config-provider"
import {
  applyEventToDateRange,
  clearEventFromDateRange,
  getEntryEventSnapshots,
  getEntriesForDateRange,
  getFirstEntryDate,
  getOrCreateEntryByDate,
  updateEntryByDate,
  type DailyEntryEventSnapshot,
} from "@/app/actions/daily-entries"
import { getLocationTagsForRange, type LocationTagRow } from "@/app/actions/location-tags"
import { getCarBrands, getCars } from "@/app/actions/cars"
import { getCarDiaryEntries } from "@/app/actions/car-diary"
import { getPlaces, type PlaceRow } from "@/app/actions/places"
import {
  createTravelTrip,
  deleteTravelTrip,
  getTravelTripCarLinks,
  getTravelTripEvents,
  getTravelTripLocations,
  getTravelTrips,
  setTravelTripCarLinks,
  setTravelTripEvents,
  setTravelTripLocations,
  updateTravelTrip,
} from "@/app/actions/travel"
import { formatDateForDB } from "@/lib/calendar-utils"
import { dateStringToDate, formatDateLowercase } from "@/lib/date-utils"
import type { Car, CarBrand } from "@/lib/cars-mock"
import type { CarDiaryEntry } from "@/lib/car-diary"
import type { DailyEntry } from "@/lib/daily-entries"
import { cn } from "@/lib/utils"
import { TRAVEL_TRIP_TYPES, type TravelTrip, type TravelTripType } from "@/lib/travel"
import { APP_BRAND } from "@/lib/brand"

type TripDraft = {
  name: string
  startDate: string
  endDate: string
  tripType: TravelTripType | ""
  rating: string
  notes: string
}

type TripItineraryItem = {
  id: string
  eventId: string
  eventDate: string
  drilldown?: EventWithUsage["drilldown"] | null
}

type EntryEventSnapshot = DailyEntryEventSnapshot

type TripSuggestion = {
  id: string
  startDate: string
  endDate: string
  days: number
  lodgingDays: number
  lodgingCounts: { hotel: number; airbnb: number }
  travelEventCount: number
  placeId: string | null
  hasFlight: boolean
  hasRoadTrip: boolean
}

type FuturePlanCluster = {
  id: string
  startDate: string
  endDate: string
  dates: string[]
  eventCounts: Array<{ id: string; count: number }>
  placeId: string | null
  hasFlight: boolean
  hasRoadTrip: boolean
  hasLodging: boolean
}

type TripSummary = {
  days: number
  travelDays: number
  travelEvents: number
  uniqueLocations: number
  eventGroups: Array<{
    category: string
    label: string
    events: Array<{ id: string; count: number }>
  }>
  topLocations: Array<{ id: string; count: number }>
}

const buildEmptyTripDraft = (date: Date): TripDraft => {
  const dateKey = formatDateForDB(date)
  return {
    name: "",
    startDate: dateKey,
    endDate: dateKey,
    tripType: "",
    rating: "",
    notes: "",
  }
}

const buildRoadTripDraft = (dateKey: string): TripDraft => ({
  name: `Road trip ${dateKey}`,
  startDate: dateKey,
  endDate: dateKey,
  tripType: "road_trip",
  rating: "",
  notes: "",
})

const buildRoadTripValue = (value?: Partial<RoadTripDrilldownValue> | null): RoadTripDrilldownValue => ({
  start: value?.start ?? null,
  end: value?.end ?? null,
  stops: Array.isArray(value?.stops) ? value.stops : [],
  durationHours: typeof value?.durationHours === "number" ? value.durationHours : null,
})

const buildRoadTripDrilldown = (
  value?: Partial<RoadTripDrilldownValue> | null
): NonNullable<EventWithUsage["drilldown"]> => ({
  type: "road_trip",
  value: buildRoadTripValue(value),
})

const buildEventFromItineraryItem = (
  item: Pick<TripItineraryItem, "eventId" | "drilldown">
): EventWithUsage => (item.drilldown ? { id: item.eventId, drilldown: item.drilldown } : { id: item.eventId })

const getRoadTripValueFromItem = (item: TripItineraryItem | null | undefined): RoadTripDrilldownValue => {
  if (item?.drilldown?.type === "road_trip" && typeof item.drilldown.value === "object") {
    return buildRoadTripValue(item.drilldown.value as Partial<RoadTripDrilldownValue>)
  }
  return buildRoadTripValue()
}

const getItineraryItemDates = (item: Pick<TripItineraryItem, "eventDate" | "drilldown">) => {
  if (item.drilldown?.type === "lodging") {
    const value = item.drilldown.value as { startDate?: string | null; endDate?: string | null }
    if (value?.startDate && value?.endDate) {
      return getDateRangeKeys(value.startDate, value.endDate)
    }
  }
  return item.eventDate ? [item.eventDate] : []
}

const buildTripItineraryPayload = (items: TripItineraryItem[]) =>
  items
    .slice()
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate))
    .map((item) => ({
      eventId: item.eventId,
      eventDate: item.eventDate,
      drilldown: item.drilldown ?? null,
    }))

const LODGING_EVENT_IDS = new Set(["hotel", "airbnb"])
const MOVEMENT_EVENT_IDS = new Set(["road_trip", "flight"])
const FUTURE_CLUSTER_GAP_DAYS = 2
const CATEGORY_PRIORITY = ["travel", "physical_activity", "health", "social", "habit", "vice", "other"]
const CATEGORY_LABELS: Record<string, string> = {
  travel: "Travel",
  physical_activity: "Movement",
  health: "Recovery",
  social: "Social",
  habit: "Habits",
  vice: "Vices",
  other: "Other",
}
const MAX_ROLLUP_CATEGORIES = 3
const MAX_EVENTS_PER_CATEGORY = 3
const MAX_TIMELINE_EVENTS_PER_GROUP = 6
const MAX_SCHEDULE_EVENTS_PER_GROUP = 4
const TIMELINE_CATEGORY_ORDER = ["physical_activity", "health", "social", "habit", "vice", "other"]
const MS_PER_DAY = 1000 * 60 * 60 * 24

const getDayCount = (startDate: string, endDate: string) => {
  const start = dateStringToDate(startDate)
  const end = dateStringToDate(endDate)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0
  return Math.floor((end.getTime() - start.getTime()) / MS_PER_DAY) + 1
}

const getDayDiff = (fromDate: string, toDate: string) => {
  const from = dateStringToDate(fromDate)
  const to = dateStringToDate(toDate)
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return 0
  return Math.round((to.getTime() - from.getTime()) / MS_PER_DAY)
}

const getDateRangeKeys = (startDate: string, endDate: string) => {
  const start = dateStringToDate(startDate)
  const end = dateStringToDate(endDate)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return []
  const from = start <= end ? start : end
  const to = start <= end ? end : start
  const diff = Math.round((to.getTime() - from.getTime()) / MS_PER_DAY)
  const dates: string[] = []
  for (let i = 0; i <= diff; i += 1) {
    const next = new Date(from)
    next.setDate(from.getDate() + i)
    dates.push(formatDateForDB(next))
  }
  return dates
}

export default function TravelPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-[100svh] bg-black">
          <div className="container mx-auto px-4 sm:px-6 py-6">
            <div className="rounded-xl border border-white/10 bg-black/70 p-4 text-sm text-muted-foreground">
              Loading travel...
            </div>
          </div>
        </main>
      }
    >
      <TravelPageContent />
    </Suspense>
  )
}

function TravelPageContent() {
  const { events } = useConfig()
  const { user, loading: isAuthLoading } = useAuth()
  const router = useRouter()
  const searchParams = useSearchParams()
  const dateParam = searchParams.get("date")
  const composeParam = searchParams.get("compose")
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date())
  const [entryEvents, setEntryEvents] = useState<EventWithUsage[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSelectorOpen, setIsSelectorOpen] = useState(false)
  const [isCalendarOpen, setIsCalendarOpen] = useState(false)
  const [activeSection, setActiveSection] = useState<"overview" | "schedule" | "daily" | "tools">(
    "overview"
  )
  const [trips, setTrips] = useState<TravelTrip[]>([])
  const [activeTripId, setActiveTripId] = useState<string | null>(null)
  const [tripDraft, setTripDraft] = useState<TripDraft>(() => buildEmptyTripDraft(new Date()))
  const [isTripsLoading, setIsTripsLoading] = useState(true)
  const [isTripSaving, setIsTripSaving] = useState(false)
  const [tripStatus, setTripStatus] = useState<string | null>(null)
  const [tripYearFilter, setTripYearFilter] = useState<string>("all")
  const [tripLocationIds, setTripLocationIds] = useState<string[]>([])
  const [isTripLocationsLoading, setIsTripLocationsLoading] = useState(false)
  const [isTripLocationsSaving, setIsTripLocationsSaving] = useState(false)
  const [tripLocationsStatus, setTripLocationsStatus] = useState<string | null>(null)
  const [tripPlacesStatus, setTripPlacesStatus] = useState<string | null>(null)
  const [places, setPlaces] = useState<PlaceRow[]>([])
  const [isPlacesLoading, setIsPlacesLoading] = useState(false)
  const [placesLoaded, setPlacesLoaded] = useState(false)
  const [tripItinerary, setTripItinerary] = useState<TripItineraryItem[]>([])
  const [isTripItineraryLoading, setIsTripItineraryLoading] = useState(false)
  const [isTripItinerarySaving, setIsTripItinerarySaving] = useState(false)
  const [tripItineraryStatus, setTripItineraryStatus] = useState<string | null>(null)
  const [isItinerarySelectorOpen, setIsItinerarySelectorOpen] = useState(false)
  const [itineraryEditingId, setItineraryEditingId] = useState<string | null>(null)
  const [itineraryEditingEvents, setItineraryEditingEvents] = useState<EventWithUsage[]>([])
  const [activeRoadTripItemId, setActiveRoadTripItemId] = useState<string | null>(null)
  const [cars, setCars] = useState<Car[]>([])
  const [carBrands, setCarBrands] = useState<CarBrand[]>([])
  const [carDiaryEntries, setCarDiaryEntries] = useState<CarDiaryEntry[]>([])
  const [isCarsLoading, setIsCarsLoading] = useState(false)
  const [tripCarIds, setTripCarIds] = useState<string[]>([])
  const [isTripCarsLoading, setIsTripCarsLoading] = useState(false)
  const [isTripCarsSaving, setIsTripCarsSaving] = useState(false)
  const [tripCarsStatus, setTripCarsStatus] = useState<string | null>(null)
  const [carSearch, setCarSearch] = useState("")
  const [tripEntries, setTripEntries] = useState<DailyEntry[]>([])
  const [tripLocationTags, setTripLocationTags] = useState<LocationTagRow[]>([])
  const [tripSuggestions, setTripSuggestions] = useState<TripSuggestion[]>([])
  const [isSuggestionsLoading, setIsSuggestionsLoading] = useState(false)
  const [suggestionsStatus, setSuggestionsStatus] = useState<string | null>(null)
  const [suggestionCreatingId, setSuggestionCreatingId] = useState<string | null>(null)
  const [futurePlans, setFuturePlans] = useState<EntryEventSnapshot[]>([])
  const [futurePlanClusters, setFuturePlanClusters] = useState<FuturePlanCluster[]>([])
  const [isFuturePlansLoading, setIsFuturePlansLoading] = useState(false)
  const [isFuturePlansClearing, setIsFuturePlansClearing] = useState(false)
  const [futurePlansStatus, setFuturePlansStatus] = useState<string | null>(null)
  const [isSummaryLoading, setIsSummaryLoading] = useState(false)
  const didInitDateRef = useRef(false)
  const tripYearAutoSetRef = useRef(false)
  const tripsLoadRef = useRef(0)
  const placesLoadRef = useRef(0)
  const tripsSlowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const placesSlowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingRoadTripComposerRef = useRef<{ tripId: string; dateKey: string } | null>(null)
  const handledComposeRequestRef = useRef<string | null>(null)
  const selectedDateKey = formatDateForDB(selectedDate)
  const queryDateKey = useMemo(() => {
    if (!dateParam) return null
    const parsed = dateStringToDate(dateParam)
    if (Number.isNaN(parsed.getTime())) return null
    return formatDateForDB(parsed)
  }, [dateParam])

  const travelEventIds = useMemo(
    () => events.filter((event) => event.category === "travel").map((event) => event.id),
    [events]
  )
  const movementEventIdSet = useMemo(() => {
    const movementIds = events
      .filter((event) => event.drilldownType && MOVEMENT_EVENT_IDS.has(event.drilldownType))
      .map((event) => event.id)
    if (movementIds.length > 0) return new Set(movementIds)
    return new Set(MOVEMENT_EVENT_IDS)
  }, [events])
  const travelEventIdSet = useMemo(() => {
    return new Set([...travelEventIds, "hotel", "airbnb", "flight", "road_trip"])
  }, [travelEventIds])
  const travelEventMap = useMemo(
    () => new Map(events.map((event) => [event.id, event.name])),
    [events]
  )
  const eventCategoryMap = useMemo(
    () => new Map(events.map((event) => [event.id, event.category])),
    [events]
  )
  const placeMap = useMemo(() => new Map(places.map((place) => [place.id, place])), [places])
  const carById = useMemo(() => new Map(cars.map((car) => [car.id, car])), [cars])
  const carBrandMap = useMemo(() => new Map(carBrands.map((brand) => [brand.id, brand.name])), [carBrands])
  const carDiaryByCarId = useMemo(() => {
    const map = new Map<string, CarDiaryEntry>()
    carDiaryEntries.forEach((entry) => {
      if (!map.has(entry.carId)) {
        map.set(entry.carId, entry)
      }
    })
    return map
  }, [carDiaryEntries])
  const itineraryEventOptions = useMemo(() => {
    return events
      .filter((event) => event.category === "travel")
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [events])
  const activeTrip = useMemo(() => trips.find((trip) => trip.id === activeTripId) ?? null, [activeTripId, trips])
  const isTripActiveNow = useMemo(() => {
    if (!activeTrip) return false
    const todayKey = formatDateForDB(new Date())
    return todayKey >= activeTrip.startDate && todayKey <= activeTrip.endDate
  }, [activeTrip])
  const isSelectedDateWithinActiveTrip = useMemo(() => {
    if (!activeTrip) return false
    return selectedDateKey >= activeTrip.startDate && selectedDateKey <= activeTrip.endDate
  }, [activeTrip, selectedDateKey])
  const tripYears = useMemo(() => {
    const years = new Set<number>()
    trips.forEach((trip) => {
      const year = new Date(`${trip.startDate}T00:00:00`).getFullYear()
      if (!Number.isNaN(year)) years.add(year)
    })
    return Array.from(years).sort((a, b) => b - a)
  }, [trips])
  const filteredTrips = useMemo(() => {
    if (tripYearFilter === "all") return trips
    const year = Number(tripYearFilter)
    return trips.filter((trip) => {
      const tripYear = new Date(`${trip.startDate}T00:00:00`).getFullYear()
      return tripYear === year
    })
  }, [tripYearFilter, trips])
  const orderedTrips = useMemo(() => {
    return filteredTrips.slice().sort((a, b) => b.startDate.localeCompare(a.startDate))
  }, [filteredTrips])
  const roadTripItems = useMemo(
    () => tripItinerary.filter((item) => item.eventId === "road_trip"),
    [tripItinerary]
  )
  const activeRoadTripItem = useMemo(
    () => roadTripItems.find((item) => item.id === activeRoadTripItemId) ?? roadTripItems[0] ?? null,
    [activeRoadTripItemId, roadTripItems]
  )
  const activeRoadTripValue = useMemo(
    () => getRoadTripValueFromItem(activeRoadTripItem),
    [activeRoadTripItem]
  )
  const buildTravelHref = useCallback(
    (dateKey: string, extra?: Record<string, string | null | undefined>) => {
      const params = new URLSearchParams()
      params.set("date", dateKey)
      Object.entries(extra ?? {}).forEach(([key, value]) => {
        if (!value) return
        params.set(key, value)
      })
      return `/travel?${params.toString()}`
    },
    []
  )
  const findTripCoveringDate = useCallback(
    (dateKey: string) => {
      const coveringTrips = trips.filter((trip) => dateKey >= trip.startDate && dateKey <= trip.endDate)
      if (coveringTrips.length === 0) return null
      return (
        coveringTrips.find((trip) => trip.tripType === "road_trip" || trip.tripType === "mixed") ??
        coveringTrips[0]
      )
    },
    [trips]
  )
  const openRoadTripComposer = useCallback(
    (dateKey: string) => {
      const existingTrip = findTripCoveringDate(dateKey)
      if (existingTrip) {
        pendingRoadTripComposerRef.current = { tripId: existingTrip.id, dateKey }
        setActiveTripId(existingTrip.id)
        setActiveSection("schedule")
        setTripStatus("Road trip composer opened for the selected date.")
        return
      }

      pendingRoadTripComposerRef.current = null
      setActiveTripId(null)
      setTripDraft(buildRoadTripDraft(dateKey))
      setActiveSection("overview")
      setTripStatus("Road trip draft ready. Save the trip to start the itinerary.")
    },
    [findTripCoveringDate]
  )

  useEffect(() => {
    if (dateParam) {
      const parsed = dateStringToDate(dateParam)
      if (!Number.isNaN(parsed.getTime())) {
        setSelectedDate(parsed)
        return
      }
    }
    setSelectedDate(new Date())
  }, [dateParam])

  useEffect(() => {
    if (activeTripId) return
    setTripDraft(buildEmptyTripDraft(selectedDate))
  }, [activeTripId, selectedDate])

  useEffect(() => {
    if (activeTripId && pendingRoadTripComposerRef.current?.tripId === activeTripId) {
      setActiveSection("schedule")
      return
    }
    setActiveSection("overview")
  }, [activeTripId])

  useEffect(() => {
    if (!activeTripId) {
      setActiveRoadTripItemId(null)
      return
    }
    if (activeRoadTripItemId && !tripItinerary.some((item) => item.id === activeRoadTripItemId && item.eventId === "road_trip")) {
      setActiveRoadTripItemId(null)
    }
  }, [activeRoadTripItemId, activeTripId, tripItinerary])

  useEffect(() => {
    if (tripYearAutoSetRef.current) return
    if (activeTrip) {
      const year = new Date(`${activeTrip.startDate}T00:00:00`).getFullYear()
      if (!Number.isNaN(year)) {
        setTripYearFilter(String(year))
        tripYearAutoSetRef.current = true
        return
      }
    }
    if (tripYears.length > 0) {
      setTripYearFilter(String(tripYears[0]))
      tripYearAutoSetRef.current = true
    }
  }, [activeTrip, tripYears])

  useEffect(() => {
    if (!didInitDateRef.current) {
      didInitDateRef.current = true
      if (!dateParam) return
    }
    if (queryDateKey && queryDateKey !== selectedDateKey) return
    if (dateParam !== selectedDateKey) {
      router.replace(buildTravelHref(selectedDateKey, composeParam ? { compose: composeParam } : undefined))
    }
  }, [buildTravelHref, composeParam, dateParam, queryDateKey, router, selectedDateKey])

  useEffect(() => {
    if (composeParam !== "road_trip") return
    if (queryDateKey && queryDateKey !== selectedDateKey) return
    if (isAuthLoading || !user || isTripsLoading) return
    const dateKey = queryDateKey ?? selectedDateKey
    const composeKey = `${composeParam}:${dateKey}`
    if (handledComposeRequestRef.current === composeKey) return
    handledComposeRequestRef.current = composeKey

    openRoadTripComposer(dateKey)
    router.replace(buildTravelHref(dateKey))
  }, [buildTravelHref, composeParam, isAuthLoading, isTripsLoading, openRoadTripComposer, queryDateKey, router, selectedDateKey, user])

  useEffect(() => {
    if (isAuthLoading || !user) return
    let active = true
    const load = async () => {
      setIsLoading(true)
      try {
        const dateKey = formatDateForDB(selectedDate)
        const [entry] = await getEntriesForDateRange(dateKey, dateKey)
        if (!active) return
        setEntryEvents((entry?.events as EventWithUsage[]) ?? [])
      } catch (error) {
        console.error("Failed to load travel entry:", error)
      } finally {
        if (active) setIsLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [isAuthLoading, selectedDate, user])

  const loadTrips = async () => {
    if (isAuthLoading || !user) return
    const requestId = tripsLoadRef.current + 1
    tripsLoadRef.current = requestId
    const startedAt = Date.now()
    setIsTripsLoading(true)
    setTripStatus(null)
    try {
      if (tripsSlowTimerRef.current) {
        clearTimeout(tripsSlowTimerRef.current)
      }
      tripsSlowTimerRef.current = setTimeout(() => {
        if (tripsLoadRef.current === requestId) {
          setTripStatus("Trips are taking longer than expected.")
        }
      }, 3500)

      const data = await getTravelTrips()
      if (tripsLoadRef.current !== requestId) return
      setTrips(data)
      setTripStatus(null)
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load trips"
      if (tripsLoadRef.current === requestId) {
        setTrips([])
        setTripStatus(message)
      }
    } finally {
      if (tripsSlowTimerRef.current) {
        clearTimeout(tripsSlowTimerRef.current)
        tripsSlowTimerRef.current = null
      }
      if (tripsLoadRef.current === requestId) {
        setIsTripsLoading(false)
      }
    }
  }

  const loadCars = async () => {
    if (isAuthLoading || !user) return
    const startedAt = Date.now()
    setIsCarsLoading(true)
    try {
      const [carsData, brandsData, diaryEntries] = await Promise.all([
        getCars(),
        getCarBrands(),
        getCarDiaryEntries(),
      ])
      const diaryCarIds = new Set(diaryEntries.map((entry) => entry.carId))
      const diaryCars = carsData.filter((car) => diaryCarIds.has(car.id))
      setCars(diaryCars)
      setCarBrands(brandsData)
      setCarDiaryEntries(diaryEntries)
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load cars."
      setTripCarsStatus(message)
    } finally {
      setIsCarsLoading(false)
    }
  }

  const loadTripItinerary = async (tripId: string, fallbackDate: string) => {
    setIsTripItineraryLoading(true)
    setTripItineraryStatus(null)
    try {
      const events = await getTravelTripEvents(tripId)
      const normalized = events
        .map((event) => ({
          id: event.id,
          eventId: event.eventId,
          eventDate: event.eventDate ?? fallbackDate,
          drilldown: (event.drilldown as EventWithUsage["drilldown"]) ?? null,
        }))
        .sort((a, b) => a.eventDate.localeCompare(b.eventDate))
      setTripItinerary(normalized)
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load trip itinerary."
      setTripItineraryStatus(message)
    } finally {
      setIsTripItineraryLoading(false)
    }
  }

  const loadTripCars = async (tripId: string) => {
    setIsTripCarsLoading(true)
    setTripCarsStatus(null)
    try {
      const links = await getTravelTripCarLinks(tripId)
      setTripCarIds(links.map((link) => link.carId))
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load trip cars."
      setTripCarsStatus(message)
    } finally {
      setIsTripCarsLoading(false)
    }
  }

  const refreshTripRangeData = useCallback(async (trip: TravelTrip) => {
    setIsSummaryLoading(true)
    try {
      const [entries, locationTags] = await Promise.all([
        getEntriesForDateRange(trip.startDate, trip.endDate),
        getLocationTagsForRange(trip.startDate, trip.endDate),
      ])
      setTripEntries(entries as DailyEntry[])
      setTripLocationTags(locationTags)
    } catch (error) {
      console.error("Failed to refresh trip range data:", error)
    } finally {
      setIsSummaryLoading(false)
    }
  }, [])

  const loadPlaces = useCallback(async () => {
    if (isAuthLoading || !user || isPlacesLoading) return
    const requestId = placesLoadRef.current + 1
    placesLoadRef.current = requestId
    const startedAt = Date.now()
    setIsPlacesLoading(true)
    setTripPlacesStatus(null)
    try {
      if (placesSlowTimerRef.current) {
        clearTimeout(placesSlowTimerRef.current)
      }
      placesSlowTimerRef.current = setTimeout(() => {
        if (placesLoadRef.current === requestId) {
          setTripPlacesStatus("Places are taking longer than expected.")
        }
      }, 3500)

      const data = await getPlaces()
      if (placesLoadRef.current !== requestId) return
      setPlaces(data)
      setTripPlacesStatus(null)
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load places."
      if (placesLoadRef.current === requestId) {
        setTripPlacesStatus(message)
      }
    } finally {
      if (placesSlowTimerRef.current) {
        clearTimeout(placesSlowTimerRef.current)
        placesSlowTimerRef.current = null
      }
      if (placesLoadRef.current === requestId) {
        setIsPlacesLoading(false)
        setPlacesLoaded(true)
      }
    }
  }, [isAuthLoading, isPlacesLoading, user])

  useEffect(() => {
    if (isAuthLoading || !user) return
    void loadTrips()
    void loadCars()
  }, [isAuthLoading, user])

  useEffect(() => {
    if (!activeTrip) {
      setTripItinerary([])
      setTripItineraryStatus(null)
      setTripCarIds([])
      setTripCarsStatus(null)
      return
    }
    void loadTripItinerary(activeTrip.id, activeTrip.startDate)
    void loadTripCars(activeTrip.id)
  }, [activeTrip])

  useEffect(() => {
    if (!activeTrip) {
      setTripDraft(buildEmptyTripDraft(selectedDate))
      return
    }
    setTripDraft({
      name: activeTrip.name,
      startDate: activeTrip.startDate,
      endDate: activeTrip.endDate,
      tripType: activeTrip.tripType ?? "",
      rating: activeTrip.rating !== null && activeTrip.rating !== undefined ? String(activeTrip.rating) : "",
      notes: activeTrip.notes ?? "",
    })
  }, [activeTrip, selectedDate])

  useEffect(() => {
    if (!activeTrip) {
      setTripEntries([])
      setTripLocationTags([])
      return
    }
    let active = true
    const loadRange = async () => {
      setIsSummaryLoading(true)
      setTripEntries([])
      setTripLocationTags([])
      try {
        const [entries, locationTags] = await Promise.all([
          getEntriesForDateRange(activeTrip.startDate, activeTrip.endDate),
          getLocationTagsForRange(activeTrip.startDate, activeTrip.endDate),
        ])
        if (!active) return
        setTripEntries(entries as DailyEntry[])
        setTripLocationTags(locationTags)
      } catch (error) {
        console.error("Failed to load trip range data:", error)
      } finally {
        if (active) setIsSummaryLoading(false)
      }
    }
    void loadRange()
    return () => {
      active = false
    }
  }, [activeTrip])

  const selectedTripTravelEvents = useMemo(() => {
    if (!isSelectedDateWithinActiveTrip) return [] as EventWithUsage[]
    return tripItinerary
      .filter((item) => item.eventDate === selectedDateKey && Boolean(item.eventId))
      .map((item) => buildEventFromItineraryItem(item))
  }, [isSelectedDateWithinActiveTrip, selectedDateKey, tripItinerary])

  const travelEvents = useMemo(
    () =>
      isSelectedDateWithinActiveTrip
        ? selectedTripTravelEvents
        : entryEvents.filter((event) => travelEventIds.includes(event.id)),
    [entryEvents, isSelectedDateWithinActiveTrip, selectedTripTravelEvents, travelEventIds]
  )

  const getEventCategory = useCallback(
    (eventId: string) => eventCategoryMap.get(eventId) ?? "other",
    [eventCategoryMap]
  )

  const getTravelEventName = useCallback(
    (eventId: string) => {
      const mapped = travelEventMap.get(eventId)
      if (mapped) return mapped
      if (!eventId) return "Travel event"
      const uuidPattern =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      if (uuidPattern.test(eventId)) return "Travel event"
      const cleaned = eventId.replace(/[_-]+/g, " ").trim()
      if (!cleaned) return "Travel event"
      return cleaned.replace(/\b\w/g, (match) => match.toUpperCase())
    },
    [travelEventMap]
  )

  const getTravelEventLabel = (event: EventWithUsage) => {
    const name = getTravelEventName(event.id)
    const drilldown = event.drilldown
    if (!drilldown) return name
    if (drilldown.type === "lodging") {
      if (!placesLoaded) return "Stay"
      const value = drilldown.value as { placeId?: string | null }
      const placeLabel = value?.placeId ? getPlaceLabelFromId(value.placeId) : null
      return placeLabel ? `Stay: ${placeLabel}` : name
    }
    if (drilldown.type === "road_trip") {
      if (!placesLoaded) return "Road trip"
      const value = drilldown.value as {
        start?: string | null
        end?: string | null
        stops?: Array<string | null>
      }
      const startLabel = value?.start ? getPlaceLabelFromId(value.start) : null
      const endLabel = value?.end ? getPlaceLabelFromId(value.end) : null
      const stopCount = (value?.stops ?? []).filter(Boolean).length
      if (startLabel || endLabel) {
        const base = `Road trip: ${startLabel ?? "Start"} → ${endLabel ?? "End"}`
        return stopCount > 0 ? `${base} · ${stopCount} stop${stopCount === 1 ? "" : "s"}` : base
      }
      return name
    }
    if (drilldown.type === "flight") {
      if (!placesLoaded) {
        const value = drilldown.value as { legs?: Array<{ from?: string | null; to?: string | null }> }
        const legCount = value?.legs?.length ?? 0
        return legCount > 0 ? `Flight · ${legCount} leg${legCount === 1 ? "" : "s"}` : "Flight"
      }
      const value = drilldown.value as { legs?: Array<{ from?: string | null; to?: string | null }> }
      const legCount = value?.legs?.length ?? 0
      if (legCount > 0) {
        return `Flight · ${legCount} leg${legCount === 1 ? "" : "s"}`
      }
      return name
    }
    return name
  }

  const getTravelChipTone = (event: EventWithUsage) => {
    if (event.id === "flight") {
      return "border-sky-500/40 bg-sky-500/15 text-sky-100"
    }
    if (event.id === "road_trip") {
      return "border-teal-500/40 bg-teal-500/15 text-teal-100"
    }
    if (LODGING_EVENT_IDS.has(event.id) || event.drilldown?.type === "lodging") {
      return "border-amber-500/40 bg-amber-500/15 text-amber-100"
    }
    return "border-white/10 bg-black/70 text-foreground"
  }

  const getCategoryChipTone = (category: string) => {
    switch (category) {
      case "physical_activity":
        return "border-cyan-500/40 bg-cyan-500/15 text-cyan-100"
      case "health":
        return "border-emerald-500/40 bg-emerald-500/15 text-emerald-100"
      case "social":
        return "border-blue-500/40 bg-blue-500/15 text-blue-100"
      case "habit":
        return "border-orange-500/40 bg-orange-500/15 text-orange-100"
      case "vice":
        return "border-rose-500/40 bg-rose-500/15 text-rose-100"
      default:
        return "border-white/10 bg-black/70 text-muted-foreground"
    }
  }

  const mergedTripEntries = useMemo(() => {
    if (!activeTrip) return [] as DailyEntry[]
    if (tripItinerary.length === 0) return tripEntries

    const dailyEntriesByDate = new Map<string, DailyEntry>(
      tripEntries
        .filter((entry) => Boolean(entry.date))
        .map((entry) => [entry.date, entry])
    )
    const itineraryByDate = new Map<string, EventWithUsage[]>()

    tripItinerary.forEach((item) => {
      if (!item.eventId) return
      const event = buildEventFromItineraryItem(item)
      getItineraryItemDates(item).forEach((dateKey) => {
        if (dateKey < activeTrip.startDate || dateKey > activeTrip.endDate) return
        const existing = itineraryByDate.get(dateKey) ?? []
        itineraryByDate.set(
          dateKey,
          [...existing.filter((existingEvent) => existingEvent.id !== event.id), event]
        )
      })
    })

    const allDates = new Set<string>([
      ...Array.from(dailyEntriesByDate.keys()),
      ...Array.from(itineraryByDate.keys()),
    ])

    return Array.from(allDates)
      .sort((a, b) => a.localeCompare(b))
      .map((dateKey) => {
        const baseEntry = dailyEntriesByDate.get(dateKey)
        const baseEvents = ((baseEntry?.events ?? []) as EventWithUsage[]).filter(
          (event) => !travelEventIdSet.has(event.id)
        )
        const travelEventsForDate = itineraryByDate.get(dateKey) ?? []
        return {
          ...(baseEntry ?? { date: dateKey }),
          date: dateKey,
          events: [...baseEvents, ...travelEventsForDate] as DailyEntry["events"],
        } as DailyEntry
      })
  }, [activeTrip, travelEventIdSet, tripEntries, tripItinerary])

  const tripSummary: TripSummary | null = useMemo(() => {
    if (!activeTrip) return null
    const start = new Date(`${activeTrip.startDate}T00:00:00`)
    const end = new Date(`${activeTrip.endDate}T00:00:00`)
    const dayCount =
      Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())
        ? 0
        : Math.floor((end.getTime() - start.getTime()) / MS_PER_DAY) + 1
    const travelSet = travelEventIdSet
    const movementSet = movementEventIdSet
    const categoryTotals = new Map<string, number>()
    const categoryEvents = new Map<string, Map<string, number>>()
    let dailyMovementDays = 0
    let dailyTravelEvents = 0

    mergedTripEntries.forEach((entry) => {
      const eventsForDay = (entry.events as EventWithUsage[]) ?? []
      const dayTravelEvents = eventsForDay.filter((event) => travelSet.has(event.id))
      const dayMovementEvents = eventsForDay.filter((event) => movementSet.has(event.id))
      if (dayTravelEvents.length > 0) {
        dailyTravelEvents += dayTravelEvents.length
      }
      if (dayMovementEvents.length > 0) {
        dailyMovementDays += 1
      }
      eventsForDay.forEach((event) => {
        if (event.id === "vacation") return
        const category = getEventCategory(event.id)
        const total = categoryTotals.get(category) ?? 0
        categoryTotals.set(category, total + 1)
        const eventMap = categoryEvents.get(category) ?? new Map<string, number>()
        eventMap.set(event.id, (eventMap.get(event.id) ?? 0) + 1)
        categoryEvents.set(category, eventMap)
      })
    })

    const categoryList = Array.from(categoryTotals.entries())
      .filter(([, count]) => count > 0)
      .sort((a, b) => {
        const aIndex = CATEGORY_PRIORITY.indexOf(a[0])
        const bIndex = CATEGORY_PRIORITY.indexOf(b[0])
        const safeA = aIndex === -1 ? CATEGORY_PRIORITY.length : aIndex
        const safeB = bIndex === -1 ? CATEGORY_PRIORITY.length : bIndex
        if (safeA !== safeB) return safeA - safeB
        return b[1] - a[1]
      })
      .slice(0, MAX_ROLLUP_CATEGORIES)

    const eventGroups = categoryList
      .map(([category]) => {
        const eventMap = categoryEvents.get(category) ?? new Map<string, number>()
        const events = Array.from(eventMap.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, MAX_EVENTS_PER_CATEGORY)
          .map(([id, count]) => ({ id, count }))
        return {
          category,
          label: CATEGORY_LABELS[category] ?? "Other",
          events,
        }
      })
      .filter((group) => group.events.length > 0)

    const itineraryTravelItems = tripItinerary.filter((item) => travelSet.has(item.eventId))
    const itineraryMovementItems = tripItinerary.filter((item) => movementSet.has(item.eventId))
    const itineraryMovementDates = new Set(
      itineraryMovementItems.map((item) => item.eventDate).filter(Boolean)
    )
    const hasItineraryMovement = itineraryMovementItems.length > 0
    const travelDays = hasItineraryMovement ? itineraryMovementDates.size : dailyMovementDays
    const travelEvents = itineraryTravelItems.length > 0 ? itineraryTravelItems.length : dailyTravelEvents

    const locationCounts = new Map<string, number>()
    tripLocationTags.forEach((tag) => {
      if (!tag.place_id) return
      locationCounts.set(tag.place_id, (locationCounts.get(tag.place_id) ?? 0) + 1)
    })
    let topLocations = Array.from(locationCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([id, count]) => ({ id, count }))
    const uniqueLocations = new Set(tripLocationTags.map((tag) => tag.place_id).filter(Boolean))
    if (topLocations.length === 0 && tripLocationIds.length > 0) {
      topLocations = tripLocationIds.slice(0, 8).map((id) => ({ id, count: 1 }))
    }
    const uniqueLocationCount =
      uniqueLocations.size > 0 ? uniqueLocations.size : tripLocationIds.length

    return {
      days: dayCount,
      travelDays,
      travelEvents,
      uniqueLocations: uniqueLocationCount,
      eventGroups,
      topLocations,
    }
  }, [
    activeTrip,
    getEventCategory,
    movementEventIdSet,
    travelEventIdSet,
    mergedTripEntries,
    tripItinerary,
    tripLocationIds,
    tripLocationTags,
  ])

  const travelRatio = useMemo(() => {
    if (!tripSummary || tripSummary.days === 0) return 0
    return Math.min(1, Math.max(0, tripSummary.travelDays / tripSummary.days))
  }, [tripSummary])

  const hasVacationTag = useMemo(() => {
    return mergedTripEntries.some((entry) =>
      ((entry.events as EventWithUsage[]) ?? []).some((event) => event.id === "vacation")
    )
  }, [mergedTripEntries])

  const showDailyTravel = Boolean(activeTrip && isTripActiveNow)

  const tripTimeline = useMemo(() => {
    if (!activeTrip || mergedTripEntries.length === 0) return []
    const travelSet = travelEventIdSet
    const locationMap = new Map<string, Map<string, number>>()
    tripLocationTags.forEach((tag) => {
      if (!tag.date || !tag.place_id) return
      const current = locationMap.get(tag.date) ?? new Map<string, number>()
      current.set(tag.place_id, (current.get(tag.place_id) ?? 0) + 1)
      locationMap.set(tag.date, current)
    })

    return mergedTripEntries
      .map((entry) => {
        const events = ((entry.events ?? []) as EventWithUsage[]).filter(
          (event) => event.id !== "vacation"
        )
        const travelEventsForDay = events.filter((event) => travelSet.has(event.id))
        const categoryMap = new Map<string, EventWithUsage[]>()
        events.forEach((event) => {
          if (travelSet.has(event.id)) return
          const category = getEventCategory(event.id)
          const existing = categoryMap.get(category) ?? []
          categoryMap.set(category, [...existing, event])
        })
        const categoryBlocks = TIMELINE_CATEGORY_ORDER.map((category) => ({
          category,
          events: categoryMap.get(category) ?? [],
        })).filter((block) => block.events.length > 0)
        const locationCounts = locationMap.get(entry.date)
        const locationIds = locationCounts
          ? Array.from(locationCounts.entries())
              .sort((a, b) => b[1] - a[1])
              .map(([id]) => id)
          : []
        return {
          date: entry.date,
          travelEvents: travelEventsForDay,
          categoryBlocks,
          locationIds,
        }
      })
      .filter(
        (day) =>
          day.travelEvents.length > 0 || day.categoryBlocks.length > 0 || day.locationIds.length > 0
      )
  }, [activeTrip, getEventCategory, mergedTripEntries, travelEventIdSet, tripLocationTags])

  const lodgingRanges = useMemo(() => {
    if (!activeTrip || mergedTripEntries.length === 0) return []
    const ranges = new Map<
      string,
      { id: string; startDate: string; endDate: string; placeId: string | null; eventId: string }
    >()
    mergedTripEntries.forEach((entry) => {
      const events = (entry.events ?? []) as EventWithUsage[]
      events.forEach((event) => {
        if (event.drilldown?.type !== "lodging") return
        const value = event.drilldown.value as { placeId?: string | null; startDate?: string | null; endDate?: string | null }
        const startDate = value?.startDate ?? entry.date
        const endDate = value?.endDate ?? entry.date
        const placeId = value?.placeId ?? null
        if (!startDate || !endDate) return
        const key = `${placeId ?? "stay"}|${startDate}|${endDate}`
        if (!ranges.has(key)) {
          ranges.set(key, {
            id: key,
            startDate,
            endDate,
            placeId,
            eventId: event.id,
          })
        }
      })
    })
    return Array.from(ranges.values()).sort((a, b) => a.startDate.localeCompare(b.startDate))
  }, [activeTrip, mergedTripEntries])

  const scheduleDays = useMemo(() => {
    if (!activeTrip || mergedTripEntries.length === 0) return []
    const travelSet = travelEventIdSet
    const locationMap = new Map<string, Map<string, number>>()
    tripLocationTags.forEach((tag) => {
      if (!tag.date || !tag.place_id) return
      const current = locationMap.get(tag.date) ?? new Map<string, number>()
      current.set(tag.place_id, (current.get(tag.place_id) ?? 0) + 1)
      locationMap.set(tag.date, current)
    })

    return mergedTripEntries
      .map((entry) => {
        const events = ((entry.events ?? []) as EventWithUsage[]).filter(
          (event) => event.id !== "vacation"
        )
        const travelEvents = events.filter(
          (event) =>
            travelSet.has(event.id) &&
            !LODGING_EVENT_IDS.has(event.id) &&
            event.drilldown?.type !== "lodging"
        )
        const categoryMap = new Map<string, EventWithUsage[]>()
        events.forEach((event) => {
          if (travelSet.has(event.id)) return
          const category = getEventCategory(event.id)
          const existing = categoryMap.get(category) ?? []
          categoryMap.set(category, [...existing, event])
        })
        const movementEvents = categoryMap.get("physical_activity") ?? []
        const signalBlocks = TIMELINE_CATEGORY_ORDER.filter((category) => category !== "physical_activity")
          .map((category) => ({
            category,
            events: categoryMap.get(category) ?? [],
          }))
          .filter((block) => block.events.length > 0)
        const locationCounts = locationMap.get(entry.date)
        const locationIds = locationCounts
          ? Array.from(locationCounts.entries())
              .sort((a, b) => b[1] - a[1])
              .map(([id]) => id)
          : []
        return {
          date: entry.date,
          travelEvents,
          movementEvents,
          signalBlocks,
          locationIds,
        }
      })
      .filter(
        (day) =>
          day.travelEvents.length > 0 ||
          day.movementEvents.length > 0 ||
          day.signalBlocks.length > 0 ||
          day.locationIds.length > 0
      )
  }, [activeTrip, getEventCategory, mergedTripEntries, travelEventIdSet, tripLocationTags])

  const formatCarLabel = useCallback((car: Car) => {
    const brand = carBrandMap.get(car.brandId) ?? car.brandId
    const trim = car.trim ? ` ${car.trim}` : ""
    const yearEnd =
      car.modelYearEnd && car.modelYearEnd !== car.modelYearStart ? `–${car.modelYearEnd}` : ""
    const years = `${car.modelYearStart}${yearEnd}`
    return `${brand} ${car.model}${trim} (${years})`
  }, [carBrandMap])

  const formatLinkedCarLine = useCallback(
    (car: Car, entry?: CarDiaryEntry | null) => {
      const brand = carBrandMap.get(car.brandId) ?? car.brandId
      const trim = car.trim ? ` ${car.trim}` : ""
      const year = entry?.vehicleYear ?? car.modelYearStart
      return `${year} ${brand} ${car.model}${trim}`.trim()
    },
    [carBrandMap]
  )

  const linkedCars = useMemo(() => {
    return tripCarIds
      .map((carId) => ({
        carId,
        car: carById.get(carId) ?? null,
        diaryEntry: carDiaryByCarId.get(carId) ?? null,
      }))
      .filter((item) => Boolean(item.car))
  }, [carById, carDiaryByCarId, tripCarIds])

  const filteredCars = useMemo(() => {
    const term = carSearch.trim().toLowerCase()
    const sorted = [...cars].sort((a, b) => formatCarLabel(a).localeCompare(formatCarLabel(b)))
    if (!term) return sorted
    return sorted.filter((car) => formatCarLabel(car).toLowerCase().includes(term))
  }, [carSearch, cars, formatCarLabel])

  const visibleSuggestions = useMemo(() => {
    if (tripSuggestions.length === 0) return []
    return tripSuggestions.filter((suggestion) => {
      return !trips.some(
        (trip) =>
          suggestion.startDate <= trip.endDate && suggestion.endDate >= trip.startDate
      )
    })
  }, [tripSuggestions, trips])

  const buildTripSuggestions = useCallback(
    (entries: EntryEventSnapshot[]) => {
      const travelSet = travelEventIdSet
      const suggestions: TripSuggestion[] = []
      const seen = new Set<string>()
      let current: {
        startDate: string
        endDate: string
        lodgingDays: number
        lodgingCounts: { hotel: number; airbnb: number }
        travelEventCount: number
        placeCounts: Map<string, number>
        hasFlight: boolean
        hasRoadTrip: boolean
      } | null = null

      const finalize = () => {
        if (!current) return
        const key = `${current.startDate}|${current.endDate}`
        if (!seen.has(key)) {
          const placeId =
            Array.from(current.placeCounts.entries())
              .sort((a, b) => b[1] - a[1])
              .map(([id]) => id)[0] ?? null
          suggestions.push({
            id: key,
            startDate: current.startDate,
            endDate: current.endDate,
            days: getDayCount(current.startDate, current.endDate),
            lodgingDays: current.lodgingDays,
            lodgingCounts: current.lodgingCounts,
            travelEventCount: current.travelEventCount,
            placeId,
            hasFlight: current.hasFlight,
            hasRoadTrip: current.hasRoadTrip,
          })
          seen.add(key)
        }
        current = null
      }

      const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date))
      sorted.forEach((entry) => {
        if (!entry.date) return
        const events = (entry.events ?? []) as EventWithUsage[]
        const travelEvents = events.filter((event) => travelSet.has(event.id))
        const lodgingEvents = events.filter((event) => LODGING_EVENT_IDS.has(event.id))
        const isTravelDay = travelEvents.length > 0
        const isLodgingDay = lodgingEvents.length > 0
        const hasFlightEvent = travelEvents.some((event) => event.id === "flight")
        const hasRoadTripEvent = travelEvents.some((event) => event.id === "road_trip")
        const isAnchorDay = isLodgingDay || hasFlightEvent || hasRoadTripEvent

        if (!current) {
          if (!isAnchorDay) return
          current = {
            startDate: entry.date,
            endDate: entry.date,
            lodgingDays: 0,
            lodgingCounts: { hotel: 0, airbnb: 0 },
            travelEventCount: 0,
            placeCounts: new Map<string, number>(),
            hasFlight: false,
            hasRoadTrip: false,
          }
        } else {
          const gap = getDayDiff(current.endDate, entry.date)
          if (gap <= 1 && isTravelDay) {
            current.endDate = entry.date
          } else {
            finalize()
            if (!isAnchorDay) return
            current = {
              startDate: entry.date,
              endDate: entry.date,
              lodgingDays: 0,
              lodgingCounts: { hotel: 0, airbnb: 0 },
              travelEventCount: 0,
              placeCounts: new Map<string, number>(),
              hasFlight: false,
              hasRoadTrip: false,
            }
          }
        }

        if (!current) return
        const currentCluster = current

        if (isLodgingDay) {
          currentCluster.lodgingDays += 1
          lodgingEvents.forEach((event) => {
            if (event.id === "hotel") currentCluster.lodgingCounts.hotel += 1
            if (event.id === "airbnb") currentCluster.lodgingCounts.airbnb += 1
            if (event.drilldown?.type === "lodging") {
              const value = event.drilldown.value as { placeId?: string | null }
              if (value?.placeId) {
                currentCluster.placeCounts.set(
                  value.placeId,
                  (currentCluster.placeCounts.get(value.placeId) ?? 0) + 1
                )
              }
            }
          })
        }

        travelEvents.forEach((event) => {
          currentCluster.travelEventCount += 1
          if (event.id === "flight") currentCluster.hasFlight = true
          if (event.id === "road_trip") currentCluster.hasRoadTrip = true
          if (event.drilldown?.type === "road_trip") {
            const value = event.drilldown.value as { start?: string | null; end?: string | null }
            const placeId = value?.end ?? value?.start ?? null
            if (placeId) {
              currentCluster.placeCounts.set(placeId, (currentCluster.placeCounts.get(placeId) ?? 0) + 1)
            }
          }
          if (event.drilldown?.type === "flight") {
            const value = event.drilldown.value as {
              legs?: Array<{ from?: string | null; to?: string | null }>
            }
            const legs = value?.legs ?? []
            const lastLeg = legs[legs.length - 1]
            const placeId = lastLeg?.to ?? legs[0]?.from ?? null
            if (placeId) {
              currentCluster.placeCounts.set(placeId, (currentCluster.placeCounts.get(placeId) ?? 0) + 1)
            }
          }
        })
      })

      finalize()
      return suggestions
    },
    [travelEventIdSet]
  )

  const buildFuturePlanClusters = useCallback(
    (entries: EntryEventSnapshot[]) => {
      const travelSet = travelEventIdSet
      const clusters: FuturePlanCluster[] = []
      let current: {
        startDate: string
        endDate: string
        dates: string[]
        eventCounts: Map<string, number>
        placeCounts: Map<string, number>
        hasFlight: boolean
        hasRoadTrip: boolean
        hasLodging: boolean
      } | null = null

      const finalize = () => {
        if (!current) return
        const placeId =
          Array.from(current.placeCounts.entries())
            .sort((a, b) => b[1] - a[1])
            .map(([id]) => id)[0] ?? null
        const eventCounts = Array.from(current.eventCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([id, count]) => ({ id, count }))
        clusters.push({
          id: `${current.startDate}-${current.endDate}-${clusters.length}`,
          startDate: current.startDate,
          endDate: current.endDate,
          dates: current.dates,
          eventCounts,
          placeId,
          hasFlight: current.hasFlight,
          hasRoadTrip: current.hasRoadTrip,
          hasLodging: current.hasLodging,
        })
        current = null
      }

      const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date))
      sorted.forEach((entry) => {
        if (!entry.date) return
        const events = (entry.events ?? []) as EventWithUsage[]
        const travelEvents = events.filter((event) => travelSet.has(event.id))
        if (travelEvents.length === 0) return

        if (!current) {
          current = {
            startDate: entry.date,
            endDate: entry.date,
            dates: [],
            eventCounts: new Map<string, number>(),
            placeCounts: new Map<string, number>(),
            hasFlight: false,
            hasRoadTrip: false,
            hasLodging: false,
          }
        } else {
          const gap = getDayDiff(current.endDate, entry.date)
          if (gap > FUTURE_CLUSTER_GAP_DAYS) {
            finalize()
            current = {
              startDate: entry.date,
              endDate: entry.date,
              dates: [],
              eventCounts: new Map<string, number>(),
              placeCounts: new Map<string, number>(),
              hasFlight: false,
              hasRoadTrip: false,
              hasLodging: false,
            }
          }
        }

        if (!current) return
        const currentCluster = current
        currentCluster.endDate = entry.date
        currentCluster.dates.push(entry.date)

        travelEvents.forEach((event) => {
          currentCluster.eventCounts.set(event.id, (currentCluster.eventCounts.get(event.id) ?? 0) + 1)
          if (event.id === "flight") currentCluster.hasFlight = true
          if (event.id === "road_trip") currentCluster.hasRoadTrip = true
          if (LODGING_EVENT_IDS.has(event.id)) currentCluster.hasLodging = true

          if (event.drilldown?.type === "lodging") {
            const value = event.drilldown.value as { placeId?: string | null }
            const placeId = value?.placeId ?? null
            if (placeId) {
              currentCluster.placeCounts.set(placeId, (currentCluster.placeCounts.get(placeId) ?? 0) + 1)
            }
          }
          if (event.drilldown?.type === "road_trip") {
            const value = event.drilldown.value as { start?: string | null; end?: string | null }
            const placeId = value?.end ?? value?.start ?? null
            if (placeId) {
              currentCluster.placeCounts.set(placeId, (currentCluster.placeCounts.get(placeId) ?? 0) + 1)
            }
          }
          if (event.drilldown?.type === "flight") {
            const value = event.drilldown.value as {
              legs?: Array<{ from?: string | null; to?: string | null }>
            }
            const legs = value?.legs ?? []
            const lastLeg = legs[legs.length - 1]
            const placeId = lastLeg?.to ?? legs[0]?.from ?? null
            if (placeId) {
              currentCluster.placeCounts.set(placeId, (currentCluster.placeCounts.get(placeId) ?? 0) + 1)
            }
          }
        })
      })

      finalize()
      return clusters
    },
    [travelEventIdSet]
  )

  const isDateWithinTripRange = useCallback(
    (dateKey: string) => {
      return trips.some((trip) => dateKey >= trip.startDate && dateKey <= trip.endDate)
    },
    [trips]
  )

  const scanFuturePlans = useCallback(async () => {
    const todayKey = formatDateForDB(new Date())
    const futureEnd = new Date()
    futureEnd.setFullYear(futureEnd.getFullYear() + 5)
    const endKey = formatDateForDB(futureEnd)
    const snapshots = await getEntryEventSnapshots(todayKey, endKey)
    return (snapshots as EntryEventSnapshot[]).filter((entry) => {
      if (!entry.events || entry.events.length === 0) return false
      if (entry.date < todayKey) return false
      const hasTravel = entry.events.some((event) => travelEventIdSet.has(event.id))
      if (!hasTravel) return false
      return !isDateWithinTripRange(entry.date)
    })
  }, [isDateWithinTripRange, travelEventIdSet])

  const applyFuturePlanResults = useCallback(
    (entries: EntryEventSnapshot[]) => {
      setFuturePlans(entries)
      setFuturePlanClusters(buildFuturePlanClusters(entries))
    },
    [buildFuturePlanClusters]
  )

  const getPlaceLabelFromId = (placeId: string): string => {
    const place = placeMap.get(placeId)
    if (!place) return "Unknown place"
    if (place.place_type === "city") {
      let cursor: PlaceRow | undefined = place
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
      return stateName ? `${place.name}, ${stateName}` : place.name
    }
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
    const cityLabel = city ? getPlaceLabelFromId(city.id) : null
    if (cityLabel && place.place_type !== "state") {
      return `${place.name}, ${cityLabel}`
    }
    return cityLabel ?? place.name
  }

  const getPlaceLabel = (placeId: string) => {
    if (!placeMap.has(placeId)) {
      return placesLoaded ? "Unknown place" : "Loading..."
    }
    return getPlaceLabelFromId(placeId)
  }

  useEffect(() => {
    if (isAuthLoading || !user) return
    if (placesLoaded || isPlacesLoading) return
    void loadPlaces()
  }, [isAuthLoading, isPlacesLoading, placesLoaded, loadPlaces, user])

  useEffect(() => {
    if (!activeTripId) {
      setTripLocationIds([])
      setTripLocationsStatus(null)
      return
    }
    let active = true
    const loadTripLocations = async () => {
      setIsTripLocationsLoading(true)
      setTripLocationsStatus(null)
      try {
        const locations = await getTravelTripLocations(activeTripId)
        if (!active) return
        setTripLocationIds(locations.map((location) => location.placeId).filter(Boolean) as string[])
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to load trip locations."
        if (active) setTripLocationsStatus(message)
      } finally {
        if (active) setIsTripLocationsLoading(false)
      }
    }
    void loadTripLocations()
    return () => {
      active = false
    }
  }, [activeTripId])

  const handleTripDraftChange = (key: keyof TripDraft, value: string) => {
    setTripDraft((prev) => ({ ...prev, [key]: value }))
  }

  const handleTripSelect = (trip: TravelTrip) => {
    setActiveTripId(trip.id)
  }

  const handleTripReset = () => {
    pendingRoadTripComposerRef.current = null
    setActiveTripId(null)
    setTripDraft(buildEmptyTripDraft(selectedDate))
    setActiveSection("overview")
    setTripStatus(null)
  }

  const handleRoadTripReset = () => {
    openRoadTripComposer(selectedDateKey)
  }

  const handleTripSave = async () => {
    if (!tripDraft.name.trim()) {
      setTripStatus("Trip name is required.")
      return
    }
    if (!tripDraft.startDate || !tripDraft.endDate) {
      setTripStatus("Trip start and end dates are required.")
      return
    }
    setIsTripSaving(true)
    setTripStatus(null)
    const ratingValue = tripDraft.rating.trim() ? Number(tripDraft.rating) : null
    const payload = {
      name: tripDraft.name.trim(),
      startDate: tripDraft.startDate,
      endDate: tripDraft.endDate,
      tripType: tripDraft.tripType || null,
      rating: Number.isFinite(ratingValue) ? ratingValue : null,
      notes: tripDraft.notes.trim() || null,
    }
    try {
      const next = activeTripId
        ? await updateTravelTrip(activeTripId, payload)
        : await createTravelTrip(payload)
      if (!activeTripId && payload.tripType === "road_trip") {
        pendingRoadTripComposerRef.current = { tripId: next.id, dateKey: next.startDate }
        setActiveSection("schedule")
      }
      setActiveTripId(next.id)
      await loadTrips()
      setTripStatus(activeTripId ? "Trip updated." : "Trip created.")
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to save trip."
      setTripStatus(message)
    } finally {
      setIsTripSaving(false)
    }
  }

  const handleTripDelete = async () => {
    if (!activeTripId) return
    const confirmDelete = window.confirm("Delete this trip?")
    if (!confirmDelete) return
    setIsTripSaving(true)
    setTripStatus(null)
    try {
      await deleteTravelTrip(activeTripId)
      setActiveTripId(null)
      setTripDraft(buildEmptyTripDraft(selectedDate))
      await loadTrips()
      setTripStatus("Trip deleted.")
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to delete trip."
      setTripStatus(message)
    } finally {
      setIsTripSaving(false)
    }
  }

  const handleScanSuggestions = async () => {
    setIsSuggestionsLoading(true)
    setSuggestionsStatus(null)
    try {
      const firstDate = await getFirstEntryDate()
      if (!firstDate) {
        setTripSuggestions([])
        setSuggestionsStatus("No entries found to scan.")
        return
      }
      const todayKey = formatDateForDB(new Date())
      const snapshots = await getEntryEventSnapshots(firstDate, todayKey)
      const suggestions = buildTripSuggestions(snapshots as EntryEventSnapshot[])
      setTripSuggestions(suggestions)
      if (suggestions.length === 0) {
        setSuggestionsStatus("No travel clusters found yet.")
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to scan travel history."
      setSuggestionsStatus(message)
    } finally {
      setIsSuggestionsLoading(false)
    }
  }

  const getSuggestionTripType = (suggestion: TripSuggestion): TravelTripType | "" => {
    if (suggestion.hasFlight && suggestion.hasRoadTrip) return "mixed"
    if (suggestion.hasFlight) return "flight"
    if (suggestion.hasRoadTrip) return "road_trip"
    return ""
  }

  const handleUseSuggestion = (suggestion: TripSuggestion) => {
    const placeLabel = suggestion.placeId ? getPlaceLabelFromId(suggestion.placeId) : null
    const name = placeLabel ? `Trip: ${placeLabel}` : `Trip ${suggestion.startDate} → ${suggestion.endDate}`
    setActiveTripId(null)
    setTripDraft({
      name,
      startDate: suggestion.startDate,
      endDate: suggestion.endDate,
      tripType: getSuggestionTripType(suggestion),
      rating: "",
      notes: "",
    })
    if (suggestion.placeId) {
      setTripLocationIds([suggestion.placeId])
    }
    setTripStatus("Suggestion applied. Save to create the trip.")
  }

  const handleCreateTripFromSuggestion = async (suggestion: TripSuggestion) => {
    setSuggestionCreatingId(suggestion.id)
    setSuggestionsStatus(null)
    const placeLabel = suggestion.placeId ? getPlaceLabelFromId(suggestion.placeId) : null
    const name = placeLabel ? `Trip: ${placeLabel}` : `Trip ${suggestion.startDate} → ${suggestion.endDate}`
    const payload = {
      name,
      startDate: suggestion.startDate,
      endDate: suggestion.endDate,
      tripType: getSuggestionTripType(suggestion) || null,
      rating: null,
      notes: null,
    }
    try {
      const created = await createTravelTrip(payload)
      if (suggestion.placeId) {
        await setTravelTripLocations(created.id, [{ placeId: suggestion.placeId }])
      }
      await loadTrips()
      setActiveTripId(created.id)
      setTripStatus("Trip created from suggestion.")
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to create trip from suggestion."
      setSuggestionsStatus(message)
    } finally {
      setSuggestionCreatingId(null)
    }
  }

  const handleScanFuturePlans = async () => {
    setIsFuturePlansLoading(true)
    setFuturePlansStatus(null)
    try {
      if (isTripsLoading) {
        setFuturePlans([])
        setFuturePlanClusters([])
        setFuturePlansStatus("Trips are still loading. Try again in a moment.")
        return
      }
      const orphan = await scanFuturePlans()
      applyFuturePlanResults(orphan)
      if (orphan.length === 0) {
        setFuturePlansStatus("No orphan future plans found.")
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to scan future plans."
      setFuturePlansStatus(message)
    } finally {
      setIsFuturePlansLoading(false)
    }
  }

  const clearTravelTagsForDates = async (dates: string[], eventIds?: string[]) => {
    const unique = Array.from(new Set(dates))
    const removeSet = eventIds ? new Set(eventIds) : travelEventIdSet
    await Promise.all(
      unique.map(async (dateKey) => {
        const [entry] = await getEntriesForDateRange(dateKey, dateKey)
        if (!entry) return
        const existingEvents = (entry?.events ?? []) as EventWithUsage[]
        const remaining = existingEvents.filter((event) => !removeSet.has(event.id))
        await updateEntryByDate(dateKey, { events: remaining })
      })
    )
  }

  const handleClearFuturePlans = async (dates?: string[], eventIds?: string[]) => {
    const targetDates = dates ?? futurePlans.map((entry) => entry.date)
    if (targetDates.length === 0) return
    setIsFuturePlansClearing(true)
    setFuturePlansStatus(null)
    try {
      await clearTravelTagsForDates(targetDates, eventIds)
      const updated = await scanFuturePlans()
      applyFuturePlanResults(updated)
      setFuturePlansStatus(
        eventIds?.length
          ? "Cleared selected travel tags for future plans."
          : "Cleared travel tags for future plans."
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to clear future plans."
      setFuturePlansStatus(message)
    } finally {
      setIsFuturePlansClearing(false)
    }
  }

  const handleJumpToTripStart = () => {
    if (!activeTrip) return
    const next = dateStringToDate(activeTrip.startDate)
    if (!Number.isNaN(next.getTime())) {
      setSelectedDate(next)
    }
  }

  const handleTripLocationsChange = (nextIds: string[]) => {
    setTripLocationIds(nextIds)
    setTripLocationsStatus(null)
  }

  const handleTripLocationsSave = async () => {
    if (!activeTripId) return
    setIsTripLocationsSaving(true)
    setTripLocationsStatus(null)
    try {
      await setTravelTripLocations(
        activeTripId,
        tripLocationIds.map((placeId) => ({ placeId }))
      )
      setTripLocationsStatus("Trip locations saved.")
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to save trip locations."
      setTripLocationsStatus(message)
    } finally {
      setIsTripLocationsSaving(false)
    }
  }

  const openRoadTripEditor = (item: TripItineraryItem) => {
    setActiveRoadTripItemId(item.id)
    setTripItinerary((prev) =>
      prev.map((current) => {
        if (current.id !== item.id || current.eventId !== "road_trip") return current
        if (current.drilldown?.type === "road_trip") return current
        return {
          ...current,
          drilldown: buildRoadTripDrilldown(),
        }
      })
    )
    setTripItineraryStatus((prev) => prev ?? "Road trip route ready to edit below.")
  }

  const updateRoadTripItem = (itemId: string, next: Partial<RoadTripDrilldownValue>) => {
    setTripItinerary((prev) =>
      prev.map((current) => {
        if (current.id !== itemId) return current
        const currentValue = getRoadTripValueFromItem(current)
        return {
          ...current,
          eventId: "road_trip",
          drilldown: buildRoadTripDrilldown({
            start: next.start ?? currentValue.start,
            end: next.end ?? currentValue.end,
            stops: next.stops ?? currentValue.stops,
            durationHours: next.durationHours ?? currentValue.durationHours,
          }),
        }
      })
    )
    setTripItineraryStatus(null)
  }

  const moveRoadTripStop = (itemId: string, fromIndex: number, direction: "up" | "down") => {
    const offset = direction === "up" ? -1 : 1
    const toIndex = fromIndex + offset
    if (toIndex < 0 || toIndex >= activeRoadTripValue.stops.length) return
    const nextStops = [...activeRoadTripValue.stops]
    const [moved] = nextStops.splice(fromIndex, 1)
    nextStops.splice(toIndex, 0, moved)
    updateRoadTripItem(itemId, { stops: nextStops })
  }

  const handleItineraryItemChange = (itemId: string, updates: Partial<TripItineraryItem>) => {
    setTripItinerary((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item
        const next = { ...item, ...updates }
        if (updates.eventId && updates.eventId !== item.eventId && updates.drilldown === undefined) {
          next.drilldown = updates.eventId === "road_trip" ? buildRoadTripDrilldown() : null
        }
        return next
      })
    )
    if (updates.eventId) {
      if (updates.eventId === "road_trip") {
        setActiveRoadTripItemId(itemId)
      } else if (activeRoadTripItemId === itemId) {
        setActiveRoadTripItemId(null)
      }
    }
    setTripItineraryStatus(null)
  }

  const openItineraryEditor = useCallback(
    (item: TripItineraryItem) => {
      setItineraryEditingId(item.id)
      setItineraryEditingEvents(
        item.eventId
          ? [
              {
                id: item.eventId,
                drilldown: item.drilldown ?? undefined,
              },
            ]
          : []
      )
      setIsItinerarySelectorOpen(true)
    },
    []
  )

  const handleOpenItinerarySelector = (item: TripItineraryItem) => {
    if (item.eventId === "road_trip") {
      openRoadTripEditor(item)
      return
    }
    openItineraryEditor(item)
  }

  const handleItinerarySelectionChange = (nextSelected: EventWithUsage[]) => {
    const next = nextSelected[nextSelected.length - 1]
    const normalized = next ? [next] : []
    setItineraryEditingEvents(normalized)
    if (!itineraryEditingId) return
    if (!next) {
      handleItineraryItemChange(itineraryEditingId, { eventId: "", drilldown: null })
      return
    }
    handleItineraryItemChange(itineraryEditingId, {
      eventId: next.id,
      drilldown: next.id === "road_trip"
        ? buildRoadTripDrilldown(
            next.drilldown?.type === "road_trip" && typeof next.drilldown.value === "object"
              ? (next.drilldown.value as Partial<RoadTripDrilldownValue>)
              : null
          )
        : next.drilldown ?? null,
    })
    if (next.id === "road_trip") {
      setActiveRoadTripItemId(itineraryEditingId)
      handleCloseItinerarySelector()
      setTripItineraryStatus("Road trip ready. Edit the route below.")
    }
  }

  const handleCloseItinerarySelector = () => {
    setIsItinerarySelectorOpen(false)
    setItineraryEditingId(null)
    setItineraryEditingEvents([])
  }

  const handleAddItineraryItem = () => {
    const defaultEvent = itineraryEventOptions[0]?.id ?? ""
    const fallbackDate = activeTrip?.startDate ?? formatDateForDB(selectedDate)
    setTripItinerary((prev) => [
      ...prev,
      {
        id: `local-${Date.now()}`,
        eventId: defaultEvent,
        eventDate: fallbackDate,
        drilldown: null,
      },
    ])
    setTripItineraryStatus(null)
  }

  useEffect(() => {
    const pendingComposer = pendingRoadTripComposerRef.current
    if (!pendingComposer || !activeTrip || activeTrip.id !== pendingComposer.tripId) return
    if (isTripItineraryLoading) return

    const existingRoadTrip =
      tripItinerary.find(
        (item) => item.eventId === "road_trip" && item.eventDate === pendingComposer.dateKey
      ) ?? tripItinerary.find((item) => item.eventId === "road_trip")

    setActiveSection("schedule")
    if (existingRoadTrip) {
      openRoadTripEditor(existingRoadTrip)
      setTripItineraryStatus((prev) => prev ?? "Road trip route ready to edit.")
      pendingRoadTripComposerRef.current = null
      return
    }

    const seededRoadTrip: TripItineraryItem = {
      id: `local-road-trip-${Date.now()}`,
      eventId: "road_trip",
      eventDate: pendingComposer.dateKey,
      drilldown: {
        type: "road_trip",
        value: {
          start: null,
          end: null,
          stops: [],
          durationHours: null,
        },
      },
    }

    setTripItinerary((prev) => [...prev, seededRoadTrip])
    setActiveRoadTripItemId(seededRoadTrip.id)
    setTripItineraryStatus("Road trip draft added. Edit the route below and save itinerary.")
    pendingRoadTripComposerRef.current = null
  }, [activeTrip, isTripItineraryLoading, tripItinerary])

  const handleRemoveItineraryItem = (itemId: string) => {
    setTripItinerary((prev) => prev.filter((item) => item.id !== itemId))
    setTripItineraryStatus(null)
  }

  const activeRoadTripRoutePoints = activeRoadTripItem
    ? [
        {
          id: `${activeRoadTripItem.id}-start`,
          kind: "start" as const,
          label: "Start",
          value: activeRoadTripValue.start,
          placeholder: "Start city, neighborhood, or POI",
        },
        ...activeRoadTripValue.stops.map((stop, index) => ({
          id: `${activeRoadTripItem.id}-stop-${index}`,
          kind: "stop" as const,
          label: `Stop ${index + 1}`,
          value: stop,
          placeholder: `Stop ${index + 1}`,
          stopIndex: index,
        })),
        {
          id: `${activeRoadTripItem.id}-end`,
          kind: "end" as const,
          label: "Destination",
          value: activeRoadTripValue.end,
          placeholder: "Destination city, neighborhood, or POI",
        },
      ]
    : []
  const activeRoadTripRouteLabels = [
    activeRoadTripValue.start ? getPlaceLabelFromId(activeRoadTripValue.start) : null,
    ...activeRoadTripValue.stops
      .map((stop) => (stop ? getPlaceLabelFromId(stop) : null))
      .filter((label): label is string => Boolean(label)),
    activeRoadTripValue.end ? getPlaceLabelFromId(activeRoadTripValue.end) : null,
  ].filter((label): label is string => Boolean(label) && label !== "Unknown place")
  const activeRoadTripStopCount = activeRoadTripValue.stops.filter(Boolean).length
  const activeRoadTripIsRoundTrip = Boolean(
    activeRoadTripValue.start &&
      activeRoadTripValue.end &&
      activeRoadTripValue.start === activeRoadTripValue.end
  )

  const buildItineraryFromEntries = useCallback(
    (entries: EntryEventSnapshot[], fallbackDate: string) => {
      const travelSet = travelEventIdSet
      const synced: TripItineraryItem[] = []
      entries.forEach((entry) => {
        const events = (entry.events ?? []) as EventWithUsage[]
        events.forEach((event, index) => {
          if (!travelSet.has(event.id)) return
          synced.push({
            id: `auto-${entry.date}-${event.id}-${index}`,
            eventId: event.id,
            eventDate: entry.date ?? fallbackDate,
            drilldown: event.drilldown ?? null,
          })
        })
      })
      return synced.sort((a, b) => a.eventDate.localeCompare(b.eventDate))
    },
    [travelEventIdSet]
  )

  const legacyDailyItinerary = useMemo(() => {
    if (!activeTrip || tripEntries.length === 0) return []
    return buildItineraryFromEntries(tripEntries as EntryEventSnapshot[], activeTrip.startDate)
  }, [activeTrip, buildItineraryFromEntries, tripEntries])

  const canImportLegacyItinerary = Boolean(activeTrip && tripItinerary.length === 0 && legacyDailyItinerary.length > 0)

  const handleTripItinerarySave = async () => {
    if (!activeTripId) return
    const missingDate = tripItinerary.some((item) => !item.eventDate)
    const missingEvent = tripItinerary.some((item) => !item.eventId)
    if (missingDate || missingEvent) {
      setTripItineraryStatus("Each itinerary item needs a date and event.")
      return
    }
    setIsTripItinerarySaving(true)
    setTripItineraryStatus(null)
    try {
      await setTravelTripEvents(activeTripId, buildTripItineraryPayload(tripItinerary))
      setTripItineraryStatus("Itinerary saved.")
      if (activeTrip) {
        await loadTripItinerary(activeTrip.id, activeTrip.startDate)
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to save itinerary."
      setTripItineraryStatus(message)
    } finally {
      setIsTripItinerarySaving(false)
    }
  }

  const handleImportLegacyItinerary = async () => {
    if (!activeTrip || legacyDailyItinerary.length === 0) return
    setIsTripItinerarySaving(true)
    setTripItineraryStatus(null)
    try {
      await setTravelTripEvents(activeTrip.id, buildTripItineraryPayload(legacyDailyItinerary))
      setTripItinerary(legacyDailyItinerary)
      setTripItineraryStatus("Imported legacy Daily travel into the trip itinerary.")
      await loadTripItinerary(activeTrip.id, activeTrip.startDate)
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to import legacy Daily itinerary."
      setTripItineraryStatus(message)
    } finally {
      setIsTripItinerarySaving(false)
    }
  }

  const handleTripCarToggle = (carId: string) => {
    setTripCarIds((prev) => (prev.includes(carId) ? prev.filter((id) => id !== carId) : [...prev, carId]))
    setTripCarsStatus(null)
  }

  const handleTripCarsSave = async () => {
    if (!activeTripId) return
    setIsTripCarsSaving(true)
    setTripCarsStatus(null)
    try {
      await setTravelTripCarLinks(activeTripId, tripCarIds)
      setTripCarsStatus("Trip cars saved.")
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to save trip cars."
      setTripCarsStatus(message)
    } finally {
      setIsTripCarsSaving(false)
    }
  }

  const handleTravelEventsChange = async (nextTravelEvents: EventWithUsage[]) => {
    const nonTravel = entryEvents.filter((event) => !travelEventIds.includes(event.id))
    const nextEvents = [...nonTravel, ...nextTravelEvents]
    setEntryEvents(nextEvents)
    const dateKey = formatDateForDB(selectedDate)
    const isInActiveTrip = Boolean(
      activeTrip && dateKey >= activeTrip.startDate && dateKey <= activeTrip.endDate
    )
    if (activeTrip && isInActiveTrip) {
      const itineraryForDate = nextTravelEvents.map((event, index) => ({
        id: `daily-${dateKey}-${event.id}-${index}`,
        eventId: event.id,
        eventDate: dateKey,
        drilldown: event.drilldown ?? null,
      }))
      const merged = [...tripItinerary.filter((item) => item.eventDate !== dateKey), ...itineraryForDate].sort(
        (a, b) => a.eventDate.localeCompare(b.eventDate)
      )
      setTripItinerary(merged)
      setTripItineraryStatus(null)
      try {
        await setTravelTripEvents(activeTrip.id, buildTripItineraryPayload(merged))
      } catch (error) {
        console.error("Failed to sync itinerary for daily update:", error)
      }
      return
    }
    const hasMatch = tripEntries.some((entry) => entry.date === dateKey)
    if (hasMatch) {
      setTripEntries((prev) =>
        prev
          .map((entry) =>
            entry.date === dateKey ? { ...entry, events: nextEvents as DailyEntry["events"] } : entry
          )
          .slice()
          .sort((a, b) => a.date.localeCompare(b.date))
      )
    }
    try {
      await getOrCreateEntryByDate(dateKey)
      await updateEntryByDate(dateKey, { events: nextEvents })
    } catch (error) {
      console.error("Failed to update travel events:", error)
    }
    if (!activeTrip) return
    if (dateKey < activeTrip.startDate || dateKey > activeTrip.endDate) return
    if (!hasMatch) {
      await refreshTripRangeData(activeTrip)
    }
    const itineraryForDate = nextTravelEvents.map((event, index) => ({
      id: `daily-${dateKey}-${event.id}-${index}`,
      eventId: event.id,
      eventDate: dateKey,
      drilldown: event.drilldown ?? null,
    }))
    const merged = [...tripItinerary.filter((item) => item.eventDate !== dateKey), ...itineraryForDate].sort(
      (a, b) => a.eventDate.localeCompare(b.eventDate)
    )
    setTripItinerary(merged)
    try {
      await setTravelTripEvents(activeTrip.id, buildTripItineraryPayload(merged))
    } catch (error) {
      console.error("Failed to sync itinerary for daily update:", error)
    }
  }

  const handleApplyLodgingRange = async (
    eventId: string,
    value: { placeId: string | null; startDate?: string | null; endDate?: string | null },
    previousRange?: { startDate: string; endDate: string } | null
  ) => {
    if (!value?.startDate || !value?.endDate) return
    const existing = entryEvents.find((event) => event.id === eventId)
    const payload: EventWithUsage = existing
      ? { ...existing, drilldown: { type: "lodging", value } }
      : { id: eventId, drilldown: { type: "lodging", value } }
    try {
      await applyEventToDateRange(value.startDate, value.endDate, payload, previousRange ?? undefined)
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
    } catch (error) {
      console.error("Error clearing lodging range:", error)
    }
  }

  const sectionOptions: Array<{ id: "overview" | "schedule" | "daily" | "tools"; label: string }> = [
    { id: "overview", label: "Overview" },
    { id: "schedule", label: "Schedule" },
    { id: "daily", label: "Daily" },
    { id: "tools", label: "Tools" },
  ]

  return (
    <main className="min-h-[100svh] overscroll-none bg-[#050505]">
      <div className="container mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-[calc(env(safe-area-inset-bottom)+2.5rem)] space-y-6">
        <div className="flex items-center justify-between gap-3">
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
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{APP_BRAND.name}</div>
            <h1 className="text-xl sm:text-2xl font-semibold">Travel</h1>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsCalendarOpen(true)}
            className="gap-2 border border-white/10 bg-black/70"
          >
            <Calendar className="h-4 w-4 text-[hsl(var(--magenta))]" />
            {formatDateLowercase(selectedDate)}
          </Button>
        </div>

        <div className="space-y-6">
          <Card className="border border-white/5 bg-[#0b0b0b]/85">
            <CardContent className="p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Trips</div>
                  <h2 className="text-lg font-semibold">Your travel log</h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="border-[hsl(var(--magenta))]/35 bg-[hsl(var(--magenta))]/10 text-foreground"
                    onClick={handleRoadTripReset}
                  >
                    Road trip
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="border border-white/10 bg-black/60"
                    onClick={handleTripReset}
                  >
                    New trip
                  </Button>
                </div>
              </div>
              {isTripsLoading ? (
                <div className="text-sm text-muted-foreground">Loading trips...</div>
              ) : trips.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-muted-foreground">
                  No trips yet. Add your first trip.
                </div>
              ) : (
                <div className="space-y-3">
                  {tripYears.length > 1 && (
                    <div className="flex flex-wrap gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setTripYearFilter("all")
                          tripYearAutoSetRef.current = true
                        }}
                        className={cn(
                          "rounded-full border px-3 py-1 font-medium transition",
                          tripYearFilter === "all"
                            ? "border-[hsl(var(--magenta))] bg-[hsl(var(--magenta))]/10 text-[hsl(var(--magenta))]"
                            : "border-white/10 text-muted-foreground hover:text-foreground"
                        )}
                      >
                        All
                      </button>
                      {tripYears.map((year) => {
                        const isActive = tripYearFilter === String(year)
                        return (
                          <button
                            key={year}
                            type="button"
                            onClick={() => {
                              setTripYearFilter(String(year))
                              tripYearAutoSetRef.current = true
                            }}
                            className={cn(
                              "rounded-full border px-3 py-1 font-medium transition",
                              isActive
                                ? "border-[hsl(var(--magenta))] bg-[hsl(var(--magenta))]/10 text-[hsl(var(--magenta))]"
                                : "border-white/10 text-muted-foreground hover:text-foreground"
                            )}
                          >
                            {year}
                          </button>
                        )
                      })}
                    </div>
                  )}
                  {orderedTrips.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-muted-foreground">
                      No trips in this time range yet.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {orderedTrips.map((trip) => {
                        const isActive = trip.id === activeTripId
                        return (
                          <button
                            key={trip.id}
                            type="button"
                            onClick={() => handleTripSelect(trip)}
                            className={cn(
                              "w-full rounded-2xl border px-4 py-3 text-left transition",
                              isActive
                                ? "border-[hsl(var(--magenta))] bg-[hsl(var(--magenta))]/10"
                                : "border-white/10 bg-black/60 hover:border-white/30"
                            )}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <div className="text-sm font-semibold text-foreground">{trip.name}</div>
                                <div className="text-xs text-muted-foreground">
                                  {formatDateLowercase(trip.startDate)} → {formatDateLowercase(trip.endDate)}
                                </div>
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {trip.tripType
                                  ? TRAVEL_TRIP_TYPES.find((item) => item.value === trip.tripType)?.label ??
                                    trip.tripType
                                  : "Trip"}
                              </div>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
              {tripStatus && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>{tripStatus}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void loadTrips()}
                    className="h-7 px-2 text-[11px]"
                  >
                    Retry
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border border-white/5 bg-[#0b0b0b]/85">
            <CardContent className="p-4 sm:p-6 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Active trip</div>
                  <h2 className="text-lg font-semibold">
                    {activeTrip ? activeTrip.name : "Select a trip"}
                  </h2>
                  <div className="text-xs text-muted-foreground">
                    {activeTrip
                      ? `${formatDateLowercase(activeTrip.startDate)} → ${formatDateLowercase(
                          activeTrip.endDate
                        )}`
                      : "Pick a trip to see the overview."}
                  </div>
                  {activeTrip && hasVacationTag && (
                    <div className="mt-2 inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10px] uppercase tracking-[0.2em] text-emerald-200">
                      Vacation tagged
                    </div>
                  )}
                </div>
                {activeTrip && (
                  <div className="text-xs text-muted-foreground">
                    {activeTrip.tripType
                      ? TRAVEL_TRIP_TYPES.find((item) => item.value === activeTrip.tripType)?.label ??
                        activeTrip.tripType
                      : "Trip"}
                    {activeTrip.rating ? ` · ${activeTrip.rating}` : ""}
                  </div>
                )}
              </div>
              {!activeTrip ? (
                <div className="text-sm text-muted-foreground">
                  Select a trip to unlock the schedule and insights.
                </div>
              ) : isSummaryLoading ? (
                <div className="text-sm text-muted-foreground">Loading trip overview...</div>
              ) : tripSummary ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/70 px-3 py-2 text-xs">
                      <CalendarDays className="h-3.5 w-3.5 text-[hsl(var(--magenta))]" />
                      <span className="uppercase tracking-[0.2em] text-muted-foreground">Days</span>
                      <span className="text-sm font-semibold text-foreground">{tripSummary.days}</span>
                    </div>
                    <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/70 px-3 py-2 text-xs">
                      <PlaneTakeoff className="h-3.5 w-3.5 text-[hsl(var(--magenta))]" />
                      <span className="uppercase tracking-[0.2em] text-muted-foreground">Travel days</span>
                      <span className="text-sm font-semibold text-foreground">{tripSummary.travelDays}</span>
                    </div>
                    <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/70 px-3 py-2 text-xs">
                      <ListChecks className="h-3.5 w-3.5 text-[hsl(var(--magenta))]" />
                      <span className="uppercase tracking-[0.2em] text-muted-foreground">Events</span>
                      <span className="text-sm font-semibold text-foreground">{tripSummary.travelEvents}</span>
                    </div>
                    <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/70 px-3 py-2 text-xs">
                      <MapPin className="h-3.5 w-3.5 text-[hsl(var(--magenta))]" />
                      <span className="uppercase tracking-[0.2em] text-muted-foreground">Places</span>
                      <span className="text-sm font-semibold text-foreground">{tripSummary.uniqueLocations}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <div className="h-1.5 flex-1 rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-[hsl(var(--magenta))]"
                        style={{ width: `${Math.round(travelRatio * 100)}%` }}
                      />
                    </div>
                    <span>{Math.round(travelRatio * 100)}% travel</span>
                  </div>
                </div>
              ) : (
                <div className="text-sm text-muted-foreground">No summary available.</div>
              )}
            </CardContent>
          </Card>

          <div className="flex flex-wrap gap-2 rounded-full border border-white/10 bg-black/70 p-1">
            {sectionOptions.map((section) => {
              const isActive = activeSection === section.id
              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => setActiveSection(section.id)}
                  className={cn(
                    "rounded-full px-4 py-2 text-xs uppercase tracking-[0.2em] transition",
                    isActive
                      ? "bg-[hsl(var(--magenta))]/20 text-[hsl(var(--magenta))]"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {section.label}
                </button>
              )
            })}
          </div>

          {activeSection === "overview" && (
            <div className="space-y-6">
              <details
                className="group rounded-2xl border border-white/5 bg-[#0b0b0b]/85 p-4 sm:p-6"
                open={!activeTrip}
              >
                <summary className="flex cursor-pointer items-center justify-between gap-3">
                  <div>
                    <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Trip details</div>
                    <h2 className="text-lg font-semibold">
                      {activeTrip ? "Edit trip" : "Create trip"}
                    </h2>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {activeTrip ? "Edit details" : "Open"}
                  </span>
                </summary>
                <div className="mt-4 grid gap-4">
                  <div className="space-y-2">
                    <Label className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Trip name</Label>
                    <Input
                      value={tripDraft.name}
                      onChange={(event) => handleTripDraftChange("name", event.target.value)}
                      placeholder="LA → Vancouver"
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Start date</Label>
                      <Input
                        type="date"
                        value={tripDraft.startDate}
                        onChange={(event) => handleTripDraftChange("startDate", event.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs uppercase tracking-[0.2em] text-muted-foreground">End date</Label>
                      <Input
                        type="date"
                        value={tripDraft.endDate}
                        onChange={(event) => handleTripDraftChange("endDate", event.target.value)}
                      />
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-[1fr_120px] sm:items-end">
                    <div className="space-y-2">
                      <Label className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Trip type</Label>
                      <Select
                        value={tripDraft.tripType || "placeholder"}
                        onValueChange={(value) =>
                          handleTripDraftChange("tripType", value === "placeholder" ? "" : value)
                        }
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="placeholder">Select type</SelectItem>
                          {TRAVEL_TRIP_TYPES.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Rating</Label>
                      <Input
                        type="number"
                        min="0"
                        step="0.1"
                        placeholder="8.5"
                        value={tripDraft.rating}
                        onChange={(event) => handleTripDraftChange("rating", event.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Notes</Label>
                    <Textarea
                      value={tripDraft.notes}
                      onChange={(event) => handleTripDraftChange("notes", event.target.value)}
                      placeholder="What made this trip memorable?"
                      rows={4}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={handleTripSave} disabled={isTripSaving}>
                      {isTripSaving ? "Saving..." : activeTrip ? "Save trip" : "Create trip"}
                    </Button>
                    {activeTrip && (
                      <Button variant="outline" onClick={handleTripDelete} disabled={isTripSaving}>
                        Delete trip
                      </Button>
                    )}
                  </div>
                </div>
              </details>

              <div className="grid gap-4 lg:grid-cols-2">
                <Card className="border border-white/5 bg-[#0b0b0b]/85">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Trip locations</div>
                        <h2 className="text-lg font-semibold">Key places</h2>
                        {tripPlacesStatus && (
                          <div className="mt-1 text-xs text-muted-foreground">{tripPlacesStatus}</div>
                        )}
                      </div>
                      {activeTrip && tripLocationIds.length > 0 && (
                        <div className="text-xs text-muted-foreground">
                          {tripLocationIds.length} pinned
                        </div>
                      )}
                    </div>
                    {!activeTrip ? (
                      <div className="text-sm text-muted-foreground">Select a trip to pin locations.</div>
                    ) : isTripLocationsLoading || isSummaryLoading ? (
                      <div className="text-sm text-muted-foreground">Loading trip locations...</div>
                    ) : (
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Pinned</div>
                          {tripLocationIds.length === 0 ? (
                            <div className="text-sm text-muted-foreground">No pinned places yet.</div>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {tripLocationIds.map((placeId) => (
                                <span
                                  key={placeId}
                                  className="rounded-full border border-white/10 bg-black/60 px-3 py-1 text-xs text-foreground"
                                >
                                  {getPlaceLabel(placeId)}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="space-y-2">
                          <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Visited most</div>
                          {tripSummary && tripSummary.topLocations.length > 0 ? (
                            <div className="flex flex-wrap gap-3">
                              {(() => {
                                const maxCount = tripSummary.topLocations.reduce(
                                  (max, item) => Math.max(max, item.count),
                                  1
                                )
                                return tripSummary.topLocations.map((item) => {
                                  const size = 36 + Math.round((item.count / maxCount) * 28)
                                  return (
                                    <div key={item.id} className="flex flex-col items-center gap-1">
                                      <div
                                        className="flex items-center justify-center rounded-full border border-[hsl(var(--magenta))]/30 bg-[hsl(var(--magenta))]/10 text-xs text-foreground"
                                        style={{ width: size, height: size }}
                                      >
                                        {item.count}x
                                      </div>
                                      <div className="max-w-[96px] text-center text-[11px] text-muted-foreground">
                                        {getPlaceLabel(item.id)}
                                      </div>
                                    </div>
                                  )
                                })
                              })()}
                            </div>
                          ) : (
                            <div className="text-sm text-muted-foreground">No visit data yet.</div>
                          )}
                        </div>
                        <details className="rounded-xl border border-white/10 bg-black/60 px-4 py-3">
                          <summary className="cursor-pointer text-xs uppercase tracking-[0.2em] text-muted-foreground">
                            Manage places
                          </summary>
                          <div className="mt-3 space-y-3">
                            <LocationPicker
                              selectedIds={tripLocationIds}
                              onSelectionChange={handleTripLocationsChange}
                              placeholder="Add key places for this trip"
                              variant="travel"
                            />
                            <div className="flex flex-wrap items-center gap-2">
                              <Button
                                type="button"
                                size="sm"
                                onClick={handleTripLocationsSave}
                                disabled={isTripLocationsSaving}
                              >
                                {isTripLocationsSaving ? "Saving..." : "Save locations"}
                              </Button>
                              {tripLocationsStatus && (
                                <span className="text-xs text-muted-foreground">{tripLocationsStatus}</span>
                              )}
                            </div>
                            {tripPlacesStatus && (
                              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                <span>{tripPlacesStatus}</span>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => void loadPlaces()}
                                  className="h-7 px-2 text-[11px]"
                                >
                                  Retry
                                </Button>
                              </div>
                            )}
                          </div>
                        </details>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="border border-white/5 bg-[#0b0b0b]/85">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div>
                      <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Trip highlights</div>
                      <h2 className="text-lg font-semibold">Activity rollup</h2>
                    </div>
                    {!activeTrip ? (
                      <div className="text-sm text-muted-foreground">Select a trip to see the rollup.</div>
                    ) : isSummaryLoading ? (
                      <div className="text-sm text-muted-foreground">Loading rollup...</div>
                    ) : tripSummary ? (
                      tripSummary.eventGroups.length === 0 ? (
                        <div className="text-sm text-muted-foreground">No activity tags yet.</div>
                      ) : (
                        <div className="grid gap-4 sm:grid-cols-2">
                          {tripSummary.eventGroups.map((group) => (
                            <div key={group.category} className="rounded-xl border border-white/10 bg-black/70 p-3">
                              <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                                {group.label}
                              </div>
                              <div className="mt-2 space-y-1 text-sm">
                                {group.events.map((item) => (
                                  <div key={item.id} className="flex items-center justify-between gap-3">
                                    <span className="text-foreground">{getTravelEventName(item.id)}</span>
                                    <span className="text-muted-foreground">{item.count}x</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )
                    ) : (
                      <div className="text-sm text-muted-foreground">No rollup available.</div>
                    )}
                  </CardContent>
                </Card>
              </div>

              <Card className="border border-white/5 bg-[#0b0b0b]/85">
                <CardContent className="p-4 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Cars diary</div>
                      <h2 className="text-lg font-semibold">Linked vehicles</h2>
                    </div>
                    {activeTrip && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="border border-white/10 bg-black/60"
                        onClick={() => setActiveSection("tools")}
                      >
                        Manage
                      </Button>
                    )}
                  </div>
                  {!activeTrip ? (
                    <div className="text-sm text-muted-foreground">Select a trip to link cars.</div>
                  ) : isTripCarsLoading ? (
                    <div className="text-sm text-muted-foreground">Loading linked cars...</div>
                  ) : linkedCars.length === 0 ? (
                    <div className="text-sm text-muted-foreground">No linked cars yet.</div>
                  ) : (
                    <div className="space-y-3">
                      {linkedCars.map(({ car, diaryEntry, carId }) => {
                        if (!car) return null
                        return (
                          <div
                            key={carId}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/60 px-4 py-3"
                          >
                            <div>
                              {diaryEntry?.vehicleName && (
                                <div className="text-sm font-semibold text-foreground">
                                  {diaryEntry.vehicleName}
                                </div>
                              )}
                              <div className="text-xs text-muted-foreground">
                                {formatLinkedCarLine(car, diaryEntry)}
                              </div>
                            </div>
                            {diaryEntry ? (
                              <Link
                                href={`/cars/diary/${diaryEntry.id}`}
                                className="text-xs uppercase tracking-[0.2em] text-[hsl(var(--magenta))] hover:underline"
                              >
                                View diary
                              </Link>
                            ) : (
                              <Link
                                href="/cars"
                                className="text-xs uppercase tracking-[0.2em] text-[hsl(var(--magenta))] hover:underline"
                              >
                                Open diary
                              </Link>
                            )}
                          </div>
                        )
                      })}
                      <Link href="/cars" className="text-xs text-[hsl(var(--magenta))] hover:underline">
                        Open cars diary
                      </Link>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {activeSection === "schedule" && (
            <div className="space-y-6">
              <Card className="border border-white/5 bg-[#0b0b0b]/85">
                <CardContent className="p-4 sm:p-6 space-y-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Trip schedule</div>
                      <h2 className="text-lg font-semibold">Schedule</h2>
                    </div>
                  </div>
                  {!activeTrip ? (
                    <div className="text-sm text-muted-foreground">Select a trip to build its itinerary.</div>
                  ) : (
                    <div className="space-y-4">
                      {isTripItineraryLoading && (
                        <div className="text-sm text-muted-foreground">Loading itinerary...</div>
                      )}
                      {lodgingRanges.length > 0 && (
                        <div className="rounded-2xl border border-white/10 bg-black/60 p-4 space-y-3">
                          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Stays</div>
                          <div className="space-y-2">
                            {lodgingRanges.map((range) => {
                              const stayLabel = range.placeId
                                ? getPlaceLabelFromId(range.placeId)
                                : getTravelEventName(range.eventId)
                              return (
                                <div
                                  key={range.id}
                                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/70 px-3 py-2"
                                >
                                  <div>
                                    <div className="text-sm font-semibold text-foreground">
                                      {stayLabel || "Stay"}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                      {formatDateLowercase(range.startDate)} → {formatDateLowercase(range.endDate)}
                                    </div>
                                  </div>
                                  <span className="text-xs text-muted-foreground">
                                    {getDayCount(range.startDate, range.endDate)} day
                                    {getDayCount(range.startDate, range.endDate) === 1 ? "" : "s"}
                                  </span>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}
                      {scheduleDays.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-muted-foreground">
                          No schedule signals yet. Add activities in Daily to build the timeline.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {scheduleDays.map((day) => (
                            <div
                              key={day.date}
                              className="rounded-2xl border border-white/10 bg-black/60 p-4 space-y-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="text-sm font-semibold text-foreground">
                                  {formatDateLowercase(day.date)}
                                </div>
                                {day.travelEvents.length > 0 && (
                                  <span className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                                    Travel day
                                  </span>
                                )}
                              </div>
                              {day.travelEvents.length > 0 && (
                                <div className="space-y-2">
                                  <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                                    Travel
                                  </div>
                                  <div className="flex flex-wrap gap-2">
                                    {day.travelEvents
                                      .slice(0, MAX_SCHEDULE_EVENTS_PER_GROUP)
                                      .map((event) => (
                                        <span
                                          key={`${day.date}-${event.id}`}
                                          className={cn(
                                            "inline-flex items-center rounded-full border px-2.5 py-1 text-xs",
                                            getTravelChipTone(event)
                                          )}
                                        >
                                          {getTravelEventLabel(event)}
                                        </span>
                                      ))}
                                    {day.travelEvents.length > MAX_SCHEDULE_EVENTS_PER_GROUP && (
                                      <span className="inline-flex items-center rounded-full border border-white/10 bg-black/70 px-2.5 py-1 text-xs text-muted-foreground">
                                        +{day.travelEvents.length - MAX_SCHEDULE_EVENTS_PER_GROUP} more
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}
                              {day.movementEvents.length > 0 && (
                                <div className="space-y-2">
                                  <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                                    Movement
                                  </div>
                                  <div className="flex flex-wrap gap-2">
                                    {day.movementEvents
                                      .slice(0, MAX_SCHEDULE_EVENTS_PER_GROUP)
                                      .map((event) => (
                                        <span
                                          key={`${day.date}-movement-${event.id}`}
                                          className={cn(
                                            "inline-flex items-center rounded-full border px-2.5 py-1 text-xs",
                                            getCategoryChipTone("physical_activity")
                                          )}
                                        >
                                          {getTravelEventName(event.id)}
                                        </span>
                                      ))}
                                    {day.movementEvents.length > MAX_SCHEDULE_EVENTS_PER_GROUP && (
                                      <span className="inline-flex items-center rounded-full border border-white/10 bg-black/70 px-2.5 py-1 text-xs text-muted-foreground">
                                        +{day.movementEvents.length - MAX_SCHEDULE_EVENTS_PER_GROUP} more
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}
                              {day.signalBlocks.map((block) => (
                                <div key={`${day.date}-signal-${block.category}`} className="space-y-2">
                                  <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                                    {CATEGORY_LABELS[block.category] ?? "Other"}
                                  </div>
                                  <div className="flex flex-wrap gap-2">
                                    {block.events
                                      .slice(0, MAX_SCHEDULE_EVENTS_PER_GROUP)
                                      .map((event) => (
                                        <span
                                          key={`${day.date}-${block.category}-${event.id}`}
                                          className={cn(
                                            "inline-flex items-center rounded-full border px-2.5 py-1 text-xs",
                                            getCategoryChipTone(block.category)
                                          )}
                                        >
                                          {getTravelEventName(event.id)}
                                        </span>
                                      ))}
                                    {block.events.length > MAX_SCHEDULE_EVENTS_PER_GROUP && (
                                      <span className="inline-flex items-center rounded-full border border-white/10 bg-black/70 px-2.5 py-1 text-xs text-muted-foreground">
                                        +{block.events.length - MAX_SCHEDULE_EVENTS_PER_GROUP} more
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ))}
                              {day.locationIds.length > 0 && (
                                <div className="space-y-2">
                                  <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                                    Places
                                  </div>
                                  <div className="flex flex-wrap gap-2">
                                    {isPlacesLoading ? (
                                      <span className="inline-flex items-center rounded-full border border-white/10 bg-black/70 px-2.5 py-1 text-xs text-muted-foreground">
                                        Loading places...
                                      </span>
                                    ) : (
                                      <>
                                        {day.locationIds.slice(0, 4).map((placeId) => (
                                          <span
                                            key={`${day.date}-${placeId}`}
                                            className="inline-flex items-center rounded-full border border-[hsl(var(--magenta))]/30 bg-[hsl(var(--magenta))]/10 px-2.5 py-1 text-xs text-foreground"
                                          >
                                            {getPlaceLabelFromId(placeId)}
                                          </span>
                                        ))}
                                        {day.locationIds.length > 4 && (
                                          <span className="inline-flex items-center rounded-full border border-white/10 bg-black/70 px-2.5 py-1 text-xs text-muted-foreground">
                                            +{day.locationIds.length - 4} more
                                          </span>
                                        )}
                                      </>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      {activeRoadTripItem && (
                        <div className="rounded-2xl border border-teal-500/25 bg-teal-500/8 p-4 space-y-4">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                            <div>
                              <div className="text-xs uppercase tracking-[0.3em] text-teal-100/75">
                                Road trip editor
                              </div>
                              <h3 className="text-base font-semibold text-foreground">
                                {activeRoadTripItem.eventDate
                                  ? formatDateLowercase(activeRoadTripItem.eventDate)
                                  : "Route details"}
                              </h3>
                            </div>
                            {roadTripItems.length > 1 && (
                              <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                                {roadTripItems.findIndex((item) => item.id === activeRoadTripItem.id) + 1} of{" "}
                                {roadTripItems.length}
                              </div>
                            )}
                          </div>

                          {isPlacesLoading ? (
                            <div className="text-sm text-muted-foreground">Loading places...</div>
                          ) : places.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-muted-foreground">
                              Add places first to build a route.
                            </div>
                          ) : (
                            <div className="space-y-3">
                              {activeRoadTripRoutePoints.map((point, pointIndex) => (
                                <div key={point.id} className="space-y-2">
                                  <div className="rounded-xl border border-white/10 bg-black/60 p-3 space-y-3">
                                    <div className="flex items-center justify-between gap-3">
                                      <span className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground">
                                        {point.label}
                                      </span>
                                      {point.kind === "stop" ? (
                                        <div className="flex items-center gap-1">
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="h-7 w-7 border border-white/10 bg-black/70 px-0 text-muted-foreground hover:text-foreground"
                                            onClick={() => moveRoadTripStop(activeRoadTripItem.id, point.stopIndex, "up")}
                                            disabled={point.stopIndex === 0}
                                            aria-label={`Move stop ${point.stopIndex + 1} earlier`}
                                          >
                                            <ChevronUp className="h-3.5 w-3.5" />
                                          </Button>
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="h-7 w-7 border border-white/10 bg-black/70 px-0 text-muted-foreground hover:text-foreground"
                                            onClick={() => moveRoadTripStop(activeRoadTripItem.id, point.stopIndex, "down")}
                                            disabled={point.stopIndex === activeRoadTripValue.stops.length - 1}
                                            aria-label={`Move stop ${point.stopIndex + 1} later`}
                                          >
                                            <ChevronDown className="h-3.5 w-3.5" />
                                          </Button>
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="h-7 border border-white/10 bg-black/70 px-2 text-[10px] uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground"
                                            onClick={() =>
                                              updateRoadTripItem(activeRoadTripItem.id, {
                                                stops: activeRoadTripValue.stops.filter(
                                                  (_, index) => index !== point.stopIndex
                                                ),
                                              })
                                            }
                                          >
                                            Remove
                                          </Button>
                                        </div>
                                      ) : null}
                                    </div>
                                    <LocationPicker
                                      variant="travel"
                                      mode="single"
                                      presentation="inline"
                                      selectedIds={point.value ? [point.value] : []}
                                      onSelectionChange={(ids) => {
                                        const nextValue = ids[0] ?? null
                                        if (point.kind === "start") {
                                          updateRoadTripItem(activeRoadTripItem.id, { start: nextValue })
                                          return
                                        }
                                        if (point.kind === "end") {
                                          updateRoadTripItem(activeRoadTripItem.id, { end: nextValue })
                                          return
                                        }
                                        updateRoadTripItem(activeRoadTripItem.id, {
                                          stops: activeRoadTripValue.stops.map((stop, index) =>
                                            index === point.stopIndex ? nextValue : stop
                                          ),
                                        })
                                      }}
                                      placeholder={point.placeholder}
                                      allowedTypes={["city", "borough", "neighborhood", "poi"]}
                                    />
                                  </div>

                                  {point.kind !== "end" ? (
                                    <div className="flex items-center gap-2 pl-1">
                                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="h-7 rounded-full border border-white/10 bg-black/50 px-3 text-[10px] uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground"
                                        onClick={() =>
                                          updateRoadTripItem(activeRoadTripItem.id, {
                                            stops: (() => {
                                              const nextStops = [...activeRoadTripValue.stops]
                                              nextStops.splice(Math.min(pointIndex, nextStops.length), 0, null)
                                              return nextStops
                                            })(),
                                          })
                                        }
                                      >
                                        Insert stop
                                      </Button>
                                    </div>
                                  ) : null}
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="rounded-xl border border-white/10 bg-black/60 px-3 py-3 space-y-3">
                            <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                              Route preview
                            </div>
                            {activeRoadTripRouteLabels.length === 0 ? (
                              <div className="text-sm text-muted-foreground">
                                Pick the route points to define the drive.
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center gap-2 text-sm">
                                {activeRoadTripRouteLabels.map((label, index) => (
                                  <div key={`${activeRoadTripItem.id}-${label}-${index}`} className="flex items-center gap-2">
                                    <span className="text-foreground">{label}</span>
                                    {index < activeRoadTripRouteLabels.length - 1 && (
                                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                              <span>
                                {activeRoadTripStopCount} stop{activeRoadTripStopCount === 1 ? "" : "s"}
                              </span>
                              {activeRoadTripIsRoundTrip && (
                                <span className="inline-flex items-center gap-1">
                                  <RotateCw className="h-3 w-3" />
                                  Round trip
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/60 px-3 py-2">
                            <span className="text-xs text-muted-foreground">Drive time (hrs)</span>
                            <Input
                              type="number"
                              inputMode="decimal"
                              min="0.5"
                              step="0.5"
                              value={activeRoadTripValue.durationHours ?? ""}
                              onChange={(event) => {
                                const trimmed = event.target.value.trim()
                                if (!trimmed) {
                                  updateRoadTripItem(activeRoadTripItem.id, { durationHours: null })
                                  return
                                }
                                const parsed = Number(trimmed)
                                if (!Number.isFinite(parsed)) return
                                updateRoadTripItem(activeRoadTripItem.id, {
                                  durationHours: Math.round(parsed * 2) / 2,
                                })
                              }}
                              placeholder="0.5"
                              className="h-8 w-20 bg-black/60 text-right"
                            />
                          </div>
                        </div>
                      )}
                      <details className="rounded-2xl border border-white/10 bg-black/60 px-4 py-3">
                        <summary className="cursor-pointer text-xs uppercase tracking-[0.2em] text-muted-foreground">
                          Manage itinerary items
                        </summary>
                        <div className="mt-3 space-y-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                              Itinerary
                            </span>
                            {canImportLegacyItinerary && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="border border-white/10 bg-black/60"
                                onClick={handleImportLegacyItinerary}
                                disabled={isTripItineraryLoading || isTripItinerarySaving}
                              >
                                Import legacy Daily travel
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="border border-white/10 bg-black/60"
                              onClick={handleAddItineraryItem}
                              disabled={isTripItineraryLoading}
                            >
                              Add item
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              onClick={handleTripItinerarySave}
                              disabled={isTripItineraryLoading || isTripItinerarySaving}
                            >
                              {isTripItinerarySaving ? "Saving..." : "Save"}
                            </Button>
                          </div>
                          {tripItinerary.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-muted-foreground">
                              No itinerary items yet. Add a trip event to structure this itinerary.
                            </div>
                          ) : (
                            <div className="grid gap-3">
                              {tripItinerary.map((item) => {
                                const preview =
                                  item.drilldown
                                    ? getTravelEventLabel({ id: item.eventId, drilldown: item.drilldown } as EventWithUsage)
                                    : null
                                const eventName = item.eventId ? getTravelEventName(item.eventId) : "Select event"
                                const dateLabel = item.eventDate ? formatDateLowercase(item.eventDate) : "Add a date"
                                const isRoadTripItem = item.eventId === "road_trip"
                                const isEditingRoadTrip = activeRoadTripItem?.id === item.id
                                return (
                                  <div
                                    key={item.id}
                                    className="rounded-2xl border border-white/10 bg-black/70 p-3 space-y-3"
                                  >
                                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                                      <div className="space-y-1">
                                        <div className="text-sm font-semibold text-foreground">{eventName}</div>
                                        <div className="text-xs uppercase tracking-[0.25em] text-muted-foreground">
                                          {dateLabel}
                                        </div>
                                      </div>
                                      <div className="flex flex-wrap items-center gap-2">
                                        <Button
                                          type="button"
                                          variant="outline"
                                          size="sm"
                                          className="border border-white/10 bg-black/60"
                                          onClick={() =>
                                            isRoadTripItem ? openRoadTripEditor(item) : handleOpenItinerarySelector(item)
                                          }
                                          disabled={!item.eventId}
                                        >
                                          {isRoadTripItem
                                            ? isEditingRoadTrip
                                              ? "Editing route"
                                              : "Edit route"
                                            : item.drilldown
                                              ? "Edit details"
                                              : "Add details"}
                                        </Button>
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="sm"
                                          className="text-muted-foreground hover:text-foreground"
                                          onClick={() => handleRemoveItineraryItem(item.id)}
                                        >
                                          Remove
                                        </Button>
                                      </div>
                                    </div>
                                    <div className="grid gap-3 sm:grid-cols-[1fr_150px]">
                                      <div className="space-y-2">
                                        <Label className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                                          Event
                                        </Label>
                                        <Select
                                          value={item.eventId || "placeholder"}
                                          onValueChange={(value) =>
                                            handleItineraryItemChange(item.id, {
                                              eventId: value === "placeholder" ? "" : value,
                                            })
                                          }
                                        >
                                          <SelectTrigger>
                                            <SelectValue placeholder="Select event" />
                                          </SelectTrigger>
                                          <SelectContent>
                                            <SelectItem value="placeholder">Select event</SelectItem>
                                            {itineraryEventOptions.map((option) => (
                                              <SelectItem key={option.id} value={option.id}>
                                                {option.name}
                                              </SelectItem>
                                            ))}
                                          </SelectContent>
                                        </Select>
                                      </div>
                                      <div className="space-y-2">
                                        <Label className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                                          Date
                                        </Label>
                                        <Input
                                          type="date"
                                          value={item.eventDate}
                                          onChange={(event) =>
                                            handleItineraryItemChange(item.id, { eventDate: event.target.value })
                                          }
                                        />
                                      </div>
                                    </div>
                                    <div className="rounded-lg border border-white/10 bg-black/80 px-3 py-2 text-xs text-muted-foreground">
                                      {preview ? (
                                        <span className="text-foreground">{preview}</span>
                                      ) : (
                                        <span>No details saved yet.</span>
                                      )}
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          )}
                          {tripItineraryStatus && (
                            <div className="text-xs text-muted-foreground">{tripItineraryStatus}</div>
                          )}
                        </div>
                      </details>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {activeSection === "daily" && (
            <div className="space-y-6">
              {showDailyTravel && (
                <Card className="border border-white/5 bg-[#0b0b0b]/85">
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Daily travel</div>
                        <h2 className="text-lg font-semibold">Travel events</h2>
                      </div>
                      <div className="flex items-center gap-2">
                        {activeTrip && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="border border-white/10 bg-black/60"
                            onClick={handleJumpToTripStart}
                            disabled={formatDateForDB(selectedDate) === activeTrip.startDate}
                          >
                            Trip start
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="border border-white/10 bg-black/60"
                          onClick={() => setIsSelectorOpen(true)}
                          disabled={travelEventIds.length === 0}
                        >
                          Edit travel events
                        </Button>
                      </div>
                    </div>
                    {isLoading ? (
                      <div className="text-sm text-muted-foreground">Loading travel events...</div>
                    ) : travelEvents.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-muted-foreground">
                        No travel events logged for this day.
                      </div>
                    ) : (
                      <div className="grid gap-3">
                        {travelEvents.map((event) => (
                          <div
                            key={event.id}
                            className="rounded-xl border border-white/10 bg-black/60 px-4 py-3 text-sm text-muted-foreground"
                          >
                            <span className="font-semibold text-foreground">{getTravelEventLabel(event)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              <Card className="border border-white/5 bg-[#0b0b0b]/85">
                <CardContent className="p-4 sm:p-6 space-y-4">
                  <div>
                    <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Trip timeline</div>
                    <h2 className="text-lg font-semibold">Daily signals</h2>
                  </div>
                  {!activeTrip ? (
                    <div className="text-sm text-muted-foreground">Select a trip to see the timeline.</div>
                  ) : isSummaryLoading ? (
                    <div className="text-sm text-muted-foreground">Loading timeline...</div>
                  ) : tripTimeline.length === 0 ? (
                    <div className="text-sm text-muted-foreground">No travel signals in this range yet.</div>
                  ) : (
                    <div className="space-y-3">
                      {tripTimeline.map((day) => (
                        <div
                          key={day.date}
                          className="rounded-xl border border-white/10 bg-black/60 px-4 py-3 space-y-3"
                        >
                          <div className="text-sm font-semibold text-foreground">
                            {formatDateLowercase(day.date)}
                          </div>
                          {day.travelEvents.length > 0 && (
                            <div className="space-y-2">
                              <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                                Travel
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {day.travelEvents
                                  .slice(0, MAX_TIMELINE_EVENTS_PER_GROUP)
                                  .map((event) => (
                                    <span
                                      key={`${day.date}-${event.id}`}
                                      className={cn(
                                        "inline-flex items-center rounded-full border px-2.5 py-1 text-xs",
                                        getTravelChipTone(event)
                                      )}
                                    >
                                      {getTravelEventLabel(event)}
                                    </span>
                                  ))}
                                {day.travelEvents.length > MAX_TIMELINE_EVENTS_PER_GROUP && (
                                  <span className="inline-flex items-center rounded-full border border-white/10 bg-black/70 px-2.5 py-1 text-xs text-muted-foreground">
                                    +{day.travelEvents.length - MAX_TIMELINE_EVENTS_PER_GROUP} more
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                          {day.categoryBlocks.map((block) => (
                            <div key={`${day.date}-${block.category}`} className="space-y-2">
                              <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                                {CATEGORY_LABELS[block.category] ?? "Other"}
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {block.events
                                  .slice(0, MAX_TIMELINE_EVENTS_PER_GROUP)
                                  .map((event) => (
                                    <span
                                      key={`${day.date}-${block.category}-${event.id}`}
                                      className={cn(
                                        "inline-flex items-center rounded-full border px-2.5 py-1 text-xs",
                                        getCategoryChipTone(block.category)
                                      )}
                                    >
                                      {getTravelEventName(event.id)}
                                    </span>
                                  ))}
                                {block.events.length > MAX_TIMELINE_EVENTS_PER_GROUP && (
                                  <span className="inline-flex items-center rounded-full border border-white/10 bg-black/70 px-2.5 py-1 text-xs text-muted-foreground">
                                    +{block.events.length - MAX_TIMELINE_EVENTS_PER_GROUP} more
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                          {day.locationIds.length > 0 && (
                            <div className="space-y-2">
                              <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                                Places
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {isPlacesLoading ? (
                                  <span className="inline-flex items-center rounded-full border border-white/10 bg-black/70 px-2.5 py-1 text-xs text-muted-foreground">
                                    Loading places...
                                  </span>
                                ) : (
                                  <>
                                    {day.locationIds.slice(0, 4).map((placeId) => (
                                      <span
                                        key={`${day.date}-${placeId}`}
                                        className="inline-flex items-center rounded-full border border-[hsl(var(--magenta))]/30 bg-[hsl(var(--magenta))]/10 px-2.5 py-1 text-xs text-foreground"
                                      >
                                        {getPlaceLabelFromId(placeId)}
                                      </span>
                                    ))}
                                    {day.locationIds.length > 4 && (
                                      <span className="inline-flex items-center rounded-full border border-white/10 bg-black/70 px-2.5 py-1 text-xs text-muted-foreground">
                                        +{day.locationIds.length - 4} more
                                      </span>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {activeSection === "tools" && (
            <div className="space-y-6">
              <Card className="border border-white/5 bg-[#0b0b0b]/85">
                <CardContent className="p-4 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Suggested trips</div>
                      <h2 className="text-lg font-semibold">Normalize history</h2>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="border border-white/10 bg-black/60"
                      onClick={handleScanSuggestions}
                      disabled={isSuggestionsLoading}
                    >
                      {isSuggestionsLoading ? "Scanning..." : "Scan history"}
                    </Button>
                  </div>
                  {isSuggestionsLoading ? (
                    <div className="text-sm text-muted-foreground">Scanning entries for travel clusters...</div>
                  ) : visibleSuggestions.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-muted-foreground">
                      {suggestionsStatus ||
                        (tripSuggestions.length > 0
                          ? "All suggested ranges already exist as trips."
                          : "No suggestions yet. Scan to find past trips.")}
                    </div>
                  ) : (
                    <div className="grid gap-3">
                      {visibleSuggestions.map((suggestion) => {
                        const rawPlaceLabel = suggestion.placeId
                          ? isPlacesLoading
                            ? "Loading places..."
                            : getPlaceLabelFromId(suggestion.placeId)
                          : null
                        const placeLabel =
                          rawPlaceLabel && rawPlaceLabel !== "Unknown place" ? rawPlaceLabel : null
                        const lodgingParts: string[] = []
                        if (suggestion.lodgingCounts.hotel > 0) {
                          lodgingParts.push(`${suggestion.lodgingCounts.hotel} hotel`)
                        }
                        if (suggestion.lodgingCounts.airbnb > 0) {
                          lodgingParts.push(`${suggestion.lodgingCounts.airbnb} Airbnb`)
                        }
                        const lodgingLabel =
                          lodgingParts.length > 0
                            ? lodgingParts.join(" · ")
                            : suggestion.lodgingDays > 0
                              ? `${suggestion.lodgingDays} lodging day${suggestion.lodgingDays === 1 ? "" : "s"}`
                              : "No lodging logged"
                        return (
                          <div
                            key={suggestion.id}
                            className="rounded-xl border border-white/10 bg-black/60 px-4 py-3 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <div className="text-sm font-semibold text-foreground">
                                  {placeLabel ?? "Travel cluster"}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {formatDateLowercase(suggestion.startDate)} →{" "}
                                  {formatDateLowercase(suggestion.endDate)}
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleUseSuggestion(suggestion)}
                                  disabled={suggestionCreatingId === suggestion.id}
                                >
                                  Use range
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() => handleCreateTripFromSuggestion(suggestion)}
                                  disabled={suggestionCreatingId === suggestion.id}
                                >
                                  {suggestionCreatingId === suggestion.id ? "Creating..." : "Create trip"}
                                </Button>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                              <span>{suggestion.days} days</span>
                              <span>·</span>
                              <span>{lodgingLabel}</span>
                              <span>·</span>
                              <span>{suggestion.travelEventCount} travel events</span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                  {suggestionsStatus && visibleSuggestions.length > 0 && (
                    <div className="text-xs text-muted-foreground">{suggestionsStatus}</div>
                  )}
                </CardContent>
              </Card>

              <Card className="border border-white/5 bg-[#0b0b0b]/85">
                <CardContent className="p-4 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Future plans</div>
                      <h2 className="text-lg font-semibold">Clean orphaned tags</h2>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="border border-white/10 bg-black/60"
                        onClick={handleScanFuturePlans}
                        disabled={isFuturePlansLoading || isFuturePlansClearing}
                      >
                        {isFuturePlansLoading ? "Scanning..." : "Scan future"}
                      </Button>
                      {futurePlanClusters.length > 0 && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="border border-white/10"
                          onClick={() => handleClearFuturePlans()}
                          disabled={isFuturePlansClearing}
                        >
                          {isFuturePlansClearing ? "Clearing..." : "Clear all"}
                        </Button>
                      )}
                    </div>
                  </div>
                  {isFuturePlansLoading ? (
                    <div className="text-sm text-muted-foreground">
                      Scanning future entries for travel tags outside trips...
                    </div>
                  ) : futurePlanClusters.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-muted-foreground">
                      {futurePlansStatus ?? "No orphan future plans detected yet."}
                    </div>
                  ) : (
                    <div className="grid gap-3">
                      {futurePlanClusters.map((cluster) => {
                        const rawPlaceLabel = cluster.placeId
                          ? isPlacesLoading
                            ? "Loading places..."
                            : getPlaceLabelFromId(cluster.placeId)
                          : null
                        const placeLabel =
                          rawPlaceLabel && rawPlaceLabel !== "Unknown place" ? rawPlaceLabel : null
                        return (
                          <div
                            key={cluster.id}
                            className="rounded-2xl border border-white/10 bg-black/60 px-4 py-3 space-y-3"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <div className="text-sm font-semibold text-foreground">
                                  {placeLabel ?? "Future trip"}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {formatDateLowercase(cluster.startDate)} →{" "}
                                  {formatDateLowercase(cluster.endDate)} · {cluster.dates.length} day
                                  {cluster.dates.length === 1 ? "" : "s"}
                                </div>
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-muted-foreground hover:text-foreground"
                                onClick={() => handleClearFuturePlans(cluster.dates)}
                                disabled={isFuturePlansClearing}
                              >
                                Clear trip
                              </Button>
                            </div>
                            {cluster.eventCounts.length > 0 && (
                              <div className="flex flex-wrap gap-2">
                                {cluster.eventCounts.map((event) => (
                                  <button
                                    key={`${cluster.id}-${event.id}`}
                                    type="button"
                                    onClick={() => handleClearFuturePlans(cluster.dates, [event.id])}
                                    className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/70 px-3 py-1 text-xs text-foreground transition hover:border-[hsl(var(--magenta))]/40"
                                    disabled={isFuturePlansClearing}
                                  >
                                    <span>{getTravelEventName(event.id)}</span>
                                    <span className="text-muted-foreground">{event.count}x</span>
                                    <span className="text-[10px] text-muted-foreground">Remove</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                  {futurePlansStatus && futurePlanClusters.length > 0 && (
                    <div className="text-xs text-muted-foreground">{futurePlansStatus}</div>
                  )}
                </CardContent>
              </Card>

              <Card className="border border-white/5 bg-[#0b0b0b]/85">
                <CardContent className="p-4 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Trip cars</div>
                      <h2 className="text-lg font-semibold">Linked vehicles</h2>
                    </div>
                    {activeTrip && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="border border-white/10 bg-black/60"
                        onClick={handleTripCarsSave}
                        disabled={isTripCarsSaving || isTripCarsLoading}
                      >
                        {isTripCarsSaving ? "Saving..." : "Save cars"}
                      </Button>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">Sourced from your Cars diary.</div>
                  {!activeTrip ? (
                    <div className="text-sm text-muted-foreground">Select a trip to link cars.</div>
                  ) : isTripCarsLoading ? (
                    <div className="text-sm text-muted-foreground">Loading trip cars...</div>
                  ) : (
                    <div className="space-y-3">
                      <Input
                        value={carSearch}
                        onChange={(event) => setCarSearch(event.target.value)}
                        placeholder="Search cars"
                      />
                      {isCarsLoading ? (
                        <div className="text-sm text-muted-foreground">Loading cars...</div>
                      ) : cars.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-muted-foreground">
                          No diary cars yet. Add entries in the Cars diary.
                        </div>
                      ) : filteredCars.length === 0 ? (
                        <div className="text-sm text-muted-foreground">No cars match this search.</div>
                      ) : (
                        <div className="grid gap-2">
                          {filteredCars.map((car) => {
                            const isSelected = tripCarIds.includes(car.id)
                            return (
                              <button
                                key={car.id}
                                type="button"
                                onClick={() => handleTripCarToggle(car.id)}
                                className={cn(
                                  "rounded-lg border px-3 py-2 text-left text-sm transition",
                                  isSelected
                                    ? "border-[hsl(var(--magenta))]/40 bg-[hsl(var(--magenta))]/10"
                                    : "border-white/10 bg-black/60 hover:border-white/20"
                                )}
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <span className="font-medium text-foreground">{formatCarLabel(car)}</span>
                                  {isSelected && (
                                    <span className="text-xs text-[hsl(var(--magenta))]">Linked</span>
                                  )}
                                </div>
                              </button>
                            )
                          })}
                        </div>
                      )}
                      {tripCarsStatus && (
                        <div className="text-xs text-muted-foreground">{tripCarsStatus}</div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>

      <CalendarModal
        isOpen={isCalendarOpen}
        onClose={() => setIsCalendarOpen(false)}
        onDateSelect={(date) => setSelectedDate(date)}
        selectedDate={selectedDate}
      />

      <EventsSelector
        selectedEvents={travelEvents}
        onSelectionChange={handleTravelEventsChange}
        onClose={() => setIsSelectorOpen(false)}
        isOpen={isSelectorOpen}
        activeDate={formatDateForDB(selectedDate)}
        allowedEventIds={travelEventIds}
        manageTrainingEvents={false}
        manageTravelEvents={false}
        onApplyLodgingRange={isSelectedDateWithinActiveTrip ? undefined : handleApplyLodgingRange}
        onClearLodgingRange={isSelectedDateWithinActiveTrip ? undefined : handleClearLodgingRange}
        locationPickerVariant="travel"
      />

      <EventsSelector
        selectedEvents={itineraryEditingEvents}
        onSelectionChange={handleItinerarySelectionChange}
        onClose={handleCloseItinerarySelector}
        isOpen={isItinerarySelectorOpen}
        activeDate={activeTrip?.startDate ?? formatDateForDB(selectedDate)}
        allowedEventIds={travelEventIds}
        manageTrainingEvents={false}
        manageTravelEvents={false}
        locationPickerVariant="travel"
      />
    </main>
  )
}
