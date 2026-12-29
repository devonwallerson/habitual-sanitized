"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { Activity, Building2, Car, ChevronLeft, ChevronRight, Dumbbell, Flame, Home, Plane, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { getCalendarDays, formatDateForDB } from "@/lib/calendar-utils"
import { dateStringToDate } from "@/lib/date-utils"
import { calculateCompletion, wasEditedAfterDayEnd } from "@/lib/completion-calculator"
import { getEntriesForDateRange, getFirstEntryDate } from "@/app/actions/daily-entries"
import { getLocationTagsForRange, type LocationTagRow } from "@/app/actions/location-tags"
import { getWorkoutEntriesForRange, type WorkoutEntryRow } from "@/app/actions/workout-entries"
import { getPlaces, type PlaceRow } from "@/app/actions/places"
import type { DailyEntry } from "@/lib/daily-entries"
import type { WorkoutDayId } from "@/lib/workouts"

interface CalendarModalProps {
  isOpen: boolean
  onClose: () => void
  onDateSelect: (date: Date) => void
  selectedDate?: Date
  mode?: "default" | "workouts"
}

type WorkoutQuality = "good" | "mid" | "bad"
type WorkoutIconType = "workout" | "recovery" | "rest"
type WorkoutIconInfo = { type: WorkoutIconType; quality?: WorkoutQuality | null }
type DailyEntryEvent = NonNullable<DailyEntry["events"]>[number]

const WORKOUT_DAY_IDS: WorkoutDayId[] = ["upper_a", "lower_a", "upper_b", "lower_b"]
const WORKOUT_DAY_ID_SET = new Set(WORKOUT_DAY_IDS)
const ACTIVE_RECOVERY_EVENT_IDS = new Set(["walking", "running", "swimming", "basketball", "hiking"])
const WELLNESS_EVENT_IDS = new Set(["sauna", "hot_tub", "steam_room"])
const WORKOUT_QUALITY_VALUES = new Set<WorkoutQuality>(["good", "mid", "bad"])
const MIN_CALENDAR_MONTH = new Date(2026, 0, 1)

export function CalendarModal({
  isOpen,
  onClose,
  onDateSelect,
  selectedDate,
  mode = "default",
}: CalendarModalProps) {
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [entries, setEntries] = useState<Record<string, DailyEntry>>({})
  const [firstEntryDate, setFirstEntryDate] = useState<string | null>(null)
  const [isFirstEntryLoaded, setIsFirstEntryLoaded] = useState(false)
  const [isEntriesLoaded, setIsEntriesLoaded] = useState(false)
  const [workoutEntries, setWorkoutEntries] = useState<WorkoutEntryRow[]>([])
  const [places, setPlaces] = useState<PlaceRow[]>([])
  const [locationTags, setLocationTags] = useState<LocationTagRow[]>([])
  const [isPlacesLoaded, setIsPlacesLoaded] = useState(false)
  const [touchStart, setTouchStart] = useState<number | null>(null)
  const [touchEnd, setTouchEnd] = useState<number | null>(null)
  
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const year = currentMonth.getFullYear()
  const month = currentMonth.getMonth()
  const calendarDays = getCalendarDays(year, month)

  // Load first entry date on mount
  useEffect(() => {
    if (!isOpen) return

    async function loadFirstEntryDate() {
      setIsFirstEntryLoaded(false)
      try {
        const firstDate = await getFirstEntryDate()
        setFirstEntryDate(firstDate)
      } catch (error) {
        console.error("Error loading first entry date:", error)
      } finally {
        setIsFirstEntryLoaded(true)
      }
    }

    loadFirstEntryDate()
  }, [isOpen])

  // Load entries for current month view
  useEffect(() => {
    if (!isOpen) return

    async function loadEntries() {
      setIsEntriesLoaded(false)
      const firstDay = calendarDays[0]?.date ?? new Date(year, month, 1)
      const lastDay = calendarDays[calendarDays.length - 1]?.date ?? new Date(year, month + 1, 0)
      const startDate = formatDateForDB(firstDay)
      const endDate = formatDateForDB(lastDay)

      try {
        const [monthEntries, monthLocationTags, monthWorkouts] = await Promise.all([
          getEntriesForDateRange(startDate, endDate),
          getLocationTagsForRange(startDate, endDate),
          mode === "workouts" ? getWorkoutEntriesForRange(startDate, endDate) : Promise.resolve([]),
        ])
        const entriesMap: Record<string, DailyEntry> = {}
        monthEntries.forEach((entry: any) => {
          entriesMap[entry.date] = entry as DailyEntry
        })
        setEntries(entriesMap)
        setLocationTags(monthLocationTags)
        setWorkoutEntries(monthWorkouts as WorkoutEntryRow[])
      } catch (error) {
        console.error("Error loading entries:", error)
      } finally {
        setIsEntriesLoaded(true)
      }
    }

    loadEntries()
  }, [isOpen, mode, year, month])

  useEffect(() => {
    if (!isOpen || isPlacesLoaded) return
    let isActive = true

    async function loadPlaces() {
      try {
        const data = await getPlaces()
        if (isActive) {
          setPlaces(data)
        }
      } catch (error) {
        console.error("Error loading places:", error)
      } finally {
        if (isActive) {
          setIsPlacesLoaded(true)
        }
      }
    }

    loadPlaces()
    return () => {
      isActive = false
    }
  }, [isOpen, isPlacesLoaded])

  // Reset to current month when opening
  useEffect(() => {
    if (isOpen) {
      setCurrentMonth(new Date())
    }
  }, [isOpen])

  const isAtMinMonth = year === MIN_CALENDAR_MONTH.getFullYear() && month === MIN_CALENDAR_MONTH.getMonth()

  const handlePreviousMonth = () => {
    if (isAtMinMonth) return
    const previousMonth = new Date(year, month - 1, 1)
    if (previousMonth < MIN_CALENDAR_MONTH) {
      setCurrentMonth(MIN_CALENDAR_MONTH)
      return
    }
    setCurrentMonth(previousMonth)
  }

  const handleNextMonth = () => {
    setCurrentMonth(new Date(year, month + 1, 1))
  }

  // Swipe handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchEnd(null)
    setTouchStart(e.targetTouches[0].clientX)
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    setTouchEnd(e.targetTouches[0].clientX)
  }

  const handleTouchEnd = () => {
    if (!touchStart || !touchEnd) return
    const distance = touchStart - touchEnd
    const isLeftSwipe = distance > 50
    const isRightSwipe = distance < -50

    if (isLeftSwipe) {
      handleNextMonth()
    }
    if (isRightSwipe) {
      handlePreviousMonth()
    }
  }

  const handleDayClick = (date: Date) => {
    // Don't allow clicking on future days
    const dayDate = new Date(date)
    dayDate.setHours(0, 0, 0, 0)
    if (dayDate > today) {
      return
    }
    if (dayDate < MIN_CALENDAR_MONTH) {
      return
    }

    onDateSelect(date)
    onClose()
  }

  const placeMap = useMemo(() => new Map(places.map((place) => [place.id, place])), [places])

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

  const locationCountByDate = useMemo(() => {
    const map = new Map<string, number>()
    locationTags.forEach((tag) => {
      if (!tag.date) return
      map.set(tag.date, (map.get(tag.date) ?? 0) + 1)
    })
    return map
  }, [locationTags])

  const vacationDatesFromEvents = useMemo(() => {
    const dates = new Set<string>()
    Object.values(entries).forEach((entry) => {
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

  const lodgingByDate = useMemo(() => {
    const map = new Map<string, "hotel" | "airbnb">()
    Object.values(entries).forEach((entry) => {
      if (!entry?.events) return
      const hasHotel = entry.events.some((event) => event.id === "hotel")
      const hasAirbnb = entry.events.some((event) => event.id === "airbnb")
      if (hasHotel) {
        map.set(entry.date, "hotel")
      } else if (hasAirbnb) {
        map.set(entry.date, "airbnb")
      }
    })
    return map
  }, [entries])

  const workoutEntriesByDate = useMemo(() => {
    const map = new Map<string, Set<WorkoutDayId>>()
    workoutEntries.forEach((entry) => {
      const existing = map.get(entry.date) ?? new Set<WorkoutDayId>()
      existing.add(entry.program_day as WorkoutDayId)
      map.set(entry.date, existing)
    })
    return map
  }, [workoutEntries])

  const vacationModeByDate = useMemo(() => {
    const modeByDate = new Map<string, "road_trip" | "flight">()
    if (vacationDates.size === 0) return modeByDate

    const sortedDates = Array.from(vacationDates).sort()

    const isNextDay = (prev: string, next: string) => {
      const prevDate = dateStringToDate(prev)
      prevDate.setDate(prevDate.getDate() + 1)
      return formatDateForDB(prevDate) === next
    }

    const hasEvent = (dateString: string, eventId: string) => {
      const entry = entries[dateString]
      return Boolean(entry?.events?.some((event) => event.id === eventId))
    }

    let segment: string[] = []
    const flushSegment = () => {
      if (segment.length === 0) return
      const hasFlight = segment.some((date) => hasEvent(date, "flight"))
      const startHasRoadTrip = hasEvent(segment[0], "road_trip")
      const endHasRoadTrip = hasEvent(segment[segment.length - 1], "road_trip")
      const mode = !hasFlight && startHasRoadTrip && endHasRoadTrip ? "road_trip" : "flight"
      segment.forEach((date) => modeByDate.set(date, mode))
      segment = []
    }

    sortedDates.forEach((dateString) => {
      if (segment.length === 0) {
        segment = [dateString]
        return
      }
      const last = segment[segment.length - 1]
      if (isNextDay(last, dateString)) {
        segment.push(dateString)
      } else {
        flushSegment()
        segment = [dateString]
      }
    })
    flushSegment()
    return modeByDate
  }, [entries, vacationDates])

  const CALENDAR_ICON_START = "2026-01-01"

  const getWorkoutQualityFromEvent = (event: DailyEntryEvent) => {
    if (event?.drilldown?.type === "workout_quality") {
      const value = event.drilldown.value
      if (value === "good" || value === "mid" || value === "bad") {
        return value as WorkoutQuality
      }
    }
    const legacy = (event as { usage?: string }).usage
    if (legacy && WORKOUT_QUALITY_VALUES.has(legacy as WorkoutQuality)) {
      return legacy as WorkoutQuality
    }
    return null
  }

  const getWorkoutQualityForDate = (dateString: string): WorkoutQuality | null => {
    const entry = entries[dateString]
    const events = entry?.events ?? []
    if (events.length === 0) return null
    const qualities = events
      .filter((event) => WORKOUT_DAY_ID_SET.has(event.id as WorkoutDayId))
      .map((event) => getWorkoutQualityFromEvent(event))
      .filter((value): value is WorkoutQuality => Boolean(value))
    if (qualities.includes("bad")) return "bad"
    if (qualities.includes("mid")) return "mid"
    if (qualities.includes("good")) return "good"
    return null
  }

  const getWorkoutIconInfo = (dateString: string): WorkoutIconInfo | null => {
    const entry = entries[dateString]
    const events = entry?.events ?? []
    const dayEntries = workoutEntriesByDate.get(dateString)
    const hasWorkoutEntry = WORKOUT_DAY_IDS.some((id) => dayEntries?.has(id))
    const hasWorkoutEvent = events.some((event) => WORKOUT_DAY_ID_SET.has(event.id as WorkoutDayId))
    const hasLegacyWorkout = events.some((event) => event.id === "legacy_workout")
    const hasWorkout = hasWorkoutEntry || hasWorkoutEvent || hasLegacyWorkout
    const hasRecoveryEntry = dayEntries?.has("active_recovery") ?? false
    const hasRecoveryEvent = events.some((event) => ACTIVE_RECOVERY_EVENT_IDS.has(event.id))
    const hasRecovery = hasRecoveryEntry || hasRecoveryEvent
    const hasRestEntry = dayEntries?.has("rest") ?? false
    const hasRestEvent = events.some(
      (event) => event.id === "rest_day" || WELLNESS_EVENT_IDS.has(event.id)
    )
    const hasRest = hasRestEntry || hasRestEvent
    if (hasWorkout) {
      return { type: "workout", quality: getWorkoutQualityForDate(dateString) }
    }
    if (hasRecovery) return { type: "recovery" }
    if (hasRest) return { type: "rest" }
    return null
  }

  const getWorkoutToneClass = (quality?: WorkoutQuality | null) => {
    if (quality === "bad") return "text-rose-400"
    if (quality === "mid") return "text-amber-400"
    return "text-emerald-400"
  }

  const getDayIndicator = (dateString: string, date: Date): string | null => {
    if (!isFirstEntryLoaded || !isEntriesLoaded) {
      return null
    }

    if (dateString < CALENDAR_ICON_START) {
      return null
    }

    // If before first entry date, don't show indicator
    if (firstEntryDate && dateString < firstEntryDate) {
      return null
    }

    // If future date, don't show indicator
    const dayDate = new Date(date)
    dayDate.setHours(0, 0, 0, 0)
    if (dayDate > today) {
      return null
    }

    const entry = entries[dateString]
    
    // If no entry but after first entry date, it's incomplete (red)
    if (!entry) {
      return 'red'
    }

    const completion = calculateCompletion(entry, {
      locationCount: locationCountByDate.get(dateString) ?? 0,
    })
    const editedAfterDayEnd = wasEditedAfterDayEnd(entry)

    if (completion.color === 'green' && editedAfterDayEnd) {
      return 'green-light'
    }

    return completion.color
  }

  const isFutureDay = (date: Date): boolean => {
    const dayDate = new Date(date)
    dayDate.setHours(0, 0, 0, 0)
    return dayDate > today
  }

  const monthNames = [
    "january", "february", "march", "april", "may", "june",
    "july", "august", "september", "october", "november", "december"
  ]

  const dayNames = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]

  const firstEntryIndex = firstEntryDate
    ? calendarDays.findIndex((day) => formatDateForDB(day.date) === firstEntryDate)
    : -1

  if (!isOpen) return null

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Sheet container — inline styles guarantee rendering regardless of Tailwind JIT */}
      <div
        style={{
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 51,
          display: "flex",
          flexDirection: "column",
          width: "100%",
          height: "84svh",
          background: "hsl(var(--card))",
          borderTop: "1px solid hsl(var(--border))",
          borderLeft: "1px solid hsl(var(--border))",
          borderRight: "1px solid hsl(var(--border))",
          borderRadius: "1.25rem 1.25rem 0 0",
          boxShadow: "0 -8px 40px rgba(0,0,0,0.5)",
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {/* Drag handle */}
        <div className="flex justify-center pt-2.5 pb-0.5 shrink-0">
          <div className="h-1 w-10 rounded-full bg-white/20" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border shrink-0">
          <h2 className="text-lg font-semibold capitalize">
            {monthNames[month]} {year}
          </h2>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={handlePreviousMonth}
              className="h-8 w-8"
              disabled={isAtMinMonth}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleNextMonth}
              className="h-8 w-8"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="h-8 w-8"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Day names */}
        <div className="grid grid-cols-7 gap-1 px-2 pt-1 pb-2 border-b border-border shrink-0">
          {dayNames.map((day) => (
            <div
              key={day}
              className="text-xs font-medium text-muted-foreground text-center uppercase"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Calendar grid */}
        <div className="flex-1 overflow-y-auto p-2">
          <div className="grid grid-cols-7 gap-1">
            {calendarDays.map((day, index) => {
              const dateString = formatDateForDB(day.date)
              const indicator = getDayIndicator(dateString, day.date)
              const isVacation = vacationDates.has(dateString)
              const entry = entries[dateString]
              const hasRoadTrip = Boolean(entry?.events?.some((event) => event.id === "road_trip"))
              const hasFlight = Boolean(entry?.events?.some((event) => event.id === "flight"))
              const travelMode = hasRoadTrip ? "road_trip" : hasFlight ? "flight" : null
              const isRoadTripVacation = vacationModeByDate.get(dateString) === "road_trip"
              const lodgingType = lodgingByDate.get(dateString) ?? null
              const allowNonVacationIcons = dateString >= CALENDAR_ICON_START
              const allowTravelIcons = mode !== "workouts" && allowNonVacationIcons
              const workoutIcon = mode === "workouts" ? getWorkoutIconInfo(dateString) : null
              const isSelected = selectedDate && formatDateForDB(selectedDate) === dateString
              const isFuture = isFutureDay(day.date)
              const isBeforeMin = day.date < MIN_CALENDAR_MONTH
              const isDisabled = isFuture || isBeforeMin

              const delayIndex = firstEntryIndex >= 0 ? Math.max(0, index - firstEntryIndex) : index
              const indicatorDelayMs = Math.min(delayIndex * 18, 600)
              const showEmptyDash =
                mode === "workouts" &&
                allowNonVacationIcons &&
                !workoutIcon &&
                !isDisabled &&
                isEntriesLoaded

              return (
                <button
                  key={index}
                  onClick={() => handleDayClick(day.date)}
                  disabled={isDisabled}
                  className={cn(
                    "aspect-square rounded-xl text-sm font-medium transition-colors",
                    "flex items-center justify-center relative",
                    "touch-manipulation min-h-[2.75rem]",
                    !day.isCurrentMonth && "text-muted-foreground/40",
                    day.isToday && !isSelected && "ring-2 ring-primary/60 bg-white/5",
                    isSelected && "bg-primary text-primary-foreground",
                    !isSelected && day.isCurrentMonth && !isDisabled && "hover:bg-accent active:bg-accent/80",
                    !isSelected && !day.isCurrentMonth && !isDisabled && "hover:bg-accent/50",
                    isDisabled && "opacity-25 blur-[0.5px] cursor-not-allowed"
                  )}
                >
                  {day.dayOfMonth}
                  {mode === "workouts" && allowNonVacationIcons ? (
                    workoutIcon ? (
                      workoutIcon.type === "workout" ? (
                        <Dumbbell
                          className={cn(
                            "absolute bottom-0.5 left-1/2 h-3 w-3 -translate-x-1/2",
                            getWorkoutToneClass(workoutIcon.quality),
                            isFirstEntryLoaded && isEntriesLoaded && "calendar-indicator-animate"
                          )}
                          style={
                            isFirstEntryLoaded && isEntriesLoaded
                              ? { animationDelay: `${indicatorDelayMs}ms` }
                              : undefined
                          }
                        />
                      ) : workoutIcon.type === "recovery" ? (
                        <Activity
                          className={cn(
                            "absolute bottom-0.5 left-1/2 h-3 w-3 -translate-x-1/2 text-teal-400",
                            isFirstEntryLoaded && isEntriesLoaded && "calendar-indicator-animate"
                          )}
                          style={
                            isFirstEntryLoaded && isEntriesLoaded
                              ? { animationDelay: `${indicatorDelayMs}ms` }
                              : undefined
                          }
                        />
                      ) : (
                        <Flame
                          className={cn(
                            "absolute bottom-0.5 left-1/2 h-3 w-3 -translate-x-1/2 text-[hsl(var(--magenta))] stroke-[3.25]",
                            isFirstEntryLoaded && isEntriesLoaded && "calendar-indicator-animate"
                          )}
                          style={
                            isFirstEntryLoaded && isEntriesLoaded
                              ? { animationDelay: `${indicatorDelayMs}ms` }
                              : undefined
                          }
                        />
                      )
                    ) : showEmptyDash ? (
                      <span
                        className={cn(
                          "absolute bottom-1 left-1/2 h-0.5 w-3 -translate-x-1/2 rounded-full bg-red-500",
                          isFirstEntryLoaded && isEntriesLoaded && "calendar-indicator-animate"
                        )}
                        style={
                          isFirstEntryLoaded && isEntriesLoaded
                            ? { animationDelay: `${indicatorDelayMs}ms` }
                            : undefined
                        }
                      />
                    ) : null
                  ) : allowTravelIcons && travelMode ? (
                    travelMode === "road_trip" ? (
                      <Car
                        className={cn(
                          "absolute bottom-0.5 left-1/2 h-3 w-3 -translate-x-1/2 text-sky-400",
                          isFirstEntryLoaded && isEntriesLoaded && "calendar-indicator-animate"
                        )}
                        style={
                          isFirstEntryLoaded && isEntriesLoaded
                            ? { animationDelay: `${indicatorDelayMs}ms` }
                            : undefined
                        }
                      />
                    ) : (
                      <Plane
                        className={cn(
                          "absolute bottom-0.5 left-1/2 h-3 w-3 -translate-x-1/2 text-sky-400",
                          isFirstEntryLoaded && isEntriesLoaded && "calendar-indicator-animate"
                        )}
                        style={
                          isFirstEntryLoaded && isEntriesLoaded
                            ? { animationDelay: `${indicatorDelayMs}ms` }
                            : undefined
                        }
                      />
                    )
                  ) : allowTravelIcons && lodgingType ? (
                    lodgingType === "hotel" ? (
                      <Building2
                        className={cn(
                          "absolute bottom-0.5 left-1/2 h-3 w-3 -translate-x-1/2 text-sky-400",
                          isFirstEntryLoaded && isEntriesLoaded && "calendar-indicator-animate"
                        )}
                        style={
                          isFirstEntryLoaded && isEntriesLoaded
                            ? { animationDelay: `${indicatorDelayMs}ms` }
                            : undefined
                        }
                      />
                    ) : (
                      <Home
                        className={cn(
                          "absolute bottom-0.5 left-1/2 h-3 w-3 -translate-x-1/2 text-sky-400",
                          isFirstEntryLoaded && isEntriesLoaded && "calendar-indicator-animate"
                        )}
                        style={
                          isFirstEntryLoaded && isEntriesLoaded
                            ? { animationDelay: `${indicatorDelayMs}ms` }
                            : undefined
                        }
                      />
                    )
                  ) : allowTravelIcons && isVacation ? (
                    isRoadTripVacation ? (
                      <Car
                        className={cn(
                          "absolute bottom-0.5 left-1/2 h-3 w-3 -translate-x-1/2 text-sky-400",
                          isFirstEntryLoaded && isEntriesLoaded && "calendar-indicator-animate"
                        )}
                        style={
                          isFirstEntryLoaded && isEntriesLoaded
                            ? { animationDelay: `${indicatorDelayMs}ms` }
                            : undefined
                        }
                      />
                    ) : (
                      <Plane
                        className={cn(
                          "absolute bottom-0.5 left-1/2 h-3 w-3 -translate-x-1/2 text-sky-400",
                          isFirstEntryLoaded && isEntriesLoaded && "calendar-indicator-animate"
                        )}
                        style={
                          isFirstEntryLoaded && isEntriesLoaded
                            ? { animationDelay: `${indicatorDelayMs}ms` }
                            : undefined
                        }
                      />
                    )
                  ) : mode !== "workouts" ? (
                    indicator ? (
                      <div
                        className={cn(
                          "absolute bottom-1 left-1/2 -translate-x-1/2 h-1.5 w-1.5 rounded-full",
                          isFirstEntryLoaded &&
                            isEntriesLoaded &&
                            "calendar-indicator-animate",
                          indicator === 'green' && "bg-green-500",
                          indicator === 'green-light' && "bg-green-400",
                          indicator === 'orange-light' && "bg-orange-400",
                          indicator === 'orange-dark' && "bg-orange-600",
                          indicator === 'red' && "bg-red-500"
                        )}
                        style={
                          isFirstEntryLoaded && isEntriesLoaded
                            ? { animationDelay: `${indicatorDelayMs}ms` }
                            : undefined
                        }
                      />
                    ) : null
                  ) : null}
                </button>
              )
            })}
          </div>
        </div>

        {/* Legend */}
        {mode === "workouts" ? (
          <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-border shrink-0">
            <div className="flex flex-wrap items-center justify-center gap-4 text-xs">
              <div className="flex items-center gap-1.5">
                <Dumbbell className="h-3 w-3 text-emerald-400" />
                <Dumbbell className="h-3 w-3 text-amber-400" />
                <Dumbbell className="h-3 w-3 text-rose-400" />
                <span className="text-muted-foreground">workout quality</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Activity className="h-3 w-3 text-teal-400" />
                <span className="text-muted-foreground">active recovery</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Flame className="h-3 w-3 text-[hsl(var(--magenta))] stroke-[3.25]" />
                <span className="text-muted-foreground">full rest</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-0.5 w-3 rounded-full bg-red-500" />
                <span className="text-muted-foreground">no activity</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-border shrink-0">
            <div className="flex items-center justify-center gap-4 text-xs">
              <div className="flex items-center gap-1.5">
                <div className="h-2 w-2 rounded-full bg-green-500" />
                <span className="text-muted-foreground">complete</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="h-2 w-2 rounded-full bg-green-400" />
                <span className="text-muted-foreground">late</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="h-2 w-2 rounded-full bg-orange-400" />
                <span className="text-muted-foreground">partial</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="h-2 w-2 rounded-full bg-red-500" />
                <span className="text-muted-foreground">incomplete</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Plane className="h-3 w-3 text-sky-400" />
                <Car className="h-3 w-3 text-sky-400" />
                <Building2 className="h-3 w-3 text-sky-400" />
                <Home className="h-3 w-3 text-sky-400" />
                <span className="text-muted-foreground">travel & lodging</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
