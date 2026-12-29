import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase-server"
import { createAdminClient } from "@/lib/supabase-admin"
import { syncOuraRange } from "@/lib/oura-sync"
import { finishCronRun, finishCronRunUser, startCronRun, startCronRunUser } from "@/lib/cron-runs"
import {
  DEFAULT_APP_TIMEZONE,
  getDateKeyInTimeZone,
  resolveTimeZone,
  shiftDateKeyByDays,
} from "@/lib/timezone"

export const dynamic = "force-dynamic"

type OuraTokenSyncRow = {
  user_id: string
  last_sync_at: string | null
}

type UserSettingsTimezoneRow = {
  user_id: string
  timezone: string | null
}

const parseBooleanParam = (value: string | null) => {
  if (!value) return false
  const normalized = value.trim().toLowerCase()
  return normalized === "1" || normalized === "true" || normalized === "yes"
}

const parseLateDays = (value: string | null, fallback: number) => {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return Math.max(0, Math.floor(parsed))
}

const isSyncedForDate = ({
  lastSyncAt,
  dateKey,
  timeZone,
}: {
  lastSyncAt: string | null
  dateKey: string
  timeZone: string
}) => {
  if (!lastSyncAt) return false
  const parsed = new Date(lastSyncAt)
  if (Number.isNaN(parsed.getTime())) return false
  return getDateKeyInTimeZone(parsed, timeZone) === dateKey
}

const normalizeRange = ({
  startParam,
  endParam,
  timeZone,
  lateDays,
}: {
  startParam: string | null
  endParam: string | null
  timeZone: string
  lateDays: number
}) => {
  const todayKey = getDateKeyInTimeZone(new Date(), timeZone)
  const endDate = endParam ?? todayKey
  const startDate = startParam ?? shiftDateKeyByDays(endDate, -lateDays)
  return startDate <= endDate
    ? { startDate, endDate, todayKey }
    : { startDate: endDate, endDate: startDate, todayKey }
}

export async function GET(request: NextRequest) {
  let runId: number | null = null
  try {
    const authHeader = request.headers.get("authorization")
    const secretParam = request.nextUrl.searchParams.get("secret")
    const isAuthorized =
      authHeader === `Bearer ${process.env.CRON_SECRET}` ||
      secretParam === process.env.CRON_SECRET
    if (process.env.CRON_SECRET && !isAuthorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const searchParams = request.nextUrl.searchParams
    const startParam = searchParams.get("start")
    const endParam = searchParams.get("end")
    const force = parseBooleanParam(searchParams.get("force"))
    const explicitRange = Boolean(startParam || endParam)
    const lateDays = parseLateDays(
      searchParams.get("lateDays"),
      Number(process.env.OURA_LATE_SYNC_DAYS ?? 3)
    )

    const adminClient = createAdminClient()
    const supabase = adminClient ?? (process.env.NODE_ENV === "production" ? null : await createClient())
    if (!supabase) {
      return NextResponse.json(
        {
          error:
            "Missing SUPABASE_SERVICE_ROLE_KEY. Oura cron requires service-role access in production.",
        },
        { status: 500 }
      )
    }

    runId = await startCronRun(supabase, {
      jobName: "oura-sync",
      scope: {
        explicitRange,
        force,
        startParam,
        endParam,
        lateDays,
      },
    })

    const { data: tokenRows, error: tokenError } = await supabase
      .from("oura_tokens")
      .select("user_id, last_sync_at")
      .order("user_id", { ascending: true })

    if (tokenError) {
      throw tokenError
    }

    const users = (tokenRows ?? []) as OuraTokenSyncRow[]
    if (users.length === 0) {
      const summary = {
        usersTotal: 0,
        processed: 0,
        skipped: 0,
        failed: 0,
        inserted: 0,
        updated: 0,
      }
      await finishCronRun(supabase, {
        runId,
        status: "success",
        summary,
      })
      return NextResponse.json({
        success: true,
        status: "success",
        summary,
        results: [],
      })
    }

    const userIds = users.map((row) => row.user_id)
    const timezoneByUser = new Map<string, string>()

    const timezoneQuery = await supabase
      .from("user_settings")
      .select("user_id, timezone")
      .in("user_id", userIds)

    if (timezoneQuery.error) {
      if (timezoneQuery.error.code !== "42703") {
        console.warn("[oura-sync] failed to fetch user timezones, defaulting to EST", timezoneQuery.error)
      }
    } else {
      ;((timezoneQuery.data ?? []) as UserSettingsTimezoneRow[]).forEach((row) => {
        timezoneByUser.set(row.user_id, resolveTimeZone(row.timezone))
      })
    }

    let processed = 0
    let skipped = 0
    let failed = 0
    let inserted = 0
    let updated = 0

    const results: Array<Record<string, unknown>> = []

    for (const user of users) {
      const timeZone = timezoneByUser.get(user.user_id) ?? DEFAULT_APP_TIMEZONE
      const { startDate, endDate, todayKey } = normalizeRange({
        startParam,
        endParam,
        timeZone,
        lateDays,
      })
      const runUserId = await startCronRunUser(supabase, {
        runId,
        userId: user.user_id,
        summary: { timeZone, startDate, endDate },
      })

      const shouldSkip =
        !force &&
        !explicitRange &&
        isSyncedForDate({
          lastSyncAt: user.last_sync_at,
          dateKey: todayKey,
          timeZone,
        })

      if (shouldSkip) {
        skipped += 1
        const summary = {
          reason: "already_synced_today",
          timeZone,
          todayKey,
          lastSyncAt: user.last_sync_at,
        }
        await finishCronRunUser(supabase, {
          runUserId,
          status: "skipped",
          summary,
        })
        results.push({
          userId: user.user_id,
          status: "skipped",
          ...summary,
        })
        continue
      }

      try {
        const syncResult = await syncOuraRange({
          supabase,
          userId: user.user_id,
          startDate,
          endDate,
          updateSleep: true,
        })

        processed += 1
        inserted += syncResult.inserted
        updated += syncResult.updated

        await finishCronRunUser(supabase, {
          runUserId,
          status: "success",
          summary: {
            ...syncResult,
            timeZone,
          },
        })

        results.push({
          userId: user.user_id,
          status: "success",
          timeZone,
          ...syncResult,
        })
      } catch (error) {
        failed += 1
        const message = error instanceof Error ? error.message : "Oura sync failed."
        await finishCronRunUser(supabase, {
          runUserId,
          status: "failed",
          errorText: message,
          summary: { startDate, endDate, timeZone },
        })
        results.push({
          userId: user.user_id,
          status: "failed",
          timeZone,
          error: message,
        })
      }
    }

    const status: "success" | "partial" | "failed" =
      failed === 0 ? "success" : processed > 0 || skipped > 0 ? "partial" : "failed"

    const summary = {
      usersTotal: users.length,
      processed,
      skipped,
      failed,
      inserted,
      updated,
      explicitRange,
      force,
      lateDays,
      defaultTimeZone: DEFAULT_APP_TIMEZONE,
    }

    await finishCronRun(supabase, {
      runId,
      status,
      summary,
      errorText: failed > 0 ? "One or more user syncs failed." : null,
    })

    return NextResponse.json({
      success: failed === 0,
      status,
      summary,
      results,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Oura sync failed."
    const supabase = createAdminClient() ?? null
    if (supabase) {
      await finishCronRun(supabase, {
        runId,
        status: "failed",
        summary: { runId },
        errorText: message,
      })
    }
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
