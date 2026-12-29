"use server"

import { getGymsByIds, type GymRow } from "@/app/actions/gyms"
import { getDailyEntryLocations, setDailyEntryLocations } from "@/app/actions/daily-entry-locations"
import {
  getOrCreateEntryByDate,
  type DailyEntryFormData,
} from "@/app/actions/daily-entries"
import {
  getDailySupplementLogsByDate,
  listDailySupplementDefinitions,
} from "@/app/actions/daily-supplements"
import { getOuraStatus } from "@/app/actions/oura"
import { getPlacesWithAncestorsByIds, type PlaceRow } from "@/app/actions/places"
import { listFitnessRoutineDaysAndExercises } from "@/app/actions/fitness-routines"
import { getTravelEventSummariesByDate, type TravelEventSummary } from "@/app/actions/travel"
import { getWorkoutEntriesByDate, type WorkoutEntryRow } from "@/app/actions/workout-entries"
import { deriveEventLocationIds } from "@/features/daily/domain/location-derivation"
import { projectRecoveryEventsFromLogs } from "@/features/daily/domain/recovery-event-projection"
import { loadServerConfig } from "@/lib/config/server"
import type { DailySupplementDefinition, SupplementData } from "@/lib/daily-settings"
import type { WeedUsageValue } from "@/lib/weed"

const TRAINING_WORKOUT_EVENT_IDS = new Set(["upper_a", "lower_a", "upper_b", "lower_b"])
const TRAINING_RECOVERY_EVENT_IDS = new Set(["walking", "running", "swimming", "hiking"])
const TRAINING_REST_EVENT_ID = "rest_day"
const FITNESS_MANAGED_EVENT_IDS = new Set(["sauna", "hot_tub", "steam_room", TRAINING_REST_EVENT_ID])
const EVENT_CATEGORY_BY_ID = new Map(loadServerConfig().events.map((event) => [event.id, event.category]))

type DailyEvent = DailyEntryFormData["events"][number]
type DailyEntryRow = NonNullable<Awaited<ReturnType<typeof getOrCreateEntryByDate>>>
type OuraStatusPayload = Awaited<ReturnType<typeof getOuraStatus>>
type RoutineBundle = Awaited<ReturnType<typeof listFitnessRoutineDaysAndExercises>>

export type DailyBootstrapPayload = {
  entry: DailyEntryRow
  supplementDefinitions: DailySupplementDefinition[] | null
  supplementLogs: Record<string, SupplementData> | null
  fitnessSummaryEvents: DailyEvent[]
  travelSummaryEvents: DailyEvent[]
  editableEvents: DailyEvent[]
  ouraStatus: OuraStatusPayload | null
  ouraStatusError: string | null
  locationIds: string[]
  manualLocationIds: string[]
  eventLocationIds: string[]
  gyms: GymRow[]
  places: PlaceRow[]
}

const areEventsEqual = (left: DailyEvent[], right: DailyEvent[]) => {
  if (left.length !== right.length) return false
  for (let index = 0; index < left.length; index += 1) {
    const leftEvent = left[index]
    const rightEvent = right[index]
    if (!rightEvent) return false
    if (leftEvent.id !== rightEvent.id) return false
    if ((leftEvent.gymId ?? null) !== (rightEvent.gymId ?? null)) return false
    const leftDrilldown = leftEvent.drilldown ? JSON.stringify(leftEvent.drilldown) : null
    const rightDrilldown = rightEvent.drilldown ? JSON.stringify(rightEvent.drilldown) : null
    if (leftDrilldown !== rightDrilldown) return false
  }
  return true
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

const normalizeWeedEvent = (event: DailyEvent): DailyEvent => {
  if (event.id !== "weed") return event
  const drilldown = event.drilldown
  if (!drilldown || drilldown.type === "weed_usage") return event
  if (drilldown.type === "usage" && typeof drilldown.value === "string") {
    return {
      ...event,
      drilldown: {
        type: "weed_usage",
        value: {
          usageLevel: drilldown.value,
          entries: [],
        } as WeedUsageValue,
      },
    }
  }
  return event
}

const buildTravelSummaryEvents = (travelEventSummaries: TravelEventSummary[]): DailyEvent[] =>
  travelEventSummaries.map((event) =>
    event.drilldown
      ? {
          id: event.eventId,
          drilldown: event.drilldown as DailyEvent["drilldown"],
        }
      : { id: event.eventId }
  )

const isTravelManagedEvent = (event: DailyEvent) => (EVENT_CATEGORY_BY_ID.get(event.id) ?? "") === "travel"
const isFitnessManagedEvent = (event: DailyEvent) =>
  (EVENT_CATEGORY_BY_ID.get(event.id) ?? "") === "physical_activity" || FITNESS_MANAGED_EVENT_IDS.has(event.id)

const reconcileTrainingManagedEvents = (
  currentEvents: DailyEvent[],
  workoutEntries: WorkoutEntryRow[],
  routineBundle: RoutineBundle
) => {
  const trainingDayIds = new Set([
    ...Array.from(TRAINING_WORKOUT_EVENT_IDS),
    ...((routineBundle?.days ?? [])
      .filter((item) => item.day.day_type === "training")
      .map((item) => item.day.day_key)),
  ])
  const recoveryDayKeys = new Set(
    ((routineBundle?.days ?? [])
      .filter((item) => item.day.day_type === "active_recovery")
      .map((item) => item.day.day_key))
  )
  if (recoveryDayKeys.size === 0) {
    recoveryDayKeys.add("active_recovery")
  }
  const restDayKeys = new Set(
    ((routineBundle?.days ?? [])
      .filter((item) => item.day.day_type === "full_rest")
      .map((item) => item.day.day_key))
  )
  if (restDayKeys.size === 0) {
    restDayKeys.add("rest")
  }

  const managedTrainingEventIds = new Set<string>([
    ...Array.from(trainingDayIds),
    ...Array.from(TRAINING_RECOVERY_EVENT_IDS),
    TRAINING_REST_EVENT_ID,
  ])
  const workoutDays = new Set<string>(workoutEntries.map((workout) => workout.program_day))
  const hasActiveRecovery = workoutEntries.some((workout) => recoveryDayKeys.has(workout.program_day))
  const hasRest = workoutEntries.some((workout) => restDayKeys.has(workout.program_day))
  const existingById = new Map(currentEvents.map((event) => [event.id, event]))
  const gymByDay = new Map<string, string | null>(
    workoutEntries.map((entry) => [entry.program_day, entry.gym_id ?? null])
  )
  const expectedTraining = new Map<string, DailyEvent>()

  trainingDayIds.forEach((eventId) => {
    if (!workoutDays.has(eventId)) return
    const gymId = gymByDay.get(eventId) ?? null
    expectedTraining.set(
      eventId,
      existingById.get(eventId) ?? (gymId ? { id: eventId, gymId } : { id: eventId })
    )
  })

  if (hasRest) {
    expectedTraining.set(
      TRAINING_REST_EVENT_ID,
      existingById.get(TRAINING_REST_EVENT_ID) ?? { id: TRAINING_REST_EVENT_ID }
    )
  }

  if (hasActiveRecovery) {
    const recoveryEntry = workoutEntries.find((workout) => recoveryDayKeys.has(workout.program_day))
    const recoveryEvents = projectRecoveryEventsFromLogs(recoveryEntry?.lifts ?? [], currentEvents)
    recoveryEvents.forEach((event) => expectedTraining.set(event.id, event))
  }

  const mergedEvents: DailyEvent[] = []
  currentEvents.forEach((event) => {
    if (managedTrainingEventIds.has(event.id)) {
      const replacement = expectedTraining.get(event.id)
      if (replacement) {
        mergedEvents.push(replacement)
        expectedTraining.delete(event.id)
      }
      return
    }
    mergedEvents.push(event)
  })
  expectedTraining.forEach((event) => mergedEvents.push(event))

  return mergedEvents
}

export async function getDailyBootstrap(dateString: string): Promise<DailyBootstrapPayload> {
  const [
    entry,
    supplementDefinitions,
    supplementLogs,
    ouraStatusResult,
    travelEventSummaries,
    workoutEntries,
    routineBundle,
  ] = await Promise.all([
    getOrCreateEntryByDate(dateString),
    listDailySupplementDefinitions().catch((error) => {
      console.error("Error loading supplement definitions:", error)
      return null
    }),
    getDailySupplementLogsByDate(dateString).catch((error) => {
      console.error("Error loading supplement logs:", error)
      return null
    }),
    getOuraStatus()
      .then((status) => ({ status, error: null as string | null }))
      .catch((error) => ({
        status: null,
        error: error instanceof Error ? error.message : "Failed to load Oura status.",
      })),
    getTravelEventSummariesByDate(dateString).catch((error) => {
      console.error("Error loading travel events:", error)
      return [] as TravelEventSummary[]
    }),
    getWorkoutEntriesByDate(dateString).catch((error) => {
      console.error("Error loading workout entries:", error)
      return [] as WorkoutEntryRow[]
    }),
    listFitnessRoutineDaysAndExercises().catch((error) => {
      console.error("Error loading routine bundle:", error)
      return null as RoutineBundle
    }),
  ])

  if (!entry) {
    throw new Error("Failed to load daily entry.")
  }

  let nextEntry: DailyEntryRow = entry
  let reconciledEvents = (((entry.events as DailyEvent[] | null) ?? []) as DailyEvent[]).map(normalizeWeedEvent)

  try {
    const mergedEvents = reconcileTrainingManagedEvents(reconciledEvents, workoutEntries, routineBundle)
    if (!areEventsEqual(reconciledEvents, mergedEvents)) {
      reconciledEvents = mergedEvents
      nextEntry = {
        ...entry,
        events: mergedEvents,
      }
    } else if (!areEventsEqual((((entry.events as DailyEvent[] | null) ?? []) as DailyEvent[]), reconciledEvents)) {
      nextEntry = {
        ...entry,
        events: reconciledEvents,
      }
    }
  } catch (error) {
    console.error("Error validating training events:", error)
  }

  const travelSummaryEvents = buildTravelSummaryEvents(travelEventSummaries)
  const fitnessSummaryEvents = reconciledEvents.filter((event) => isFitnessManagedEvent(event))
  const editableEvents = reconciledEvents.filter(
    (event) => !isFitnessManagedEvent(event) && !isTravelManagedEvent(event)
  )
  const projectedEvents = [...editableEvents, ...fitnessSummaryEvents, ...travelSummaryEvents]

  const locationRows = await getDailyEntryLocations(entry.id).catch((error) => {
    console.error("Error loading entry locations:", error)
    return []
  })
  const storedLocationIds = locationRows.map((location) => location.place_id)

  const gymIds = Array.from(
    new Set(projectedEvents.map((event) => event.gymId).filter((gymId): gymId is string => Boolean(gymId)))
  )
  const gyms = gymIds.length > 0
    ? await getGymsByIds(gymIds).catch((error) => {
        console.error("Error loading gyms for daily bootstrap:", error)
        return [] as GymRow[]
      })
    : []
  const gymDetailsById = gyms.reduce<Record<string, GymRow>>((acc, gym) => {
    acc[gym.id] = gym
    return acc
  }, {})

  const eventLocationIds = deriveEventLocationIds(projectedEvents, (gymId) => gymDetailsById[gymId]?.place_id ?? null)
  const mergedLocationIds = mergeIds(storedLocationIds, eventLocationIds)
  if (!areIdSetsEqual(storedLocationIds, mergedLocationIds)) {
    await setDailyEntryLocations(entry.id, mergedLocationIds).catch((error) => {
      console.error("Error syncing daily entry locations during bootstrap:", error)
    })
  }
  const manualLocationIds = mergedLocationIds.filter((placeId) => !eventLocationIds.includes(placeId))
  const places = mergedLocationIds.length > 0
    ? await getPlacesWithAncestorsByIds(mergedLocationIds).catch((error) => {
        console.error("Error loading places for daily bootstrap:", error)
        return [] as PlaceRow[]
      })
    : []

  return {
    entry: nextEntry,
    supplementDefinitions,
    supplementLogs,
    fitnessSummaryEvents,
    travelSummaryEvents,
    editableEvents,
    ouraStatus: ouraStatusResult.status,
    ouraStatusError: ouraStatusResult.error,
    locationIds: mergedLocationIds,
    manualLocationIds,
    eventLocationIds,
    gyms,
    places,
  }
}
