"use server"

import { createClient } from "@/lib/supabase-server"
import { formatDateForDB } from "@/lib/calendar-utils"
import { checkEntryCompletion } from "@/lib/notifications/check-completion"
import { calculateCompletion } from "@/lib/completion-calculator"
import type { DailyEntry } from "@/lib/daily-entries"
import type { HomeModuleId } from "@/lib/app-settings"

type HomeRecentContext = {
  moduleId: HomeModuleId
  label: string
  href: string
  date: string
  subtitle: string
}

type HomeAutomationStatus = "healthy" | "warning" | "failed" | "unknown"
type HomePrioritySource = "daily_missing" | "fitness_missing" | "data_review"

export type HomeDashboardData = {
  date: string
  dailyTriageSummary: {
    completionPercent: number
    missingCount: number
    isComplete: boolean
  }
  triageDetails: {
    missingFields: string[]
  }
  fitnessTodayState: {
    logged: boolean
    source: "workout_entries" | "fitness_session_logs" | "none"
    quality: "good" | "mid" | "bad" | null
  }
  nextAction: {
    moduleId: HomeModuleId
    href: string
    label: string
    reason: string
    prioritySource: HomePrioritySource
  }
  opsHealthChip: {
    status: "healthy" | "warning" | "failed"
    label: string
    detail: string
  }
  sync: {
    ouraConnected: boolean
    ouraLastSyncAt: string | null
    ouraStale: boolean
    automationStatus: HomeAutomationStatus
    recentRuns: Array<{
      status: "running" | "success" | "skipped" | "failed"
      startedAt: string | null
      finishedAt: string | null
      errorText: string | null
    }>
  }
  continueContexts: HomeRecentContext[]
}

const isMissingRelationOrColumn = (error: unknown) => {
  if (!error || typeof error !== "object") return false
  const code = "code" in error ? String((error as { code?: unknown }).code ?? "") : ""
  return code === "42P01" || code === "42703" || code === "PGRST205"
}

const hoursSince = (value: string | null) => {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return (Date.now() - date.getTime()) / 36e5
}

const toRelativeLabel = (value: string | null) => {
  const hours = hoursSince(value)
  if (hours === null) return "never"
  if (hours < 1) return "just now"
  if (hours < 24) return `${Math.floor(hours)}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

const computeAutomationStatus = (
  runs: Array<{ status: "running" | "success" | "skipped" | "failed"; started_at: string | null }>
): HomeAutomationStatus => {
  if (runs.length === 0) return "unknown"
  const latest = runs[0]
  if (latest.status === "failed") return "failed"
  if (latest.status === "running") return "warning"
  const latestAgeHours = hoursSince(latest.started_at)
  if (latestAgeHours === null) return "warning"
  if (latest.status === "success" && latestAgeHours <= 36) return "healthy"
  if (latest.status === "skipped" && latestAgeHours <= 36) return "warning"
  return "warning"
}

const computeOpsHealthChip = (params: {
  automationStatus: HomeAutomationStatus
  ouraConnected: boolean
  ouraStale: boolean
  ouraLastSyncAt: string | null
}) => {
  const { automationStatus, ouraConnected, ouraStale, ouraLastSyncAt } = params

  if (automationStatus === "failed") {
    return {
      status: "failed" as const,
      label: "Automation failed",
      detail: "Recent scheduled run failed",
    }
  }

  if (!ouraConnected) {
    return {
      status: "warning" as const,
      label: "Sync setup needed",
      detail: "Connect Oura to enable auto sleep sync",
    }
  }

  if (ouraStale) {
    return {
      status: "warning" as const,
      label: "Oura stale",
      detail: `Last sync ${toRelativeLabel(ouraLastSyncAt)}`,
    }
  }

  if (automationStatus === "warning" || automationStatus === "unknown") {
    return {
      status: "warning" as const,
      label: "Review automation",
      detail: `Last sync ${toRelativeLabel(ouraLastSyncAt)}`,
    }
  }

  return {
    status: "healthy" as const,
    label: "Systems healthy",
    detail: `Last sync ${toRelativeLabel(ouraLastSyncAt)}`,
  }
}

const toTodayString = (value: string | undefined) => {
  if (!value) return formatDateForDB(new Date())
  const parsed = new Date(`${value}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return formatDateForDB(new Date())
  return formatDateForDB(parsed)
}

export async function getHomeDashboardData(dateString?: string): Promise<HomeDashboardData> {
  const supabase = await createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const today = toTodayString(dateString)

  const [
    todayEntryQuery,
    latestDailyQuery,
    latestWorkoutQuery,
    latestLocationTagQuery,
    latestWeedQuery,
    ouraQuery,
    cronRunsQuery,
    todayWorkoutEntryQuery,
    todaySessionLogQuery,
  ] = await Promise.all([
    supabase
      .from("daily_entries")
      .select("*")
      .eq("user_id", user.id)
      .eq("date", today)
      .maybeSingle(),
    supabase
      .from("daily_entries")
      .select("date")
      .eq("user_id", user.id)
      .order("date", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("workout_entries")
      .select("date, program_day")
      .eq("user_id", user.id)
      .order("date", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("daily_entries")
      .select("date, daily_entry_locations!inner(id)")
      .eq("user_id", user.id)
      .order("date", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("weed_items")
      .select("purchase_date, product_name")
      .eq("user_id", user.id)
      .not("purchase_date", "is", null)
      .order("purchase_date", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("oura_tokens")
      .select("last_sync_at")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("cron_job_run_users")
      .select("status, started_at, finished_at, error_text")
      .eq("user_id", user.id)
      .order("started_at", { ascending: false })
      .limit(5),
    supabase
      .from("workout_entries")
      .select("id, quality")
      .eq("user_id", user.id)
      .eq("date", today)
      .limit(1)
      .maybeSingle(),
    supabase
      .from("fitness_session_logs")
      .select("id, quality")
      .eq("user_id", user.id)
      .eq("log_date", today)
      .limit(1)
      .maybeSingle(),
  ])

  if (todayEntryQuery.error && !isMissingRelationOrColumn(todayEntryQuery.error)) {
    throw todayEntryQuery.error
  }
  if (latestDailyQuery.error && !isMissingRelationOrColumn(latestDailyQuery.error)) {
    throw latestDailyQuery.error
  }
  if (latestWorkoutQuery.error && !isMissingRelationOrColumn(latestWorkoutQuery.error)) {
    throw latestWorkoutQuery.error
  }
  if (latestLocationTagQuery.error && !isMissingRelationOrColumn(latestLocationTagQuery.error)) {
    throw latestLocationTagQuery.error
  }
  if (latestWeedQuery.error && !isMissingRelationOrColumn(latestWeedQuery.error)) {
    throw latestWeedQuery.error
  }
  if (ouraQuery.error && !isMissingRelationOrColumn(ouraQuery.error)) {
    throw ouraQuery.error
  }
  if (cronRunsQuery.error && !isMissingRelationOrColumn(cronRunsQuery.error)) {
    throw cronRunsQuery.error
  }
  if (todayWorkoutEntryQuery.error && !isMissingRelationOrColumn(todayWorkoutEntryQuery.error)) {
    throw todayWorkoutEntryQuery.error
  }
  if (todaySessionLogQuery.error && !isMissingRelationOrColumn(todaySessionLogQuery.error)) {
    throw todaySessionLogQuery.error
  }

  const todayEntry = (todayEntryQuery.data as DailyEntry | null) ?? null
  let locationCount = 0
  if (todayEntry?.id) {
    const { count, error: locationsError } = await supabase
      .from("daily_entry_locations")
      .select("id", { count: "exact", head: true })
      .eq("entry_id", todayEntry.id)
    if (locationsError && !isMissingRelationOrColumn(locationsError)) {
      throw locationsError
    }
    locationCount = typeof count === "number" ? count : 0
  }

  const completionCheck = checkEntryCompletion(todayEntry, { locationCount })
  const completion = calculateCompletion(todayEntry, { locationCount })
  const dailySummary = {
    completionPercent: Math.round(completion.percentage),
    missingCount: completionCheck.missingFieldsList.length,
    isComplete: completionCheck.isComplete,
  }

  const ouraLastSyncAt =
    ouraQuery.data && typeof ouraQuery.data === "object" && "last_sync_at" in ouraQuery.data
      ? (ouraQuery.data.last_sync_at as string | null)
      : null
  const ouraSyncAgeHours = hoursSince(ouraLastSyncAt)

  const recentRuns = ((cronRunsQuery.data ?? []) as Array<{
    status: "running" | "success" | "skipped" | "failed"
    started_at: string | null
    finished_at: string | null
    error_text: string | null
  }>).map((run) => ({
    status: run.status,
    startedAt: run.started_at,
    finishedAt: run.finished_at,
    errorText: run.error_text,
  }))

  const automationStatus = computeAutomationStatus(
    (cronRunsQuery.data ?? []) as Array<{
      status: "running" | "success" | "skipped" | "failed"
      started_at: string | null
    }>
  )

  const workoutEntryQuality =
    todayWorkoutEntryQuery.data &&
    typeof todayWorkoutEntryQuery.data === "object" &&
    "quality" in todayWorkoutEntryQuery.data &&
    (todayWorkoutEntryQuery.data.quality === "good" ||
      todayWorkoutEntryQuery.data.quality === "mid" ||
      todayWorkoutEntryQuery.data.quality === "bad")
      ? todayWorkoutEntryQuery.data.quality
      : null
  const sessionLogQuality =
    todaySessionLogQuery.data &&
    typeof todaySessionLogQuery.data === "object" &&
    "quality" in todaySessionLogQuery.data &&
    (todaySessionLogQuery.data.quality === "good" ||
      todaySessionLogQuery.data.quality === "mid" ||
      todaySessionLogQuery.data.quality === "bad")
      ? todaySessionLogQuery.data.quality
      : null

  const hasWorkoutEntryToday = Boolean(todayWorkoutEntryQuery.data && "id" in todayWorkoutEntryQuery.data)
  const hasSessionLogToday = Boolean(todaySessionLogQuery.data && "id" in todaySessionLogQuery.data)
  const fitnessTodayState: HomeDashboardData["fitnessTodayState"] = hasWorkoutEntryToday
    ? { logged: true, source: "workout_entries", quality: workoutEntryQuality }
    : hasSessionLogToday
      ? { logged: true, source: "fitness_session_logs", quality: sessionLogQuality }
      : { logged: false, source: "none", quality: null }

  const nextAction: HomeDashboardData["nextAction"] = !dailySummary.isComplete
    ? {
        moduleId: "daily",
        href: `/daily?date=${today}`,
        label: "Daily",
        reason: `${dailySummary.missingCount} essentials open today`,
        prioritySource: "daily_missing",
      }
    : !fitnessTodayState.logged
      ? {
          moduleId: "fitness",
          href: `/workouts?date=${today}`,
          label: "Fitness",
          reason: "Workout not logged today",
          prioritySource: "fitness_missing",
        }
      : {
          moduleId: "data",
          href: "/data?tab=overview",
          label: "Data",
          reason: "Daily and fitness complete",
          prioritySource: "data_review",
        }

  const continueContexts: HomeRecentContext[] = []
  const latestDailyDate = latestDailyQuery.data?.date
  if (typeof latestDailyDate === "string") {
    continueContexts.push({
      moduleId: "daily",
      label: "Resume Daily",
      href: `/daily?date=${latestDailyDate}`,
      date: latestDailyDate,
      subtitle: "Last logged day",
    })
    continueContexts.push({
      moduleId: "data",
      label: "Review Data",
      href: "/data?tab=overview",
      date: latestDailyDate,
      subtitle: "Open analytics",
    })
  }

  const latestWorkoutDate = latestWorkoutQuery.data?.date
  if (typeof latestWorkoutDate === "string") {
    continueContexts.push({
      moduleId: "fitness",
      label: "Resume Fitness",
      href: `/workouts?date=${latestWorkoutDate}`,
      date: latestWorkoutDate,
      subtitle: "Continue training log",
    })
  }

  const latestLocationTagDate = latestLocationTagQuery.data?.date
  if (typeof latestLocationTagDate === "string") {
    continueContexts.push({
      moduleId: "places",
      label: "Review Places",
      href: "/places?tab=locations",
      date: latestLocationTagDate,
      subtitle: "Location timeline",
    })
  }

  const latestWeedDate = latestWeedQuery.data?.purchase_date
  if (typeof latestWeedDate === "string") {
    continueContexts.push({
      moduleId: "weed",
      label: "Open Weed Log",
      href: "/weed",
      date: latestWeedDate,
      subtitle: "Most recent purchase",
    })
  }

  continueContexts.sort((a, b) => (a.date < b.date ? 1 : -1))

  const opsHealthChip = computeOpsHealthChip({
    automationStatus,
    ouraConnected: Boolean(ouraQuery.data),
    ouraStale: ouraSyncAgeHours === null ? true : ouraSyncAgeHours > 36,
    ouraLastSyncAt,
  })

  return {
    date: today,
    dailyTriageSummary: dailySummary,
    triageDetails: {
      missingFields: completionCheck.missingFieldsList,
    },
    fitnessTodayState,
    nextAction,
    opsHealthChip,
    sync: {
      ouraConnected: Boolean(ouraQuery.data),
      ouraLastSyncAt,
      ouraStale: ouraSyncAgeHours === null ? true : ouraSyncAgeHours > 36,
      automationStatus,
      recentRuns,
    },
    continueContexts: continueContexts.slice(0, 4),
  }
}
