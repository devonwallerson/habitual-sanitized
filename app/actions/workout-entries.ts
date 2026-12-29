"use server"

import { createClient } from "@/lib/supabase-server"
import { revalidatePath } from "next/cache"
import type { LiftLog } from "@/lib/workouts"
import { formatDateForDB } from "@/lib/calendar-utils"
import { dateStringToDate } from "@/lib/date-utils"
import {
  ensureFitnessRoutineSeeded,
  listFitnessRoutineDaysAndExercises,
} from "@/app/actions/fitness-routines"
import {
  getEntryEventSnapshots,
  getOrCreateEntryByDate,
  updateEntryByDate,
  type DailyEntryEventSnapshot,
} from "@/app/actions/daily-entries"
import { getDailyEntryLocations, setDailyEntryLocations } from "@/app/actions/daily-entry-locations"

type WorkoutSessionType = "training" | "active_recovery" | "full_rest" | "spa_recovery" | "legacy_tag"

export interface WorkoutEntryRow {
  id: string
  user_id: string
  date: string
  program_day: string
  lifts: LiftLog[]
  gym_id: string | null
  created_at: string
  updated_at: string
}

export type WorkoutBootstrapPayload = {
  seedResult: Awaited<ReturnType<typeof ensureFitnessRoutineSeeded>>
  routineBundle: Awaited<ReturnType<typeof listFitnessRoutineDaysAndExercises>>
  entries: WorkoutEntryRow[]
  latestEntries: Record<string, LiftLog[]>
  dailyEntry: Awaited<ReturnType<typeof getOrCreateEntryByDate>>
  weekEntries: WorkoutEntryRow[]
  weekEventSnapshots: DailyEntryEventSnapshot[]
  weekRange: {
    startDate: string
    endDate: string
  }
}

export type SaveWorkoutSessionWithContextInput = {
  dateString: string
  programDay: string
  lifts: LiftLog[]
  gymId?: string | null
  sessionType?: WorkoutSessionType
  dailyEvents?: Array<Record<string, unknown>>
  dailyEntryLocationPlaceIds?: string[]
  nextGymIdsForDay?: string[]
  previousGymIdsForDay?: string[]
  weekStartDate?: string
  weekEndDate?: string
}

export type SaveWorkoutSessionWithContextResult = {
  success: true
  entry: WorkoutEntryRow | null
  entriesForDate: WorkoutEntryRow[]
  weekEntries: WorkoutEntryRow[]
  weekEventSnapshots: DailyEntryEventSnapshot[]
  dailyEntryEvents: Array<Record<string, unknown>>
}

const isMissingFitnessTablesError = (error: unknown) => {
  if (!error || typeof error !== "object") return false
  const code = "code" in error ? String((error as { code?: unknown }).code ?? "") : ""
  return code === "42P01" || code === "42703"
}

const mapProgramDayToSessionType = (programDay: string): WorkoutSessionType => {
  if (programDay === "active_recovery") return "active_recovery"
  if (programDay === "rest") return "full_rest"
  return "training"
}

const getWeekRangeForDate = (dateString: string) => {
  const parsed = dateStringToDate(dateString)
  if (Number.isNaN(parsed.getTime())) {
    const fallback = new Date()
    const key = formatDateForDB(fallback)
    return { startDate: key, endDate: key }
  }
  const start = new Date(parsed)
  const offsetToMonday = (start.getDay() + 6) % 7
  start.setDate(start.getDate() - offsetToMonday)
  const end = new Date(start)
  end.setDate(start.getDate() + 6)
  return {
    startDate: formatDateForDB(start),
    endDate: formatDateForDB(end),
  }
}

const resolveGymPlaceIdsForUser = async (
  supabase: any,
  userId: string,
  gymIds: string[]
): Promise<string[]> => {
  if (gymIds.length === 0) return []
  const { data, error } = await supabase
    .from("gyms")
    .select("place_id")
    .eq("user_id", userId)
    .in("id", gymIds)

  if (error) {
    throw error
  }

  return Array.from(
    new Set(
      ((data as Array<{ place_id: string | null }> | null) ?? [])
        .map((row) => row.place_id)
        .filter((placeId): placeId is string => Boolean(placeId))
    )
  )
}

const resolveRoutineRefsForWorkoutEntry = async (
  supabase: any,
  userId: string,
  workoutEntryId: string,
  programDay: string
): Promise<{ routineVersionId: string | null; routineDayId: string | null }> => {
  const { data: existingRows, error: existingError } = await supabase
    .from("fitness_session_logs")
    .select("routine_version_id, routine_day_id")
    .eq("user_id", userId)
    .eq("source_workout_entry_id", workoutEntryId)
    .limit(1)

  if (existingError) {
    if (isMissingFitnessTablesError(existingError)) {
      return { routineVersionId: null, routineDayId: null }
    }
    throw existingError
  }

  const existing = (
    existingRows as Array<{ routine_version_id: string | null; routine_day_id: string | null }> | null
  )?.[0]
  if (existing?.routine_version_id) {
    return {
      routineVersionId: existing.routine_version_id,
      routineDayId: existing.routine_day_id ?? null,
    }
  }

  const { data: routineRows, error: routineError } = await supabase
    .from("fitness_routines")
    .select("id")
    .eq("user_id", userId)
    .eq("is_active", true)
    .eq("is_retired", false)
    .order("updated_at", { ascending: false })
    .limit(1)
  if (routineError) {
    if (isMissingFitnessTablesError(routineError)) {
      return { routineVersionId: null, routineDayId: null }
    }
    throw routineError
  }

  const routineId = (routineRows as Array<{ id: string }> | null)?.[0]?.id
  if (!routineId) {
    return { routineVersionId: null, routineDayId: null }
  }

  const { data: versionRows, error: versionError } = await supabase
    .from("fitness_routine_versions")
    .select("id")
    .eq("user_id", userId)
    .eq("routine_id", routineId)
    .eq("status", "active")
    .order("version_number", { ascending: false })
    .limit(1)
  if (versionError) {
    if (isMissingFitnessTablesError(versionError)) {
      return { routineVersionId: null, routineDayId: null }
    }
    throw versionError
  }

  const routineVersionId = (versionRows as Array<{ id: string }> | null)?.[0]?.id ?? null
  if (!routineVersionId) {
    return { routineVersionId: null, routineDayId: null }
  }

  const { data: dayRows, error: dayError } = await supabase
    .from("fitness_routine_days")
    .select("id")
    .eq("user_id", userId)
    .eq("routine_version_id", routineVersionId)
    .eq("day_key", programDay)
    .limit(1)
  if (dayError) {
    if (isMissingFitnessTablesError(dayError)) {
      return { routineVersionId: null, routineDayId: null }
    }
    throw dayError
  }

  return {
    routineVersionId,
    routineDayId: (dayRows as Array<{ id: string }> | null)?.[0]?.id ?? null,
  }
}

const syncFitnessSessionLog = async (
  supabase: any,
  userId: string,
  input: {
    workoutEntryId: string
    dateString: string
    programDay: string
    sessionType?: WorkoutSessionType
    gymId: string | null
    lifts: LiftLog[]
  }
) => {
  const sessionType = input.sessionType ?? mapProgramDayToSessionType(input.programDay)
  const routineRefs = await resolveRoutineRefsForWorkoutEntry(
    supabase,
    userId,
    input.workoutEntryId,
    input.programDay
  )
  const { data: sessionRows, error: sessionUpsertError } = await supabase
    .from("fitness_session_logs")
    .upsert(
      {
        user_id: userId,
        log_date: input.dateString,
        day_key: input.programDay,
        session_type: sessionType,
        routine_version_id: routineRefs.routineVersionId,
        routine_day_id: routineRefs.routineDayId,
        gym_id: input.gymId,
        source_workout_entry_id: input.workoutEntryId,
        is_legacy_tag: false,
      },
      { onConflict: "source_workout_entry_id" }
    )
    .select("id")
    .limit(1)

  if (sessionUpsertError) {
    if (isMissingFitnessTablesError(sessionUpsertError)) return
    throw sessionUpsertError
  }

  const sessionId = (sessionRows as Array<{ id: string }> | null)?.[0]?.id
  if (!sessionId) return

  const { error: cleanupError } = await supabase
    .from("fitness_session_exercise_logs")
    .delete()
    .eq("user_id", userId)
    .eq("session_id", sessionId)
  if (cleanupError) {
    if (isMissingFitnessTablesError(cleanupError)) return
    throw cleanupError
  }

  if (input.lifts.length === 0) return

  const { error: insertError } = await supabase.from("fitness_session_exercise_logs").insert(
    input.lifts.map((lift, index) => ({
      user_id: userId,
      session_id: sessionId,
      day_exercise_id: null,
      exercise_key: lift.id,
      variant: lift.variant ?? null,
      payload: lift,
      confirmed_at: lift.confirmedAt ?? null,
      position: index,
    }))
  )
  if (insertError) {
    if (isMissingFitnessTablesError(insertError)) return
    throw insertError
  }
}

const removeFitnessSessionLogByWorkoutEntry = async (
  supabase: any,
  userId: string,
  workoutEntryId: string
) => {
  const { error } = await supabase
    .from("fitness_session_logs")
    .delete()
    .eq("user_id", userId)
    .eq("source_workout_entry_id", workoutEntryId)
  if (error && !isMissingFitnessTablesError(error)) {
    throw error
  }
}

export async function getWorkoutEntriesByDate(dateString: string): Promise<WorkoutEntryRow[]> {
  const supabase = await createClient()

  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { data, error } = await supabase
    .from("workout_entries")
    .select("*")
    .eq("user_id", user.id)
    .eq("date", dateString)

  if (error) {
    throw error
  }

  return (data as WorkoutEntryRow[]) || []
}

export async function getLatestWorkoutEntriesUpToDate(dateString: string): Promise<Record<string, LiftLog[]>> {
  const supabase = await createClient()

  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { data, error } = await supabase
    .from("workout_entries")
    .select("date, program_day, lifts")
    .eq("user_id", user.id)
    .lte("date", dateString)
    .order("date", { ascending: false })

  if (error) {
    throw error
  }

  const latestByDay: Record<string, LiftLog[]> = {}
  ;(data || []).forEach((row: any) => {
    const programDay = String(row.program_day)
    if (!latestByDay[programDay]) {
      latestByDay[programDay] = row.lifts as LiftLog[]
    }
  })

  return latestByDay
}

export async function getWorkoutEntriesForRange(startDate: string, endDate: string): Promise<WorkoutEntryRow[]> {
  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { data, error } = await supabase
    .from("workout_entries")
    .select("date, program_day, lifts, gym_id")
    .eq("user_id", user.id)
    .gte("date", startDate)
    .lte("date", endDate)
    .order("date", { ascending: true })

  if (error) {
    throw error
  }

  return (data as WorkoutEntryRow[]) || []
}

export async function getWorkoutBootstrap(dateString: string): Promise<WorkoutBootstrapPayload> {
  const weekRange = getWeekRangeForDate(dateString)
  const [
    seedResult,
    routineBundle,
    entries,
    latestEntries,
    dailyEntry,
    weekEntries,
    weekEventSnapshots,
  ] = await Promise.all([
    ensureFitnessRoutineSeeded(),
    listFitnessRoutineDaysAndExercises(),
    getWorkoutEntriesByDate(dateString),
    getLatestWorkoutEntriesUpToDate(dateString),
    getOrCreateEntryByDate(dateString),
    getWorkoutEntriesForRange(weekRange.startDate, weekRange.endDate),
    getEntryEventSnapshots(weekRange.startDate, weekRange.endDate),
  ])

  return {
    seedResult,
    routineBundle,
    entries,
    latestEntries,
    dailyEntry,
    weekEntries,
    weekEventSnapshots,
    weekRange,
  }
}

export async function saveWorkoutEntry(
  dateString: string,
  programDay: string,
  lifts: LiftLog[],
  gymId?: string | null,
  options?: { sessionType?: WorkoutSessionType }
) {
  const supabase = await createClient()

  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  let workoutEntryId: string | null = null
  const { data: existingEntry, error: fetchError } = await supabase
    .from("workout_entries")
    .select("id")
    .eq("user_id", user.id)
    .eq("date", dateString)
    .eq("program_day", programDay)
    .single()

  if (fetchError && fetchError.code !== "PGRST116") {
    throw fetchError
  }

  if (existingEntry?.id) {
    workoutEntryId = existingEntry.id
    const { error } = await supabase
      .from("workout_entries")
      .update({ lifts, gym_id: gymId ?? null })
      .eq("id", existingEntry.id)
      .eq("user_id", user.id)

    if (error) {
      throw error
    }
  } else {
    const { data: insertRows, error } = await supabase
      .from("workout_entries")
      .insert({
        user_id: user.id,
        date: dateString,
        program_day: programDay,
        lifts,
        gym_id: gymId ?? null,
      })
      .select("id")
      .limit(1)

    if (error) {
      throw error
    }
    workoutEntryId = (insertRows as Array<{ id: string }> | null)?.[0]?.id ?? null
  }

  if (workoutEntryId) {
    await syncFitnessSessionLog(supabase, user.id, {
      workoutEntryId,
      dateString,
      programDay,
      sessionType: options?.sessionType,
      gymId: gymId ?? null,
      lifts,
    })
  }

  revalidatePath("/workouts")
  return { success: true }
}

export async function saveWorkoutSessionWithContext(
  input: SaveWorkoutSessionWithContextInput
): Promise<SaveWorkoutSessionWithContextResult> {
  const supabase = await createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  await saveWorkoutEntry(input.dateString, input.programDay, input.lifts, input.gymId, {
    sessionType: input.sessionType,
  })

  const dailyEntry = await getOrCreateEntryByDate(input.dateString)

  if (input.dailyEvents) {
    await updateEntryByDate(input.dateString, {
      events: input.dailyEvents as any,
    })
  }

  if (input.dailyEntryLocationPlaceIds) {
    const dedupedIds = Array.from(
      new Set(
        input.dailyEntryLocationPlaceIds.filter(
          (placeId): placeId is string => typeof placeId === "string" && placeId.length > 0
        )
      )
    )
    await setDailyEntryLocations(dailyEntry.id, dedupedIds)
  } else {
    const nextGymIds = Array.from(
      new Set((input.nextGymIdsForDay ?? []).filter((gymId): gymId is string => Boolean(gymId)))
    )
    const previousGymIds = Array.from(
      new Set((input.previousGymIdsForDay ?? []).filter((gymId): gymId is string => Boolean(gymId)))
    )

    if (nextGymIds.length > 0 || previousGymIds.length > 0) {
      const [existingLocations, previousGymPlaceIds, nextGymPlaceIds] = await Promise.all([
        getDailyEntryLocations(dailyEntry.id),
        resolveGymPlaceIdsForUser(supabase, user.id, previousGymIds),
        resolveGymPlaceIdsForUser(supabase, user.id, nextGymIds),
      ])

      const mergedPlaceIds = new Set(existingLocations.map((location) => location.place_id))
      const previousPlaceSet = new Set(previousGymPlaceIds)
      const nextPlaceSet = new Set(nextGymPlaceIds)

      previousPlaceSet.forEach((placeId) => {
        if (!nextPlaceSet.has(placeId)) {
          mergedPlaceIds.delete(placeId)
        }
      })
      nextPlaceSet.forEach((placeId) => mergedPlaceIds.add(placeId))

      await setDailyEntryLocations(dailyEntry.id, Array.from(mergedPlaceIds))
    }
  }

  const derivedWeekRange = getWeekRangeForDate(input.dateString)
  const weekRange = {
    startDate: input.weekStartDate ?? derivedWeekRange.startDate,
    endDate: input.weekEndDate ?? derivedWeekRange.endDate,
  }

  const [entriesForDate, weekEntries, weekEventSnapshots, refreshedDailyEntry] = await Promise.all([
    getWorkoutEntriesByDate(input.dateString),
    getWorkoutEntriesForRange(weekRange.startDate, weekRange.endDate),
    getEntryEventSnapshots(weekRange.startDate, weekRange.endDate),
    getOrCreateEntryByDate(input.dateString),
  ])

  const matchedEntry =
    entriesForDate.find((entry) => entry.program_day === input.programDay) ?? null
  const refreshedEvents = (refreshedDailyEntry.events as Array<Record<string, unknown>> | null) ?? []

  return {
    success: true,
    entry: matchedEntry,
    entriesForDate,
    weekEntries,
    weekEventSnapshots,
    dailyEntryEvents: refreshedEvents,
  }
}

export async function deleteWorkoutEntry(dateString: string, programDay: string) {
  const supabase = await createClient()

  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { data: rows, error: rowsError } = await supabase
    .from("workout_entries")
    .select("id")
    .eq("user_id", user.id)
    .eq("date", dateString)
    .eq("program_day", programDay)

  if (rowsError) {
    throw rowsError
  }

  const { error } = await supabase
    .from("workout_entries")
    .delete()
    .eq("user_id", user.id)
    .eq("date", dateString)
    .eq("program_day", programDay)

  if (error) {
    throw error
  }

  const workoutEntryIds = ((rows as Array<{ id: string }> | null) ?? []).map((row) => row.id)
  if (workoutEntryIds.length > 0) {
    await Promise.all(
      workoutEntryIds.map((entryId) =>
        removeFitnessSessionLogByWorkoutEntry(supabase, user.id, entryId)
      )
    )
  }

  revalidatePath("/workouts")
  return { success: true }
}
