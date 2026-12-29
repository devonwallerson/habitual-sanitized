import type { SupabaseClient } from "@supabase/supabase-js"

type JsonRecord = Record<string, unknown>
type CronRunStatus = "running" | "success" | "partial" | "failed"
type CronRunUserStatus = "running" | "success" | "skipped" | "failed"

const isMissingTableError = (error: unknown) => {
  if (!error || typeof error !== "object") return false
  const code = "code" in error ? String((error as { code?: unknown }).code ?? "") : ""
  return code === "42P01"
}

const logWriteError = (scope: string, error: unknown) => {
  if (isMissingTableError(error)) return
  console.warn(`[cron-runs] ${scope} write failed`, error)
}

const normalizeId = (value: unknown) => {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string") {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

export async function startCronRun(
  supabase: SupabaseClient,
  input: {
    jobName: string
    triggeredBy?: "scheduler" | "manual" | "api"
    scope?: JsonRecord
  }
) {
  const { data, error } = await supabase
    .from("cron_job_runs")
    .insert({
      job_name: input.jobName,
      status: "running",
      triggered_by: input.triggeredBy ?? "scheduler",
      scope: input.scope ?? {},
    })
    .select("id")
    .maybeSingle()

  if (error) {
    logWriteError("start-run", error)
    return null
  }

  return normalizeId(data?.id)
}

export async function finishCronRun(
  supabase: SupabaseClient,
  input: {
    runId: number | null
    status: CronRunStatus
    summary?: JsonRecord
    errorText?: string | null
  }
) {
  if (!input.runId) return
  const { error } = await supabase
    .from("cron_job_runs")
    .update({
      status: input.status,
      summary: input.summary ?? {},
      error_text: input.errorText ?? null,
      finished_at: new Date().toISOString(),
    })
    .eq("id", input.runId)

  if (error) {
    logWriteError("finish-run", error)
  }
}

export async function startCronRunUser(
  supabase: SupabaseClient,
  input: {
    runId: number | null
    userId: string
    summary?: JsonRecord
  }
) {
  if (!input.runId) return null
  const { data, error } = await supabase
    .from("cron_job_run_users")
    .insert({
      run_id: input.runId,
      user_id: input.userId,
      status: "running",
      summary: input.summary ?? {},
    })
    .select("id")
    .maybeSingle()

  if (error) {
    logWriteError("start-run-user", error)
    return null
  }

  return normalizeId(data?.id)
}

export async function finishCronRunUser(
  supabase: SupabaseClient,
  input: {
    runUserId: number | null
    status: CronRunUserStatus
    summary?: JsonRecord
    errorText?: string | null
  }
) {
  if (!input.runUserId) return
  const { error } = await supabase
    .from("cron_job_run_users")
    .update({
      status: input.status,
      summary: input.summary ?? {},
      error_text: input.errorText ?? null,
      finished_at: new Date().toISOString(),
    })
    .eq("id", input.runUserId)

  if (error) {
    logWriteError("finish-run-user", error)
  }
}
