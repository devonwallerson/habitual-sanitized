"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase-server"
import {
  PROGRAM_DAYS,
  type LiftDefinition,
  type LiftType,
  type WorkoutDayId,
} from "@/lib/workouts"

export type FitnessMeasurementInputKind =
  | "barbell"
  | "dumbbell"
  | "machine_stack"
  | "plate_loaded_machine"
  | "bodyweight_reps"
  | "duration"
  | "distance"
  | "checkbox"
  | "custom_json"

export type FitnessDayType =
  | "training"
  | "active_recovery"
  | "full_rest"
  | "spa_recovery"
  | "legacy_tag"

type FitnessRoutineVersionStatus = "draft" | "active" | "retired"

export type FitnessRoutineRow = {
  id: string
  user_id: string
  name: string
  description: string | null
  is_active: boolean
  is_retired: boolean
  retired_at: string | null
  created_at: string
  updated_at: string
}

export type FitnessRoutineVersionRow = {
  id: string
  routine_id: string
  user_id: string
  version_number: number
  status: FitnessRoutineVersionStatus
  notes: string | null
  created_at: string
  updated_at: string
  retired_at: string | null
}

export type FitnessRoutineDayRow = {
  id: string
  user_id: string
  routine_version_id: string
  day_key: string
  name: string
  day_type: FitnessDayType
  goal: string | null
  feel: string | null
  time_label: string | null
  position: number
  is_enabled: boolean
}

export type FitnessDayExerciseRow = {
  id: string
  user_id: string
  routine_day_id: string
  exercise_key: string
  exercise_name: string
  is_optional: boolean
  position: number
  measurement_profile_id: string | null
  prescription: string | null
  notes: string | null
  config: Record<string, unknown>
}

export type FitnessMeasurementProfileRow = {
  id: string
  user_id: string
  profile_key: string
  name: string
  input_kind: FitnessMeasurementInputKind
  config: Record<string, unknown>
  is_system: boolean
  created_at: string
  updated_at: string
}

export type ActiveFitnessRoutineSummary = {
  routineId: string
  routineName: string
  versionId: string
  versionNumber: number
  dayCount: number
  exerciseCount: number
}

export type FitnessRoutineListItem = {
  id: string
  name: string
  description: string | null
  isActive: boolean
  isRetired: boolean
  updatedAt: string
  activeVersionNumber: number | null
  totalVersions: number
  draftVersions: number
}

export type FitnessSessionType =
  | "training"
  | "active_recovery"
  | "full_rest"
  | "spa_recovery"
  | "legacy_tag"

type FitnessRoutineWithVersion = {
  routine: FitnessRoutineRow
  version: FitnessRoutineVersionRow
}

type SeedResult = {
  seeded: boolean
  summary: ActiveFitnessRoutineSummary | null
}

type UpsertMeasurementProfileInput = {
  id?: string
  name: string
  profileKey?: string
  inputKind: FitnessMeasurementInputKind
  config?: Record<string, unknown>
}

const DEFAULT_ROUTINE_NAME = "Default Routine"
const DEFAULT_ROUTINE_DESCRIPTION = "Seeded from current training split."
const CORE_WORKOUT_DAY_KEYS = new Set<WorkoutDayId>([
  "upper_a",
  "lower_a",
  "upper_b",
  "lower_b",
  "active_recovery",
  "rest",
])

const liftTypeToInputKind = (liftType: LiftType): FitnessMeasurementInputKind => {
  if (liftType === "barbell") return "barbell"
  if (liftType === "dumbbell") return "dumbbell"
  if (liftType === "plate_loaded_machine") return "plate_loaded_machine"
  if (liftType === "duration") return "duration"
  if (liftType === "check") return "checkbox"
  if (liftType === "reps" || liftType === "bodyweight") return "bodyweight_reps"
  return "machine_stack"
}

const dayIdToDayType = (
  dayId: WorkoutDayId
): "training" | "active_recovery" | "full_rest" | "spa_recovery" | "legacy_tag" => {
  if (dayId === "active_recovery") return "active_recovery"
  if (dayId === "rest") return "full_rest"
  return "training"
}

const systemProfilesForDefaultRoutine = (): Array<{
  profile_key: string
  name: string
  input_kind: FitnessMeasurementInputKind
  config: Record<string, unknown>
}> => [
  { profile_key: "barbell", name: "Barbell", input_kind: "barbell", config: {} },
  { profile_key: "dumbbell", name: "Dumbbell", input_kind: "dumbbell", config: {} },
  { profile_key: "machine_stack", name: "Machine Stack", input_kind: "machine_stack", config: {} },
  {
    profile_key: "plate_loaded_machine",
    name: "Plate Loaded Machine",
    input_kind: "plate_loaded_machine",
    config: {},
  },
  {
    profile_key: "bodyweight_reps",
    name: "Bodyweight / Reps",
    input_kind: "bodyweight_reps",
    config: {},
  },
  { profile_key: "duration", name: "Duration", input_kind: "duration", config: {} },
  { profile_key: "distance", name: "Distance", input_kind: "distance", config: {} },
  { profile_key: "checkbox", name: "Checkbox", input_kind: "checkbox", config: {} },
  { profile_key: "custom_json", name: "Custom JSON", input_kind: "custom_json", config: {} },
]

const ensureDefaultRecoveryOptions = (lift: LiftDefinition) => {
  if (lift.id !== "active_recovery") return lift.variantOptions
  return [
    { value: "walking", label: "Walking", inputType: "distance" as const },
    { value: "running", label: "Running", inputType: "duration" as const },
    { value: "swimming", label: "Swimming", inputType: "duration" as const },
    { value: "hiking", label: "Hiking", inputType: "duration" as const },
  ]
}

const slugify = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64)

const requireUser = async () => {
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  if (error || !user) {
    throw new Error("Not authenticated")
  }
  return { supabase, user }
}

const revalidateFitnessPaths = () => {
  revalidatePath("/workouts")
  revalidatePath("/workouts/routines")
  revalidatePath("/settings")
}

const getRoutineById = async (supabase: any, userId: string, routineId: string) => {
  const { data, error } = await supabase
    .from("fitness_routines")
    .select("*")
    .eq("id", routineId)
    .eq("user_id", userId)
    .limit(1)
  if (error) throw error
  return (data as FitnessRoutineRow[] | null)?.[0] ?? null
}

const listRoutineVersions = async (supabase: any, userId: string, routineId: string) => {
  const { data, error } = await supabase
    .from("fitness_routine_versions")
    .select("*")
    .eq("user_id", userId)
    .eq("routine_id", routineId)
    .order("version_number", { ascending: false })
  if (error) throw error
  return (data as FitnessRoutineVersionRow[] | null) ?? []
}

const listRoutineDays = async (supabase: any, userId: string, versionId: string) => {
  const { data, error } = await supabase
    .from("fitness_routine_days")
    .select("*")
    .eq("user_id", userId)
    .eq("routine_version_id", versionId)
    .order("position", { ascending: true })
  if (error) throw error
  return (data as FitnessRoutineDayRow[] | null) ?? []
}

const listDayExercises = async (supabase: any, userId: string, dayIds: string[]) => {
  if (dayIds.length === 0) return [] as FitnessDayExerciseRow[]
  const { data, error } = await supabase
    .from("fitness_day_exercises")
    .select("*")
    .eq("user_id", userId)
    .in("routine_day_id", dayIds)
    .order("position", { ascending: true })
  if (error) throw error
  return (data as FitnessDayExerciseRow[] | null) ?? []
}

const cloneVersionDaysAndExercises = async (
  supabase: any,
  userId: string,
  sourceVersionId: string,
  targetVersionId: string
) => {
  const sourceDays = await listRoutineDays(supabase, userId, sourceVersionId)
  if (sourceDays.length === 0) return

  const dayInsertPayload = sourceDays.map((day) => ({
    user_id: userId,
    routine_version_id: targetVersionId,
    day_key: day.day_key,
    name: day.name,
    day_type: day.day_type,
    goal: day.goal,
    feel: day.feel,
    time_label: day.time_label,
    position: day.position,
    is_enabled: day.is_enabled,
  }))
  const { data: insertedDays, error: dayInsertError } = await supabase
    .from("fitness_routine_days")
    .insert(dayInsertPayload)
    .select("*")
  if (dayInsertError) throw dayInsertError

  const nextDays = (insertedDays as FitnessRoutineDayRow[] | null) ?? []
  if (nextDays.length === 0) return

  const targetDayIdByKey = new Map(nextDays.map((day) => [day.day_key, day.id]))
  const sourceDayIds = sourceDays.map((day) => day.id)
  const sourceExercises = await listDayExercises(supabase, userId, sourceDayIds)
  if (sourceExercises.length === 0) return

  const sourceDayKeyById = new Map(sourceDays.map((day) => [day.id, day.day_key]))
  const exercisePayload = sourceExercises
    .map((exercise) => {
      const sourceDayKey = sourceDayKeyById.get(exercise.routine_day_id)
      if (!sourceDayKey) return null
      const targetDayId = targetDayIdByKey.get(sourceDayKey)
      if (!targetDayId) return null
      return {
        user_id: userId,
        routine_day_id: targetDayId,
        exercise_key: exercise.exercise_key,
        exercise_name: exercise.exercise_name,
        is_optional: exercise.is_optional,
        position: exercise.position,
        measurement_profile_id: exercise.measurement_profile_id,
        prescription: exercise.prescription,
        notes: exercise.notes,
        config: exercise.config ?? {},
      }
    })
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))

  if (exercisePayload.length === 0) return

  const { error: exerciseInsertError } = await supabase.from("fitness_day_exercises").insert(exercisePayload)
  if (exerciseInsertError) throw exerciseInsertError
}

const createDraftVersionFromSource = async (
  supabase: any,
  userId: string,
  routineId: string,
  sourceVersion: FitnessRoutineVersionRow | null,
  notes: string
) => {
  const routineVersions = await listRoutineVersions(supabase, userId, routineId)
  const nextVersionNumber =
    routineVersions.length > 0 ? Math.max(...routineVersions.map((version) => version.version_number)) + 1 : 1

  const { data: versionRows, error: insertError } = await supabase
    .from("fitness_routine_versions")
    .insert({
      routine_id: routineId,
      user_id: userId,
      version_number: nextVersionNumber,
      status: "draft",
      notes,
    })
    .select("*")
    .limit(1)
  if (insertError) throw insertError

  const draftVersion = (versionRows as FitnessRoutineVersionRow[] | null)?.[0]
  if (!draftVersion) {
    throw new Error("Failed to create draft routine version.")
  }

  if (sourceVersion) {
    await cloneVersionDaysAndExercises(supabase, userId, sourceVersion.id, draftVersion.id)
  } else {
    const profilesByKey = await ensureSystemProfilesAndGetMap(supabase, userId)
    await seedVersionFromProgramDays(supabase, userId, draftVersion.id, profilesByKey)
  }

  return draftVersion
}

const ensureDraftVersionForRoutine = async (
  supabase: any,
  userId: string,
  routineId: string
) => {
  const versions = await listRoutineVersions(supabase, userId, routineId)
  const existingDraft = versions.find((version) => version.status === "draft") ?? null
  if (existingDraft) return existingDraft

  const sourceVersion =
    versions.find((version) => version.status === "active") ??
    versions.find((version) => version.status === "retired") ??
    versions[0] ??
    null

  return createDraftVersionFromSource(
    supabase,
    userId,
    routineId,
    sourceVersion,
    sourceVersion
      ? `Draft cloned from v${sourceVersion.version_number}.`
      : "Initial routine draft."
  )
}

const normalizeDayPositions = async (supabase: any, userId: string, versionId: string) => {
  const days = await listRoutineDays(supabase, userId, versionId)
  await Promise.all(
    days.map((day, index) =>
      supabase
        .from("fitness_routine_days")
        .update({ position: index })
        .eq("id", day.id)
        .eq("user_id", userId)
    )
  )
}

const normalizeExercisePositions = async (supabase: any, userId: string, dayId: string) => {
  const { data, error } = await supabase
    .from("fitness_day_exercises")
    .select("id")
    .eq("user_id", userId)
    .eq("routine_day_id", dayId)
    .order("position", { ascending: true })
  if (error) throw error
  const rows = (data as Array<{ id: string }> | null) ?? []
  await Promise.all(
    rows.map((row, index) =>
      supabase
        .from("fitness_day_exercises")
        .update({ position: index })
        .eq("id", row.id)
        .eq("user_id", userId)
    )
  )
}

const ensureSystemProfilesAndGetMap = async (supabase: any, userId: string) => {
  const systemProfiles = systemProfilesForDefaultRoutine()
  const { error: profileSeedError } = await supabase.from("fitness_measurement_profiles").upsert(
    systemProfiles.map((profile) => ({
      user_id: userId,
      profile_key: profile.profile_key,
      name: profile.name,
      input_kind: profile.input_kind,
      config: profile.config,
      is_system: true,
    })),
    {
      onConflict: "user_id,profile_key",
    }
  )
  if (profileSeedError) throw profileSeedError

  const { data: profileRows, error: profileReadError } = await supabase
    .from("fitness_measurement_profiles")
    .select("id, profile_key")
    .eq("user_id", userId)
  if (profileReadError) throw profileReadError

  return new Map(
    ((profileRows as Array<{ id: string; profile_key: string }> | null) ?? []).map((row) => [
      row.profile_key,
      row.id,
    ])
  )
}

const seedVersionFromProgramDays = async (
  supabase: any,
  userId: string,
  versionId: string,
  profilesByKey: Map<string, string>
) => {
  const dayPayload = PROGRAM_DAYS.map((day, index) => ({
    user_id: userId,
    routine_version_id: versionId,
    day_key: day.id,
    name: day.name,
    day_type: dayIdToDayType(day.id),
    goal: day.goal,
    feel: day.feel,
    time_label: day.time,
    position: index,
    is_enabled: true,
  }))

  const { error: dayInsertError } = await supabase.from("fitness_routine_days").upsert(dayPayload, {
    onConflict: "routine_version_id,day_key",
  })
  if (dayInsertError) throw dayInsertError

  const { data: dayRows, error: dayReadError } = await supabase
    .from("fitness_routine_days")
    .select("id, day_key")
    .eq("user_id", userId)
    .eq("routine_version_id", versionId)

  if (dayReadError) throw dayReadError
  const dayIdByKey = new Map(
    ((dayRows as Array<{ id: string; day_key: string }> | null) ?? []).map((day) => [
      day.day_key,
      day.id,
    ])
  )

  const exercisePayload = PROGRAM_DAYS.flatMap((day) =>
    day.lifts.map((lift, index) => {
      const dayRowId = dayIdByKey.get(day.id)
      if (!dayRowId) return null

      const inputKind = liftTypeToInputKind(lift.type)
      const profileKey =
        lift.id === "active_recovery"
          ? "duration"
          : inputKind === "machine_stack"
            ? "machine_stack"
            : inputKind

      return {
        user_id: userId,
        routine_day_id: dayRowId,
        exercise_key: lift.id,
        exercise_name: lift.name,
        is_optional: Boolean(lift.optional),
        position: index,
        measurement_profile_id: profilesByKey.get(profileKey) ?? null,
        prescription: lift.prescription ?? null,
        notes: lift.notes ?? null,
        config: {
          liftType: lift.type,
          baseLoadLbs: lift.baseLoadLbs ?? null,
          variantLabel: lift.variantLabel ?? null,
          variantOptions: ensureDefaultRecoveryOptions(lift) ?? null,
        },
      }
    })
  ).filter((value): value is NonNullable<typeof value> => Boolean(value))

  if (exercisePayload.length > 0) {
    const { error: exerciseInsertError } = await supabase.from("fitness_day_exercises").upsert(exercisePayload, {
      onConflict: "routine_day_id,exercise_key",
    })
    if (exerciseInsertError) throw exerciseInsertError
  }
}

const getActiveRoutineWithVersion = async (): Promise<FitnessRoutineWithVersion | null> => {
  const { supabase, user } = await requireUser()

  const { data: routines, error: routinesError } = await supabase
    .from("fitness_routines")
    .select("*")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .eq("is_retired", false)
    .order("updated_at", { ascending: false })
    .limit(1)

  if (routinesError) throw routinesError
  const routine = (routines as FitnessRoutineRow[] | null)?.[0]
  if (!routine) return null

  const { data: versions, error: versionsError } = await supabase
    .from("fitness_routine_versions")
    .select("*")
    .eq("user_id", user.id)
    .eq("routine_id", routine.id)
    .eq("status", "active")
    .order("version_number", { ascending: false })
    .limit(1)

  if (versionsError) throw versionsError
  const version = (versions as FitnessRoutineVersionRow[] | null)?.[0]
  if (!version) return null

  return { routine, version }
}

const buildRoutineSummary = async (
  versionId: string,
  routine: FitnessRoutineRow,
  version: FitnessRoutineVersionRow
): Promise<ActiveFitnessRoutineSummary> => {
  const { supabase, user } = await requireUser()

  const { data: days, error: daysError } = await supabase
    .from("fitness_routine_days")
    .select("id")
    .eq("user_id", user.id)
    .eq("routine_version_id", versionId)

  if (daysError) throw daysError

  const dayIds = ((days as Array<{ id: string }> | null) ?? []).map((row) => row.id)
  let exerciseCount = 0
  if (dayIds.length > 0) {
    const { data: exercises, error: exerciseError } = await supabase
      .from("fitness_day_exercises")
      .select("id")
      .eq("user_id", user.id)
      .in("routine_day_id", dayIds)
    if (exerciseError) throw exerciseError
    exerciseCount = (exercises?.length ?? 0)
  }

  return {
    routineId: routine.id,
    routineName: routine.name,
    versionId: version.id,
    versionNumber: version.version_number,
    dayCount: dayIds.length,
    exerciseCount,
  }
}

export async function getActiveFitnessRoutineSummary(): Promise<ActiveFitnessRoutineSummary | null> {
  const active = await getActiveRoutineWithVersion()
  if (!active) return null
  return buildRoutineSummary(active.version.id, active.routine, active.version)
}

export async function ensureFitnessRoutineSeeded(): Promise<SeedResult> {
  const existing = await getActiveFitnessRoutineSummary()
  if (existing) {
    return { seeded: false, summary: existing }
  }

  const { supabase, user } = await requireUser()
  const { data: existingRoutines, error: existingRoutinesError } = await supabase
    .from("fitness_routines")
    .select("id")
    .eq("user_id", user.id)
    .limit(1)
  if (existingRoutinesError) throw existingRoutinesError
  if ((existingRoutines ?? []).length > 0) {
    return { seeded: false, summary: null }
  }

  const now = new Date().toISOString()

  const { data: routineRows, error: routineError } = await supabase
    .from("fitness_routines")
    .insert({
      user_id: user.id,
      name: DEFAULT_ROUTINE_NAME,
      description: DEFAULT_ROUTINE_DESCRIPTION,
      is_active: true,
      is_retired: false,
    })
    .select("*")
    .limit(1)

  if (routineError) throw routineError
  const routine = (routineRows as FitnessRoutineRow[] | null)?.[0]
  if (!routine) {
    throw new Error("Failed to create default fitness routine.")
  }

  const { data: versionRows, error: versionError } = await supabase
    .from("fitness_routine_versions")
    .insert({
      routine_id: routine.id,
      user_id: user.id,
      version_number: 1,
      status: "active",
      notes: "Seeded from static routine definitions.",
      created_at: now,
      updated_at: now,
    })
    .select("*")
    .limit(1)

  if (versionError) throw versionError
  const version = (versionRows as FitnessRoutineVersionRow[] | null)?.[0]
  if (!version) {
    throw new Error("Failed to create default routine version.")
  }

  const profilesByKey = await ensureSystemProfilesAndGetMap(supabase, user.id)
  await seedVersionFromProgramDays(supabase, user.id, version.id, profilesByKey)

  revalidateFitnessPaths()

  const summary = await buildRoutineSummary(version.id, routine, version)
  return { seeded: true, summary }
}

export async function listFitnessRoutines(): Promise<FitnessRoutineListItem[]> {
  const { supabase, user } = await requireUser()

  const { data: routineRows, error: routineError } = await supabase
    .from("fitness_routines")
    .select("*")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })
  if (routineError) throw routineError

  const routines = (routineRows as FitnessRoutineRow[] | null) ?? []
  if (routines.length === 0) return []

  const routineIds = routines.map((routine) => routine.id)
  const { data: versionRows, error: versionError } = await supabase
    .from("fitness_routine_versions")
    .select("*")
    .eq("user_id", user.id)
    .in("routine_id", routineIds)
  if (versionError) throw versionError

  const versions = (versionRows as FitnessRoutineVersionRow[] | null) ?? []
  const versionsByRoutine = new Map<string, FitnessRoutineVersionRow[]>()
  versions.forEach((version) => {
    const current = versionsByRoutine.get(version.routine_id) ?? []
    current.push(version)
    versionsByRoutine.set(version.routine_id, current)
  })

  return routines.map((routine) => {
    const routineVersions = versionsByRoutine.get(routine.id) ?? []
    const activeVersion = routineVersions.find((version) => version.status === "active") ?? null
    const draftVersions = routineVersions.filter((version) => version.status === "draft").length
    return {
      id: routine.id,
      name: routine.name,
      description: routine.description,
      isActive: routine.is_active,
      isRetired: routine.is_retired,
      updatedAt: routine.updated_at,
      activeVersionNumber: activeVersion?.version_number ?? null,
      totalVersions: routineVersions.length,
      draftVersions,
    }
  })
}

export async function createFitnessRoutine(input: { name: string; description?: string | null }) {
  const { supabase, user } = await requireUser()
  const name = input.name.trim()
  if (!name) {
    throw new Error("Routine name is required.")
  }

  const { data: routineRows, error: routineError } = await supabase
    .from("fitness_routines")
    .insert({
      user_id: user.id,
      name,
      description: input.description?.trim() || null,
      is_active: false,
      is_retired: false,
    })
    .select("*")
    .limit(1)
  if (routineError) throw routineError

  const routine = (routineRows as FitnessRoutineRow[] | null)?.[0]
  if (!routine) {
    throw new Error("Failed to create routine.")
  }

  const { data: versionRows, error: versionError } = await supabase
    .from("fitness_routine_versions")
    .insert({
      routine_id: routine.id,
      user_id: user.id,
      version_number: 1,
      status: "draft",
      notes: "Initial draft seeded from current default split.",
    })
    .select("*")
    .limit(1)
  if (versionError) throw versionError

  const version = (versionRows as FitnessRoutineVersionRow[] | null)?.[0]
  if (!version) {
    throw new Error("Failed to create routine version.")
  }

  const profilesByKey = await ensureSystemProfilesAndGetMap(supabase, user.id)
  await seedVersionFromProgramDays(supabase, user.id, version.id, profilesByKey)

  revalidateFitnessPaths()
  return { success: true, routineId: routine.id, versionId: version.id }
}

export async function updateFitnessRoutine(input: {
  routineId: string
  name: string
  description?: string | null
}) {
  const { supabase, user } = await requireUser()
  const name = input.name.trim()
  if (!name) {
    throw new Error("Routine name is required.")
  }

  const { error } = await supabase
    .from("fitness_routines")
    .update({
      name,
      description: input.description?.trim() || null,
    })
    .eq("id", input.routineId)
    .eq("user_id", user.id)

  if (error) throw error
  revalidateFitnessPaths()
  return { success: true }
}

export async function activateFitnessRoutine(routineId: string) {
  const { supabase, user } = await requireUser()

  const routine = await getRoutineById(supabase, user.id, routineId)
  if (!routine || routine.is_retired) {
    throw new Error("Routine not found or retired.")
  }

  const { error: deactivateError } = await supabase
    .from("fitness_routines")
    .update({ is_active: false })
    .eq("user_id", user.id)
  if (deactivateError) throw deactivateError

  const routineVersions = await listRoutineVersions(supabase, user.id, routine.id)
  let targetVersion =
    routineVersions.find((version) => version.status === "draft") ??
    routineVersions.find((version) => version.status === "active") ??
    null

  if (!targetVersion) {
    const createdDraft = await createDraftVersionFromSource(
      supabase,
      user.id,
      routine.id,
      routineVersions[0] ?? null,
      "Draft auto-created during activation."
    )
    targetVersion = createdDraft
  }

  if (targetVersion.status !== "active") {
    const now = new Date().toISOString()
    const { error: retireExistingActiveError } = await supabase
      .from("fitness_routine_versions")
      .update({
        status: "retired",
        retired_at: now,
      })
      .eq("user_id", user.id)
      .eq("routine_id", routine.id)
      .eq("status", "active")
    if (retireExistingActiveError) throw retireExistingActiveError

    const { error: activateTargetError } = await supabase
      .from("fitness_routine_versions")
      .update({
        status: "active",
        retired_at: null,
      })
      .eq("id", targetVersion.id)
      .eq("user_id", user.id)
    if (activateTargetError) throw activateTargetError

    targetVersion = {
      ...targetVersion,
      status: "active",
      retired_at: null,
    }
  }

  const { error: activateRoutineError } = await supabase
    .from("fitness_routines")
    .update({ is_active: true, is_retired: false, retired_at: null })
    .eq("id", routine.id)
    .eq("user_id", user.id)
  if (activateRoutineError) throw activateRoutineError

  revalidateFitnessPaths()
  return { success: true, routineId: routine.id, versionId: targetVersion.id }
}

export async function retireFitnessRoutine(routineId: string) {
  const { supabase, user } = await requireUser()
  const now = new Date().toISOString()

  const { error: routineError } = await supabase
    .from("fitness_routines")
    .update({
      is_active: false,
      is_retired: true,
      retired_at: now,
    })
    .eq("id", routineId)
    .eq("user_id", user.id)
  if (routineError) throw routineError

  const { error: versionError } = await supabase
    .from("fitness_routine_versions")
    .update({
      status: "retired",
      retired_at: now,
    })
    .eq("routine_id", routineId)
    .eq("user_id", user.id)
    .neq("status", "retired")
  if (versionError) throw versionError

  revalidateFitnessPaths()
  return { success: true }
}

export async function upsertFitnessSessionTag(input: {
  logDate: string
  dayKey: string
  sessionType: FitnessSessionType
  gymId?: string | null
  quality?: "good" | "mid" | "bad" | null
  notes?: string | null
  isLegacyTag?: boolean
}) {
  const { supabase, user } = await requireUser()
  const {
    data: existingRows,
    error: existingError,
  } = await supabase
    .from("fitness_session_logs")
    .select("id")
    .eq("user_id", user.id)
    .eq("log_date", input.logDate)
    .eq("session_type", input.sessionType)
    .eq("day_key", input.dayKey)
    .is("source_workout_entry_id", null)
    .order("created_at", { ascending: false })
    .limit(1)

  if (existingError) throw existingError

  const payload = {
    user_id: user.id,
    log_date: input.logDate,
    day_key: input.dayKey,
    session_type: input.sessionType,
    gym_id: input.gymId ?? null,
    quality: input.quality ?? null,
    notes: input.notes ?? null,
    is_legacy_tag: input.isLegacyTag ?? input.sessionType === "legacy_tag",
  }

  const existingId = (existingRows as Array<{ id: string }> | null)?.[0]?.id
  if (existingId) {
    const { error } = await supabase
      .from("fitness_session_logs")
      .update(payload)
      .eq("id", existingId)
      .eq("user_id", user.id)
    if (error) throw error
  } else {
    const { error } = await supabase.from("fitness_session_logs").insert(payload)
    if (error) throw error
  }

  revalidatePath("/workouts")
  revalidatePath("/daily")
  return { success: true }
}

export async function deleteFitnessSessionTag(input: {
  logDate: string
  dayKey: string
  sessionType: FitnessSessionType
}) {
  const { supabase, user } = await requireUser()
  const { error } = await supabase
    .from("fitness_session_logs")
    .delete()
    .eq("user_id", user.id)
    .eq("log_date", input.logDate)
    .eq("session_type", input.sessionType)
    .eq("day_key", input.dayKey)
    .is("source_workout_entry_id", null)

  if (error) throw error

  revalidatePath("/workouts")
  revalidatePath("/daily")
  return { success: true }
}

export async function listFitnessMeasurementProfiles(): Promise<FitnessMeasurementProfileRow[]> {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("fitness_measurement_profiles")
    .select("*")
    .eq("user_id", user.id)
    .order("is_system", { ascending: false })
    .order("name", { ascending: true })

  if (error) throw error
  return (data as FitnessMeasurementProfileRow[] | null) ?? []
}

export async function upsertFitnessMeasurementProfile(input: UpsertMeasurementProfileInput) {
  const { supabase, user } = await requireUser()

  const name = input.name.trim()
  if (!name) {
    throw new Error("Profile name is required.")
  }

  const profileKey = (input.profileKey?.trim() || slugify(name)).slice(0, 64)
  if (!profileKey) {
    throw new Error("Profile key is required.")
  }

  if (input.id) {
    const { error } = await supabase
      .from("fitness_measurement_profiles")
      .update({
        name,
        profile_key: profileKey,
        input_kind: input.inputKind,
        config: input.config ?? {},
      })
      .eq("id", input.id)
      .eq("user_id", user.id)
    if (error) throw error
  } else {
    const { error } = await supabase.from("fitness_measurement_profiles").insert({
      user_id: user.id,
      profile_key: profileKey,
      name,
      input_kind: input.inputKind,
      config: input.config ?? {},
      is_system: false,
    })
    if (error) throw error
  }

  revalidateFitnessPaths()
  return { success: true }
}

export async function deleteFitnessMeasurementProfile(profileId: string) {
  const { supabase, user } = await requireUser()

  const { data: row, error: rowError } = await supabase
    .from("fitness_measurement_profiles")
    .select("id, is_system")
    .eq("id", profileId)
    .eq("user_id", user.id)
    .maybeSingle()

  if (rowError) throw rowError
  if (!row?.id) return { success: true }
  if (row.is_system) {
    throw new Error("System measurement profiles cannot be deleted.")
  }

  const { error } = await supabase
    .from("fitness_measurement_profiles")
    .delete()
    .eq("id", profileId)
    .eq("user_id", user.id)

  if (error) throw error

  revalidateFitnessPaths()
  return { success: true }
}

const asObjectRecord = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {}
  return value as Record<string, unknown>
}

const groupDaysAndExercises = (
  days: FitnessRoutineDayRow[],
  exercises: FitnessDayExerciseRow[]
) => {
  const exercisesByDay = new Map<string, FitnessDayExerciseRow[]>()
  exercises.forEach((row) => {
    const existing = exercisesByDay.get(row.routine_day_id) ?? []
    existing.push(row)
    exercisesByDay.set(row.routine_day_id, existing)
  })
  return days.map((day) => ({ day, exercises: exercisesByDay.get(day.id) ?? [] }))
}

const getDayById = async (supabase: any, userId: string, dayId: string) => {
  const { data, error } = await supabase
    .from("fitness_routine_days")
    .select("*")
    .eq("id", dayId)
    .eq("user_id", userId)
    .limit(1)
  if (error) throw error
  return (data as FitnessRoutineDayRow[] | null)?.[0] ?? null
}

const getExerciseById = async (supabase: any, userId: string, exerciseId: string) => {
  const { data, error } = await supabase
    .from("fitness_day_exercises")
    .select("*")
    .eq("id", exerciseId)
    .eq("user_id", userId)
    .limit(1)
  if (error) throw error
  return (data as FitnessDayExerciseRow[] | null)?.[0] ?? null
}

const getVersionById = async (supabase: any, userId: string, versionId: string) => {
  const { data, error } = await supabase
    .from("fitness_routine_versions")
    .select("*")
    .eq("id", versionId)
    .eq("user_id", userId)
    .limit(1)
  if (error) throw error
  return (data as FitnessRoutineVersionRow[] | null)?.[0] ?? null
}

const buildUniqueSlug = (base: string, existing: Set<string>) => {
  let candidate = base || "item"
  let suffix = 2
  while (existing.has(candidate)) {
    candidate = `${base}_${suffix}`
    suffix += 1
  }
  return candidate
}

export type FitnessRoutineDayWithExercises = {
  day: FitnessRoutineDayRow
  exercises: FitnessDayExerciseRow[]
}

export type FitnessRoutineEditorBundle = {
  availableRoutines: Array<{
    id: string
    name: string
    isActive: boolean
    isRetired: boolean
  }>
  routine: FitnessRoutineRow
  versions: FitnessRoutineVersionRow[]
  editableVersion: FitnessRoutineVersionRow
  days: FitnessRoutineDayWithExercises[]
  measurementProfiles: FitnessMeasurementProfileRow[]
}

export type ActiveRecoveryVariant = {
  value: string
  label: string
  inputType: "duration" | "distance"
}

const requireDraftVersionForRoutine = async (supabase: any, userId: string, routineId: string) => {
  const routine = await getRoutineById(supabase, userId, routineId)
  if (!routine || routine.is_retired) {
    throw new Error("Routine not found or retired.")
  }
  const draftVersion = await ensureDraftVersionForRoutine(supabase, userId, routineId)
  return { routine, draftVersion }
}

const assertDraftVersionForRoutine = async (
  supabase: any,
  userId: string,
  routineId: string,
  versionId: string
) => {
  const version = await getVersionById(supabase, userId, versionId)
  if (!version || version.routine_id !== routineId) {
    throw new Error("Routine version not found.")
  }
  if (version.status !== "draft") {
    throw new Error("Only draft routine versions can be edited.")
  }
  return version
}

const getDraftDayContext = async (
  supabase: any,
  userId: string,
  routineId: string,
  dayId: string
) => {
  const day = await getDayById(supabase, userId, dayId)
  if (!day) throw new Error("Routine day not found.")
  const version = await assertDraftVersionForRoutine(supabase, userId, routineId, day.routine_version_id)
  return { day, version }
}

const getDraftExerciseContext = async (
  supabase: any,
  userId: string,
  routineId: string,
  exerciseId: string
) => {
  const exercise = await getExerciseById(supabase, userId, exerciseId)
  if (!exercise) throw new Error("Exercise not found.")
  const day = await getDayById(supabase, userId, exercise.routine_day_id)
  if (!day) throw new Error("Parent day not found.")
  const version = await assertDraftVersionForRoutine(supabase, userId, routineId, day.routine_version_id)
  return { exercise, day, version }
}

export async function ensureFitnessRoutineDraftVersion(routineId: string) {
  const { supabase, user } = await requireUser()
  const routine = await getRoutineById(supabase, user.id, routineId)
  if (!routine || routine.is_retired) {
    throw new Error("Routine not found or retired.")
  }

  const versions = await listRoutineVersions(supabase, user.id, routine.id)
  const existingDraft = versions.find((version) => version.status === "draft") ?? null
  if (existingDraft) {
    return {
      success: true,
      created: false,
      routineId: routine.id,
      versionId: existingDraft.id,
      versionNumber: existingDraft.version_number,
    }
  }

  const draft = await ensureDraftVersionForRoutine(supabase, user.id, routine.id)
  revalidateFitnessPaths()
  return {
    success: true,
    created: true,
    routineId: routine.id,
    versionId: draft.id,
    versionNumber: draft.version_number,
  }
}

export async function cloneFitnessRoutineToNewDraft(routineId: string) {
  const { supabase, user } = await requireUser()
  const routine = await getRoutineById(supabase, user.id, routineId)
  if (!routine || routine.is_retired) {
    throw new Error("Routine not found or retired.")
  }

  const versions = await listRoutineVersions(supabase, user.id, routine.id)
  const sourceVersion =
    versions.find((version) => version.status === "draft") ??
    versions.find((version) => version.status === "active") ??
    versions[0] ??
    null

  const draft = await createDraftVersionFromSource(
    supabase,
    user.id,
    routine.id,
    sourceVersion,
    sourceVersion ? `Draft cloned from v${sourceVersion.version_number}.` : "Initial routine draft."
  )

  revalidateFitnessPaths()
  return {
    success: true,
    routineId: routine.id,
    versionId: draft.id,
    versionNumber: draft.version_number,
  }
}

export async function getFitnessRoutineEditorBundle(
  routineId?: string
): Promise<FitnessRoutineEditorBundle | null> {
  const { supabase, user } = await requireUser()
  const { data: routineRows, error: routineError } = await supabase
    .from("fitness_routines")
    .select("*")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false })
  if (routineError) throw routineError

  const routines = (routineRows as FitnessRoutineRow[] | null) ?? []
  if (routines.length === 0) return null

  const resolvedRoutine =
    (routineId ? routines.find((routine) => routine.id === routineId) : null) ??
    routines.find((routine) => routine.is_active && !routine.is_retired) ??
    routines.find((routine) => !routine.is_retired) ??
    routines[0]
  if (!resolvedRoutine || resolvedRoutine.is_retired) {
    return null
  }

  const draftVersion = await ensureDraftVersionForRoutine(supabase, user.id, resolvedRoutine.id)
  const versions = await listRoutineVersions(supabase, user.id, resolvedRoutine.id)
  const days = await listRoutineDays(supabase, user.id, draftVersion.id)
  const exercises = await listDayExercises(
    supabase,
    user.id,
    days.map((day) => day.id)
  )

  const { data: profileRows, error: profileError } = await supabase
    .from("fitness_measurement_profiles")
    .select("*")
    .eq("user_id", user.id)
    .order("is_system", { ascending: false })
    .order("name", { ascending: true })
  if (profileError) throw profileError

  return {
    availableRoutines: routines.map((routine) => ({
      id: routine.id,
      name: routine.name,
      isActive: routine.is_active,
      isRetired: routine.is_retired,
    })),
    routine: resolvedRoutine,
    versions,
    editableVersion: draftVersion,
    days: groupDaysAndExercises(days, exercises),
    measurementProfiles: (profileRows as FitnessMeasurementProfileRow[] | null) ?? [],
  }
}

export async function listFitnessRoutineDaysAndExercises() {
  const active = await getActiveRoutineWithVersion()
  if (!active) return null

  const { supabase, user } = await requireUser()
  const days = await listRoutineDays(supabase, user.id, active.version.id)
  const exercises = await listDayExercises(
    supabase,
    user.id,
    days.map((day) => day.id)
  )
  const measurementProfiles = await listFitnessMeasurementProfiles()

  return {
    routine: active.routine,
    version: active.version,
    days: groupDaysAndExercises(days, exercises),
    measurementProfiles,
  }
}

export async function createFitnessRoutineDay(input: {
  routineId: string
  name: string
  dayType: FitnessDayType
  dayKey?: string
  goal?: string | null
  feel?: string | null
  timeLabel?: string | null
  isEnabled?: boolean
}) {
  const { supabase, user } = await requireUser()
  const { draftVersion } = await requireDraftVersionForRoutine(supabase, user.id, input.routineId)
  const name = input.name.trim()
  if (!name) throw new Error("Day name is required.")

  const existingDays = await listRoutineDays(supabase, user.id, draftVersion.id)
  const existingKeys = new Set(existingDays.map((day) => day.day_key))
  const requestedKey = slugify(input.dayKey?.trim() || name || "day")
  const dayKey = buildUniqueSlug(requestedKey || "day", existingKeys)
  const nextPosition = existingDays.length

  const { data, error } = await supabase
    .from("fitness_routine_days")
    .insert({
      user_id: user.id,
      routine_version_id: draftVersion.id,
      day_key: dayKey,
      name,
      day_type: input.dayType,
      goal: input.goal?.trim() || null,
      feel: input.feel?.trim() || null,
      time_label: input.timeLabel?.trim() || null,
      position: nextPosition,
      is_enabled: input.isEnabled ?? true,
    })
    .select("*")
    .limit(1)
  if (error) throw error

  revalidateFitnessPaths()
  return { success: true, day: (data as FitnessRoutineDayRow[] | null)?.[0] ?? null }
}

export async function updateFitnessRoutineDay(input: {
  routineId: string
  dayId: string
  name?: string
  dayType?: FitnessDayType
  dayKey?: string
  goal?: string | null
  feel?: string | null
  timeLabel?: string | null
  isEnabled?: boolean
}) {
  const { supabase, user } = await requireUser()
  const { day, version } = await getDraftDayContext(supabase, user.id, input.routineId, input.dayId)
  const updates: Record<string, unknown> = {}

  if (typeof input.name === "string") {
    const name = input.name.trim()
    if (!name) throw new Error("Day name is required.")
    updates.name = name
  }
  if (input.dayType) updates.day_type = input.dayType
  if (typeof input.goal !== "undefined") updates.goal = input.goal?.trim() || null
  if (typeof input.feel !== "undefined") updates.feel = input.feel?.trim() || null
  if (typeof input.timeLabel !== "undefined") updates.time_label = input.timeLabel?.trim() || null
  if (typeof input.isEnabled === "boolean") updates.is_enabled = input.isEnabled
  if (typeof input.dayKey === "string") {
    const nextKey = slugify(input.dayKey)
    if (!nextKey) throw new Error("Day key is required.")
    if (CORE_WORKOUT_DAY_KEYS.has(day.day_key as WorkoutDayId) && nextKey !== day.day_key) {
      throw new Error("Core day keys cannot be renamed yet.")
    }
    if (nextKey !== day.day_key) {
      const days = await listRoutineDays(supabase, user.id, version.id)
      const existing = new Set(days.filter((entry) => entry.id !== day.id).map((entry) => entry.day_key))
      updates.day_key = buildUniqueSlug(nextKey, existing)
    }
  }

  if (Object.keys(updates).length === 0) return { success: true }

  const { error } = await supabase
    .from("fitness_routine_days")
    .update(updates)
    .eq("id", day.id)
    .eq("user_id", user.id)
  if (error) throw error

  revalidateFitnessPaths()
  return { success: true }
}

export async function deleteFitnessRoutineDay(input: { routineId: string; dayId: string }) {
  const { supabase, user } = await requireUser()
  const { day, version } = await getDraftDayContext(supabase, user.id, input.routineId, input.dayId)

  if (CORE_WORKOUT_DAY_KEYS.has(day.day_key as WorkoutDayId)) {
    throw new Error("Core tracker days cannot be deleted. Disable the day instead.")
  }

  const { error } = await supabase
    .from("fitness_routine_days")
    .delete()
    .eq("id", day.id)
    .eq("user_id", user.id)
  if (error) throw error

  await normalizeDayPositions(supabase, user.id, version.id)
  revalidateFitnessPaths()
  return { success: true }
}

export async function reorderFitnessRoutineDays(input: {
  routineId: string
  orderedDayIds: string[]
}) {
  const { supabase, user } = await requireUser()
  const { draftVersion } = await requireDraftVersionForRoutine(supabase, user.id, input.routineId)
  const days = await listRoutineDays(supabase, user.id, draftVersion.id)
  const dayIdSet = new Set(days.map((day) => day.id))
  if (input.orderedDayIds.length !== days.length || input.orderedDayIds.some((id) => !dayIdSet.has(id))) {
    throw new Error("Invalid day order payload.")
  }

  await Promise.all(
    input.orderedDayIds.map((dayId, index) =>
      supabase
        .from("fitness_routine_days")
        .update({ position: index })
        .eq("id", dayId)
        .eq("user_id", user.id)
    )
  )

  revalidateFitnessPaths()
  return { success: true }
}

export async function createFitnessDayExercise(input: {
  routineId: string
  dayId: string
  exerciseName: string
  exerciseKey?: string
  measurementProfileId?: string | null
  isOptional?: boolean
  prescription?: string | null
  notes?: string | null
  config?: Record<string, unknown>
}) {
  const { supabase, user } = await requireUser()
  const { day } = await getDraftDayContext(supabase, user.id, input.routineId, input.dayId)
  const exerciseName = input.exerciseName.trim()
  if (!exerciseName) throw new Error("Exercise name is required.")

  const existingExercises = await listDayExercises(supabase, user.id, [day.id])
  const existingKeys = new Set(existingExercises.map((exercise) => exercise.exercise_key))
  const keyBase = slugify(input.exerciseKey?.trim() || exerciseName || "exercise")
  const exerciseKey = buildUniqueSlug(keyBase || "exercise", existingKeys)
  const nextPosition = existingExercises.length

  const { data, error } = await supabase
    .from("fitness_day_exercises")
    .insert({
      user_id: user.id,
      routine_day_id: day.id,
      exercise_key: exerciseKey,
      exercise_name: exerciseName,
      is_optional: input.isOptional ?? false,
      position: nextPosition,
      measurement_profile_id: input.measurementProfileId ?? null,
      prescription: input.prescription?.trim() || null,
      notes: input.notes?.trim() || null,
      config: asObjectRecord(input.config ?? {}),
    })
    .select("*")
    .limit(1)
  if (error) throw error

  revalidateFitnessPaths()
  return { success: true, exercise: (data as FitnessDayExerciseRow[] | null)?.[0] ?? null }
}

export async function updateFitnessDayExercise(input: {
  routineId: string
  exerciseId: string
  exerciseName?: string
  exerciseKey?: string
  measurementProfileId?: string | null
  isOptional?: boolean
  prescription?: string | null
  notes?: string | null
  config?: Record<string, unknown>
}) {
  const { supabase, user } = await requireUser()
  const { exercise, day } = await getDraftExerciseContext(supabase, user.id, input.routineId, input.exerciseId)
  const updates: Record<string, unknown> = {}

  if (typeof input.exerciseName === "string") {
    const name = input.exerciseName.trim()
    if (!name) throw new Error("Exercise name is required.")
    updates.exercise_name = name
  }
  if (typeof input.measurementProfileId !== "undefined") {
    updates.measurement_profile_id = input.measurementProfileId
  }
  if (typeof input.isOptional === "boolean") updates.is_optional = input.isOptional
  if (typeof input.prescription !== "undefined") updates.prescription = input.prescription?.trim() || null
  if (typeof input.notes !== "undefined") updates.notes = input.notes?.trim() || null
  if (typeof input.config !== "undefined") updates.config = asObjectRecord(input.config)

  if (typeof input.exerciseKey === "string") {
    const nextKey = slugify(input.exerciseKey)
    if (!nextKey) throw new Error("Exercise key is required.")
    if (nextKey !== exercise.exercise_key) {
      const existingExercises = await listDayExercises(supabase, user.id, [day.id])
      const existing = new Set(
        existingExercises
          .filter((entry) => entry.id !== exercise.id)
          .map((entry) => entry.exercise_key)
      )
      updates.exercise_key = buildUniqueSlug(nextKey, existing)
    }
  }

  if (Object.keys(updates).length === 0) return { success: true }

  const { error } = await supabase
    .from("fitness_day_exercises")
    .update(updates)
    .eq("id", exercise.id)
    .eq("user_id", user.id)
  if (error) throw error

  revalidateFitnessPaths()
  return { success: true }
}

export async function deleteFitnessDayExercise(input: { routineId: string; exerciseId: string }) {
  const { supabase, user } = await requireUser()
  const { exercise, day } = await getDraftExerciseContext(supabase, user.id, input.routineId, input.exerciseId)

  const { error } = await supabase
    .from("fitness_day_exercises")
    .delete()
    .eq("id", exercise.id)
    .eq("user_id", user.id)
  if (error) throw error

  await normalizeExercisePositions(supabase, user.id, day.id)
  revalidateFitnessPaths()
  return { success: true }
}

export async function reorderFitnessDayExercises(input: {
  routineId: string
  dayId: string
  orderedExerciseIds: string[]
}) {
  const { supabase, user } = await requireUser()
  const { day } = await getDraftDayContext(supabase, user.id, input.routineId, input.dayId)
  const exercises = await listDayExercises(supabase, user.id, [day.id])
  const exerciseIdSet = new Set(exercises.map((exercise) => exercise.id))
  if (
    input.orderedExerciseIds.length !== exercises.length ||
    input.orderedExerciseIds.some((id) => !exerciseIdSet.has(id))
  ) {
    throw new Error("Invalid exercise order payload.")
  }

  await Promise.all(
    input.orderedExerciseIds.map((exerciseId, index) =>
      supabase
        .from("fitness_day_exercises")
        .update({ position: index })
        .eq("id", exerciseId)
        .eq("user_id", user.id)
    )
  )

  revalidateFitnessPaths()
  return { success: true }
}

export async function updateActiveRecoveryTypes(input: {
  routineId: string
  variants: ActiveRecoveryVariant[]
}) {
  const { supabase, user } = await requireUser()
  const { draftVersion } = await requireDraftVersionForRoutine(supabase, user.id, input.routineId)

  const days = await listRoutineDays(supabase, user.id, draftVersion.id)
  const recoveryDay =
    days.find((day) => day.day_type === "active_recovery") ??
    days.find((day) => day.day_key === "active_recovery") ??
    null
  if (!recoveryDay) {
    throw new Error("No active recovery day found in draft.")
  }

  const exercises = await listDayExercises(supabase, user.id, [recoveryDay.id])
  const recoveryExercise =
    exercises.find((exercise) => exercise.exercise_key === "active_recovery") ?? exercises[0] ?? null
  if (!recoveryExercise) {
    throw new Error("No recovery exercise found.")
  }

  const cleaned = input.variants
    .map((variant) => ({
      value: slugify(variant.value),
      label: variant.label.trim(),
      inputType: variant.inputType === "distance" ? "distance" : "duration",
    }))
    .filter((variant) => Boolean(variant.value) && Boolean(variant.label))
  if (cleaned.length === 0) {
    throw new Error("At least one recovery type is required.")
  }

  const config = asObjectRecord(recoveryExercise.config)
  config.variantOptions = cleaned

  const { error } = await supabase
    .from("fitness_day_exercises")
    .update({ config })
    .eq("id", recoveryExercise.id)
    .eq("user_id", user.id)
  if (error) throw error

  revalidateFitnessPaths()
  return { success: true }
}

export type FitnessRoutineJsonMeasurementProfile = {
  profileKey: string
  name: string
  inputKind: FitnessMeasurementInputKind
  config: Record<string, unknown>
}

export type FitnessRoutineJsonExercise = {
  exerciseKey: string
  exerciseName: string
  isOptional: boolean
  position: number
  measurementProfileKey: string | null
  measurementProfile: FitnessRoutineJsonMeasurementProfile | null
  prescription: string | null
  notes: string | null
  config: Record<string, unknown>
}

export type FitnessRoutineJsonDay = {
  dayKey: string
  name: string
  dayType: FitnessDayType
  goal: string | null
  feel: string | null
  timeLabel: string | null
  position: number
  isEnabled: boolean
  exercises: FitnessRoutineJsonExercise[]
}

export type FitnessRoutineExportPayload = {
  schemaVersion: 1
  exportedAt: string
  routine: {
    id: string
    name: string
    description: string | null
  }
  version: {
    id: string
    versionNumber: number
    status: FitnessRoutineVersionStatus
  }
  measurementProfiles: FitnessRoutineJsonMeasurementProfile[]
  days: FitnessRoutineJsonDay[]
}

const FITNESS_MEASUREMENT_INPUT_KINDS: FitnessMeasurementInputKind[] = [
  "barbell",
  "dumbbell",
  "machine_stack",
  "plate_loaded_machine",
  "bodyweight_reps",
  "duration",
  "distance",
  "checkbox",
  "custom_json",
]

const normalizeInputKind = (value: unknown): FitnessMeasurementInputKind => {
  if (typeof value !== "string") return "machine_stack"
  if (FITNESS_MEASUREMENT_INPUT_KINDS.includes(value as FitnessMeasurementInputKind)) {
    return value as FitnessMeasurementInputKind
  }
  return "machine_stack"
}

const normalizeDayType = (value: unknown): FitnessDayType => {
  if (typeof value !== "string") return "training"
  if (
    value === "training" ||
    value === "active_recovery" ||
    value === "full_rest" ||
    value === "spa_recovery" ||
    value === "legacy_tag"
  ) {
    return value
  }
  return "training"
}

const parseRoutineImportPayload = (payload: unknown): {
  measurementProfiles: FitnessRoutineJsonMeasurementProfile[]
  days: FitnessRoutineJsonDay[]
} => {
  if (!payload || typeof payload !== "object") {
    throw new Error("Invalid JSON payload.")
  }
  const root = payload as {
    measurementProfiles?: unknown
    days?: unknown
  }

  const measurementProfiles = (Array.isArray(root.measurementProfiles) ? root.measurementProfiles : [])
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null
      const row = entry as {
        profileKey?: unknown
        name?: unknown
        inputKind?: unknown
        config?: unknown
      }
      const profileKey = slugify(typeof row.profileKey === "string" ? row.profileKey : "")
      const name = typeof row.name === "string" ? row.name.trim() : ""
      if (!profileKey || !name) return null
      return {
        profileKey,
        name,
        inputKind: normalizeInputKind(row.inputKind),
        config: asObjectRecord(row.config),
      } satisfies FitnessRoutineJsonMeasurementProfile
    })
    .filter((entry): entry is FitnessRoutineJsonMeasurementProfile => Boolean(entry))

  const days = (Array.isArray(root.days) ? root.days : [])
    .map((entry, dayIndex) => {
      if (!entry || typeof entry !== "object") return null
      const row = entry as {
        dayKey?: unknown
        name?: unknown
        dayType?: unknown
        goal?: unknown
        feel?: unknown
        timeLabel?: unknown
        position?: unknown
        isEnabled?: unknown
        exercises?: unknown
      }
      const name = typeof row.name === "string" ? row.name.trim() : ""
      if (!name) return null
      const dayKey = slugify(
        typeof row.dayKey === "string" && row.dayKey.trim()
          ? row.dayKey
          : name || `day_${dayIndex + 1}`
      )
      const exercises = (Array.isArray(row.exercises) ? row.exercises : [])
        .map((exerciseEntry, exerciseIndex) => {
          if (!exerciseEntry || typeof exerciseEntry !== "object") return null
          const exercise = exerciseEntry as {
            exerciseKey?: unknown
            exerciseName?: unknown
            isOptional?: unknown
            position?: unknown
            measurementProfileKey?: unknown
            measurementProfile?: unknown
            prescription?: unknown
            notes?: unknown
            config?: unknown
          }
          const exerciseName =
            typeof exercise.exerciseName === "string" ? exercise.exerciseName.trim() : ""
          if (!exerciseName) return null
          const exerciseKey = slugify(
            typeof exercise.exerciseKey === "string" && exercise.exerciseKey.trim()
              ? exercise.exerciseKey
              : exerciseName || `exercise_${exerciseIndex + 1}`
          )
          const measurementProfileKeyRaw =
            typeof exercise.measurementProfileKey === "string"
              ? exercise.measurementProfileKey
              : typeof (exercise.measurementProfile as { profileKey?: unknown } | undefined)?.profileKey ===
                  "string"
                ? ((exercise.measurementProfile as { profileKey?: string }).profileKey ?? "")
                : ""
          const measurementProfileKey = measurementProfileKeyRaw ? slugify(measurementProfileKeyRaw) : null

          let measurementProfile: FitnessRoutineJsonMeasurementProfile | null = null
          if (exercise.measurementProfile && typeof exercise.measurementProfile === "object") {
            const profile = exercise.measurementProfile as {
              profileKey?: unknown
              name?: unknown
              inputKind?: unknown
              config?: unknown
            }
            const profileName = typeof profile.name === "string" ? profile.name.trim() : ""
            const profileKey = slugify(
              typeof profile.profileKey === "string" ? profile.profileKey : profileName
            )
            if (profileKey && profileName) {
              measurementProfile = {
                profileKey,
                name: profileName,
                inputKind: normalizeInputKind(profile.inputKind),
                config: asObjectRecord(profile.config),
              }
            }
          }

          return {
            exerciseKey,
            exerciseName,
            isOptional: Boolean(exercise.isOptional),
            position: typeof exercise.position === "number" ? exercise.position : exerciseIndex,
            measurementProfileKey,
            measurementProfile,
            prescription:
              typeof exercise.prescription === "string" ? exercise.prescription.trim() || null : null,
            notes: typeof exercise.notes === "string" ? exercise.notes.trim() || null : null,
            config: asObjectRecord(exercise.config),
          } satisfies FitnessRoutineJsonExercise
        })
        .filter((exercise): exercise is FitnessRoutineJsonExercise => Boolean(exercise))

      return {
        dayKey: dayKey || `day_${dayIndex + 1}`,
        name,
        dayType: normalizeDayType(row.dayType),
        goal: typeof row.goal === "string" ? row.goal.trim() || null : null,
        feel: typeof row.feel === "string" ? row.feel.trim() || null : null,
        timeLabel: typeof row.timeLabel === "string" ? row.timeLabel.trim() || null : null,
        position: typeof row.position === "number" ? row.position : dayIndex,
        isEnabled: typeof row.isEnabled === "boolean" ? row.isEnabled : true,
        exercises,
      } satisfies FitnessRoutineJsonDay
    })
    .filter((entry): entry is FitnessRoutineJsonDay => Boolean(entry))

  if (days.length === 0) {
    throw new Error("Import payload must include at least one day.")
  }

  return { measurementProfiles, days }
}

export async function exportFitnessRoutineDefinition(
  routineId?: string
): Promise<FitnessRoutineExportPayload> {
  const { supabase, user } = await requireUser()

  const routine =
    (routineId ? await getRoutineById(supabase, user.id, routineId) : null) ??
    (await getActiveRoutineWithVersion())?.routine ??
    ((
      await supabase
        .from("fitness_routines")
        .select("*")
        .eq("user_id", user.id)
        .eq("is_retired", false)
        .order("updated_at", { ascending: false })
        .limit(1)
    ).data as FitnessRoutineRow[] | null)?.[0] ??
    null

  if (!routine) {
    throw new Error("No routine found to export.")
  }

  const versions = await listRoutineVersions(supabase, user.id, routine.id)
  const version =
    versions.find((row) => row.status === "draft") ??
    versions.find((row) => row.status === "active") ??
    versions[0] ??
    null
  if (!version) {
    throw new Error("Routine has no versions to export.")
  }

  const days = await listRoutineDays(supabase, user.id, version.id)
  const exercises = await listDayExercises(
    supabase,
    user.id,
    days.map((day) => day.id)
  )
  const profiles = await listFitnessMeasurementProfiles()
  const profileById = new Map(profiles.map((profile) => [profile.id, profile]))
  const exercisesByDayId = new Map<string, FitnessDayExerciseRow[]>()
  exercises.forEach((exercise) => {
    const current = exercisesByDayId.get(exercise.routine_day_id) ?? []
    current.push(exercise)
    exercisesByDayId.set(exercise.routine_day_id, current)
  })

  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    routine: {
      id: routine.id,
      name: routine.name,
      description: routine.description ?? null,
    },
    version: {
      id: version.id,
      versionNumber: version.version_number,
      status: version.status,
    },
    measurementProfiles: profiles.map((profile) => ({
      profileKey: profile.profile_key,
      name: profile.name,
      inputKind: profile.input_kind,
      config: profile.config ?? {},
    })),
    days: days.map((day) => ({
      dayKey: day.day_key,
      name: day.name,
      dayType: day.day_type,
      goal: day.goal ?? null,
      feel: day.feel ?? null,
      timeLabel: day.time_label ?? null,
      position: day.position,
      isEnabled: day.is_enabled,
      exercises: (exercisesByDayId.get(day.id) ?? []).map((exercise) => {
        const profile = exercise.measurement_profile_id
          ? profileById.get(exercise.measurement_profile_id)
          : null
        return {
          exerciseKey: exercise.exercise_key,
          exerciseName: exercise.exercise_name,
          isOptional: exercise.is_optional,
          position: exercise.position,
          measurementProfileKey: profile?.profile_key ?? null,
          measurementProfile: profile
            ? {
                profileKey: profile.profile_key,
                name: profile.name,
                inputKind: profile.input_kind,
                config: profile.config ?? {},
              }
            : null,
          prescription: exercise.prescription ?? null,
          notes: exercise.notes ?? null,
          config: exercise.config ?? {},
        } satisfies FitnessRoutineJsonExercise
      }),
    })),
  }
}

export async function importFitnessRoutineDefinition(input: {
  routineId: string
  payload: unknown
  applyRoutineMetadata?: boolean
}) {
  const { supabase, user } = await requireUser()
  const routine = await getRoutineById(supabase, user.id, input.routineId)
  if (!routine || routine.is_retired) {
    throw new Error("Routine not found or retired.")
  }

  const parsed = parseRoutineImportPayload(input.payload)
  const { draftVersion } = await requireDraftVersionForRoutine(supabase, user.id, input.routineId)

  const payloadRoot = input.payload as {
    routine?: { name?: unknown; description?: unknown } | null
  }
  if (input.applyRoutineMetadata && payloadRoot?.routine && typeof payloadRoot.routine === "object") {
    const nextName = typeof payloadRoot.routine.name === "string" ? payloadRoot.routine.name.trim() : ""
    const nextDescription =
      typeof payloadRoot.routine.description === "string"
        ? payloadRoot.routine.description.trim() || null
        : null
    if (nextName) {
      const { error: updateRoutineError } = await supabase
        .from("fitness_routines")
        .update({
          name: nextName,
          description: nextDescription,
        })
        .eq("id", routine.id)
        .eq("user_id", user.id)
      if (updateRoutineError) throw updateRoutineError
    }
  }

  const profileSpecs = new Map<string, FitnessRoutineJsonMeasurementProfile>()
  parsed.measurementProfiles.forEach((profile) => {
    profileSpecs.set(profile.profileKey, profile)
  })
  parsed.days.forEach((day) => {
    day.exercises.forEach((exercise) => {
      if (exercise.measurementProfile?.profileKey) {
        profileSpecs.set(exercise.measurementProfile.profileKey, exercise.measurementProfile)
      } else if (exercise.measurementProfileKey && !profileSpecs.has(exercise.measurementProfileKey)) {
        profileSpecs.set(exercise.measurementProfileKey, {
          profileKey: exercise.measurementProfileKey,
          name: exercise.measurementProfileKey.replaceAll("_", " "),
          inputKind: "machine_stack",
          config: {},
        })
      }
    })
  })

  if (profileSpecs.size > 0) {
    const { error: profileUpsertError } = await supabase.from("fitness_measurement_profiles").upsert(
      Array.from(profileSpecs.values()).map((profile) => ({
        user_id: user.id,
        profile_key: profile.profileKey,
        name: profile.name,
        input_kind: profile.inputKind,
        config: profile.config ?? {},
        is_system: false,
      })),
      { onConflict: "user_id,profile_key" }
    )
    if (profileUpsertError) throw profileUpsertError
  }

  const { data: profileRows, error: profileReadError } = await supabase
    .from("fitness_measurement_profiles")
    .select("id, profile_key")
    .eq("user_id", user.id)
  if (profileReadError) throw profileReadError
  const profileIdByKey = new Map(
    ((profileRows as Array<{ id: string; profile_key: string }> | null) ?? []).map((profile) => [
      profile.profile_key,
      profile.id,
    ])
  )

  const { error: clearDaysError } = await supabase
    .from("fitness_routine_days")
    .delete()
    .eq("user_id", user.id)
    .eq("routine_version_id", draftVersion.id)
  if (clearDaysError) throw clearDaysError

  const usedDayKeys = new Set<string>()
  const resolvedDayKeys = parsed.days.map((day, index) => {
    const baseKey = slugify(day.dayKey || day.name || `day_${index + 1}`) || `day_${index + 1}`
    const key = buildUniqueSlug(baseKey, usedDayKeys)
    usedDayKeys.add(key)
    return key
  })

  const dayInsertPayload = parsed.days.map((day, index) => ({
    user_id: user.id,
    routine_version_id: draftVersion.id,
    day_key: resolvedDayKeys[index],
    name: day.name,
    day_type: normalizeDayType(day.dayType),
    goal: day.goal ?? null,
    feel: day.feel ?? null,
    time_label: day.timeLabel ?? null,
    position: index,
    is_enabled: day.isEnabled ?? true,
  }))

  const { data: insertedDays, error: dayInsertError } = await supabase
    .from("fitness_routine_days")
    .insert(dayInsertPayload)
    .select("id, day_key")
  if (dayInsertError) throw dayInsertError

  const dayIdByKey = new Map(
    ((insertedDays as Array<{ id: string; day_key: string }> | null) ?? []).map((day) => [
      day.day_key,
      day.id,
    ])
  )

  const exerciseInsertPayload: Array<Record<string, unknown>> = []
  parsed.days.forEach((day, dayIndex) => {
    const dayKey = resolvedDayKeys[dayIndex]
    const dayId = dayIdByKey.get(dayKey)
    if (!dayId) return
    const usedExerciseKeys = new Set<string>()
    day.exercises.forEach((exercise, exerciseIndex) => {
      const baseKey =
        slugify(exercise.exerciseKey || exercise.exerciseName || `exercise_${exerciseIndex + 1}`) ||
        `exercise_${exerciseIndex + 1}`
      const exerciseKey = buildUniqueSlug(baseKey, usedExerciseKeys)
      usedExerciseKeys.add(exerciseKey)
      const profileKey =
        exercise.measurementProfileKey ??
        exercise.measurementProfile?.profileKey ??
        null
      exerciseInsertPayload.push({
        user_id: user.id,
        routine_day_id: dayId,
        exercise_key: exerciseKey,
        exercise_name: exercise.exerciseName,
        is_optional: exercise.isOptional ?? false,
        position: exerciseIndex,
        measurement_profile_id: profileKey ? profileIdByKey.get(profileKey) ?? null : null,
        prescription: exercise.prescription ?? null,
        notes: exercise.notes ?? null,
        config: asObjectRecord(exercise.config ?? {}),
      })
    })
  })

  if (exerciseInsertPayload.length > 0) {
    const { error: exerciseInsertError } = await supabase
      .from("fitness_day_exercises")
      .insert(exerciseInsertPayload)
    if (exerciseInsertError) throw exerciseInsertError
  }

  revalidateFitnessPaths()
  return {
    success: true,
    importedDays: dayInsertPayload.length,
    importedExercises: exerciseInsertPayload.length,
  }
}
