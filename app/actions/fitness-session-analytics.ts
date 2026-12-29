"use server"

import { createClient } from "@/lib/supabase-server"
import type { FitnessSessionType } from "@/app/actions/fitness-routines"

type FitnessSessionExerciseLogRow = {
  exercise_key: string
  payload: unknown
  confirmed_at: string | null
  position: number | null
}

type FitnessSessionLogRow = {
  id: string
  log_date: string
  day_key: string
  session_type: FitnessSessionType
  gym_id: string | null
  quality: "good" | "mid" | "bad" | null
  is_legacy_tag: boolean
  source_workout_entry_id: string | null
  fitness_session_exercise_logs: FitnessSessionExerciseLogRow[] | null
}

export type FitnessSessionAnalyticsExercise = {
  exerciseKey: string
  payload: Record<string, unknown> | null
  confirmedAt: string | null
}

export type FitnessSessionAnalyticsRow = {
  id: string
  logDate: string
  dayKey: string
  sessionType: FitnessSessionType
  gymId: string | null
  quality: "good" | "mid" | "bad" | null
  isLegacyTag: boolean
  sourceWorkoutEntryId: string | null
  exercises: FitnessSessionAnalyticsExercise[]
}

const isMissingFitnessTablesError = (error: unknown) => {
  if (!error || typeof error !== "object") return false
  const code = "code" in error ? String((error as { code?: unknown }).code ?? "") : ""
  return code === "42P01" || code === "42703"
}

const toPayloadRecord = (value: unknown): Record<string, unknown> | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

export async function getFitnessSessionAnalyticsForRange(
  startDate: string,
  endDate: string
): Promise<FitnessSessionAnalyticsRow[]> {
  const supabase = await createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { data, error } = await supabase
    .from("fitness_session_logs")
    .select(
      `
      id,
      log_date,
      day_key,
      session_type,
      gym_id,
      quality,
      is_legacy_tag,
      source_workout_entry_id,
      fitness_session_exercise_logs (
        exercise_key,
        payload,
        confirmed_at,
        position
      )
      `
    )
    .eq("user_id", user.id)
    .gte("log_date", startDate)
    .lte("log_date", endDate)
    .order("log_date", { ascending: true })
    .order("created_at", { ascending: true })

  if (error) {
    if (isMissingFitnessTablesError(error)) return []
    throw error
  }

  const rows = (data as FitnessSessionLogRow[] | null) ?? []
  return rows.map((row) => {
    const exercises = ((row.fitness_session_exercise_logs ?? []) as FitnessSessionExerciseLogRow[])
      .slice()
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      .map((exercise) => ({
        exerciseKey: exercise.exercise_key,
        payload: toPayloadRecord(exercise.payload),
        confirmedAt: exercise.confirmed_at,
      }))

    return {
      id: row.id,
      logDate: row.log_date,
      dayKey: row.day_key,
      sessionType: row.session_type,
      gymId: row.gym_id,
      quality: row.quality,
      isLegacyTag: row.is_legacy_tag,
      sourceWorkoutEntryId: row.source_workout_entry_id,
      exercises,
    }
  })
}
