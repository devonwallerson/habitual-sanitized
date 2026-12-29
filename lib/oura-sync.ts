import type { SupabaseClient } from "@supabase/supabase-js"
import { formatDateForDB } from "@/lib/calendar-utils"
import { dateStringToDate } from "@/lib/date-utils"
import { shouldApplyOuraSleep } from "@/features/daily/domain/sleep-policy"
import { OURA_API_BASE, OURA_TOKEN_URL, resolveOuraDay, type OuraDailyActivity, type OuraDailyReadiness, type OuraDailySleep, type OuraSleep, type OuraTokenResponse } from "@/lib/oura"

type OuraTokenRow = {
  user_id: string
  access_token: string
  refresh_token: string
  token_type: string | null
  scope: string | null
  expires_at: string
  last_sync_at: string | null
}

type SyncRange = {
  startDate: string
  endDate: string
}

type SyncOptions = {
  supabase: SupabaseClient
  userId: string
  startDate: string
  endDate: string
  updateSleep?: boolean
}

const isExpiringSoon = (expiresAt: string) => {
  const expires = new Date(expiresAt).getTime()
  return Number.isNaN(expires) || expires - Date.now() < 2 * 60 * 1000
}

const ensureEnv = (key: string) => {
  const value = process.env[key]
  if (!value) {
    throw new Error(`Missing ${key} environment variable.`)
  }
  return value
}

const fetchOuraCollection = async <T>(
  accessToken: string,
  endpoint: string,
  range: SyncRange
): Promise<T[]> => {
  let nextToken: string | null = null
  const results: T[] = []
  const debugEnabled = shouldDebug()

  do {
    const url = new URL(`${OURA_API_BASE}/${endpoint}`)
    url.searchParams.set("start_date", range.startDate)
    url.searchParams.set("end_date", range.endDate)
    if (nextToken) url.searchParams.set("next_token", nextToken)

    if (debugEnabled) {
      logDebug("fetch:request", { endpoint, url: url.toString() })
    }

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    })

    if (debugEnabled) {
      logDebug("fetch:response", { endpoint, status: response.status })
    }

    if (!response.ok) {
      const message = await response.text()
      throw new Error(`Oura ${endpoint} fetch failed: ${response.status} ${message}`)
    }

    const payload = await response.json()
    const data = Array.isArray(payload?.data) ? (payload.data as T[]) : []
    if (debugEnabled) {
      logDebug("fetch:payload", {
        endpoint,
        dataCount: data.length,
        nextToken: payload?.next_token ?? null,
        payloadKeys: payload && typeof payload === "object" ? Object.keys(payload) : null,
      })
      if (endpoint === "daily_activity") {
        if (data.length === 0) {
          logDebug("fetch:activity-empty", payload)
        } else {
          logDebug("fetch:activity-first", data[0])
        }
      }
    }
    results.push(...data)
    nextToken = payload?.next_token ?? null
  } while (nextToken)

  return results
}

const refreshOuraToken = async (
  supabase: SupabaseClient,
  tokens: OuraTokenRow
): Promise<OuraTokenRow> => {
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: tokens.refresh_token,
    client_id: ensureEnv("OURA_CLIENT_ID"),
    client_secret: ensureEnv("OURA_CLIENT_SECRET"),
  })

  const response = await fetch(OURA_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  })

  if (!response.ok) {
    const message = await response.text()
    throw new Error(`Oura token refresh failed: ${response.status} ${message}`)
  }

  const payload = (await response.json()) as OuraTokenResponse
  const expiresAt = new Date(Date.now() + payload.expires_in * 1000).toISOString()

  const update = {
    access_token: payload.access_token,
    refresh_token: payload.refresh_token ?? tokens.refresh_token,
    token_type: payload.token_type ?? tokens.token_type,
    scope: payload.scope ?? tokens.scope,
    expires_at: expiresAt,
  }

  const { data, error } = await supabase
    .from("oura_tokens")
    .update(update)
    .eq("user_id", tokens.user_id)
    .select("user_id, access_token, refresh_token, token_type, scope, expires_at, last_sync_at")
    .single()

  if (error) {
    throw error
  }

  return data as OuraTokenRow
}

const loadOuraTokens = async (supabase: SupabaseClient, userId: string) => {
  const { data, error } = await supabase
    .from("oura_tokens")
    .select("user_id, access_token, refresh_token, token_type, scope, expires_at, last_sync_at")
    .eq("user_id", userId)
    .maybeSingle()

  if (error) {
    throw error
  }

  return (data as OuraTokenRow | null) ?? null
}

const pickLatest = (values: Array<string | null | undefined>) => {
  const timestamps = values
    .filter(Boolean)
    .map((value) => new Date(value as string).getTime())
    .filter((value) => !Number.isNaN(value))
  if (timestamps.length === 0) return null
  return new Date(Math.max(...timestamps)).toISOString()
}

const shouldDebug = () => process.env.OURA_DEBUG === "true"

const logDebug = (...args: unknown[]) => {
  if (shouldDebug()) {
    console.log("[oura-sync]", ...args)
  }
}

const buildDateKeys = (startDate: string, endDate: string, limit = 400) => {
  const start = dateStringToDate(startDate)
  const end = dateStringToDate(endDate)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return []
  }
  const keys: string[] = []
  const step = start <= end ? 1 : -1
  const current = new Date(start)
  let count = 0
  while ((step > 0 ? current <= end : current >= end) && count < limit) {
    keys.push(formatDateForDB(current))
    current.setDate(current.getDate() + step)
    count += 1
  }
  return keys
}

const coerceNumber = (value: unknown) => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value
  }
  if (typeof value === "string") {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

const shiftDateString = (value: string, deltaDays: number) => {
  const parsed = dateStringToDate(value)
  if (Number.isNaN(parsed.getTime())) return value
  parsed.setDate(parsed.getDate() + deltaDays)
  return formatDateForDB(parsed)
}

const sleepTypePriority = (type: string | null | undefined) => {
  if (type === "long_sleep") return 3
  if (type === "sleep") return 2
  return 0
}

const getSleepDuration = (entry?: OuraSleep | null) =>
  typeof entry?.total_sleep_duration === "number" ? entry.total_sleep_duration : -1

const pickSleepEntry = (left?: OuraSleep | null, right?: OuraSleep | null) => {
  if (!left) return right ?? null
  if (!right) return left
  const leftPriority = sleepTypePriority(left.type)
  const rightPriority = sleepTypePriority(right.type)
  if (rightPriority > leftPriority) return right
  if (rightPriority < leftPriority) return left
  return getSleepDuration(right) > getSleepDuration(left) ? right : left
}

export async function syncOuraRange({
  supabase,
  userId,
  startDate,
  endDate,
  updateSleep = true,
}: SyncOptions) {
  const tokens = await loadOuraTokens(supabase, userId)
  if (!tokens) {
    throw new Error("Oura is not connected for this user.")
  }

  logDebug("sync:start", {
    userId,
    startDate,
    endDate,
    updateSleep,
    scope: tokens.scope ?? null,
  })

  const activeTokens = isExpiringSoon(tokens.expires_at)
    ? await refreshOuraToken(supabase, tokens)
    : tokens

  const range = { startDate, endDate }
  const sleepRange = {
    startDate: shiftDateString(startDate, -1),
    endDate: shiftDateString(endDate, 1),
  }

  const [readinessData, sleepData, sleepDetailData] = await Promise.all([
    fetchOuraCollection<OuraDailyReadiness>(activeTokens.access_token, "daily_readiness", range),
    fetchOuraCollection<OuraDailySleep>(activeTokens.access_token, "daily_sleep", range),
    fetchOuraCollection<OuraSleep>(activeTokens.access_token, "sleep", sleepRange),
  ])

  let activityData = await fetchOuraCollection<OuraDailyActivity>(
    activeTokens.access_token,
    "daily_activity",
    range
  )

  if (activityData.length === 0 && startDate === endDate) {
    const expandedRange = { startDate, endDate: shiftDateString(endDate, 1) }
    const expandedData = await fetchOuraCollection<OuraDailyActivity>(
      activeTokens.access_token,
      "daily_activity",
      expandedRange
    )
    logDebug("sync:activity-expanded", { range: expandedRange, count: expandedData.length })
    activityData = expandedData
  }

  logDebug("sync:fetched", {
    readiness: readinessData.length,
    sleep: sleepData.length,
    activity: activityData.length,
    sleepDetail: sleepDetailData.length,
  })

  if (shouldDebug() && activityData.length === 0) {
    const activityDebugRange = {
      startDate: shiftDateString(startDate, -7),
      endDate: shiftDateString(endDate, 7),
    }
    try {
      const activityDebugData = await fetchOuraCollection<OuraDailyActivity>(
        activeTokens.access_token,
        "daily_activity",
        activityDebugRange
      )
      logDebug("sync:activity-debug-range", {
        range: activityDebugRange,
        count: activityDebugData.length,
        days: activityDebugData.map((item) => resolveOuraDay(item)).filter(Boolean),
      })
      if (activityDebugData.length > 0) {
        logDebug(
          "sync:activity-debug-sample",
          activityDebugData.slice(0, 3).map((item) => ({
            day: resolveOuraDay(item),
            score: item.score ?? null,
            steps: item.steps ?? null,
          }))
        )
      }
    } catch (error) {
      logDebug("sync:activity-debug-error", error)
    }
  }

  const readinessByDate = new Map<string, OuraDailyReadiness>()
  let readinessSkipped = 0
  readinessData.forEach((item) => {
    const day = resolveOuraDay(item)
    if (day) {
      readinessByDate.set(day, item)
    } else {
      readinessSkipped += 1
    }
  })

  const sleepByDate = new Map<string, OuraDailySleep>()
  let sleepSkipped = 0
  sleepData.forEach((item) => {
    const day = resolveOuraDay(item)
    if (day) {
      sleepByDate.set(day, item)
    } else {
      sleepSkipped += 1
    }
  })

  const activityByDate = new Map<string, OuraDailyActivity>()
  let activitySkipped = 0
  activityData.forEach((item) => {
    const day = resolveOuraDay(item)
    if (day) {
      if (day < startDate || day > endDate) return
      activityByDate.set(day, item)
    } else {
      activitySkipped += 1
    }
  })

  const sleepDetailByDate = new Map<string, OuraSleep>()
  const napMinutesByDate = new Map<string, number>()
  let sleepDetailSkipped = 0
  sleepDetailData.forEach((item) => {
    const day =
      resolveOuraDay(item) ??
      (item.bedtime_end ? formatDateForDB(new Date(item.bedtime_end)) : null)
    if (!day) {
      sleepDetailSkipped += 1
      return
    }
    if (item.type === "deleted") return
    if (item.type === "nap") {
      const napMinutes =
        typeof item.total_sleep_duration === "number" && Number.isFinite(item.total_sleep_duration)
          ? Math.max(0, Math.round(item.total_sleep_duration / 60))
          : 0
      if (napMinutes > 0) {
        napMinutesByDate.set(day, (napMinutesByDate.get(day) ?? 0) + napMinutes)
      }
      return
    }
    const existing = sleepDetailByDate.get(day) ?? null
    const picked = pickSleepEntry(existing, item)
    if (picked) {
      sleepDetailByDate.set(day, picked)
    }
  })

  logDebug("sync:day-maps", {
    readiness: readinessByDate.size,
    sleep: sleepByDate.size,
    activity: activityByDate.size,
    sleepDetail: sleepDetailByDate.size,
    naps: napMinutesByDate.size,
    readinessSkipped,
    sleepSkipped,
    activitySkipped,
    sleepDetailSkipped,
  })

  if (shouldDebug()) {
    logDebug(
      "sync:activity-sample",
      activityData.slice(0, 5).map((item) => ({
        day: resolveOuraDay(item),
        score: item.score ?? null,
        steps: item.steps ?? null,
        updated_at: item.updated_at ?? null,
      }))
    )

    const rangeKeys = buildDateKeys(startDate, endDate)
    if (rangeKeys.length > 0 && rangeKeys.length <= 120) {
      const missingActivity: string[] = []
      const blankActivity: string[] = []
      rangeKeys.forEach((date) => {
        const activity = activityByDate.get(date)
        if (!activity) {
          missingActivity.push(date)
          return
        }
        const score = coerceNumber(activity.score)
        const steps = coerceNumber(activity.steps)
        if (score === null && steps === null) {
          blankActivity.push(date)
        }
      })
      logDebug("sync:activity-coverage", {
        rangeDays: rangeKeys.length,
        missing: missingActivity.length,
        blank: blankActivity.length,
      })
      if (missingActivity.length > 0) {
        logDebug("sync:activity-missing-dates", missingActivity.slice(0, 20))
      }
      if (blankActivity.length > 0) {
        logDebug("sync:activity-blank-dates", blankActivity.slice(0, 20))
      }
    } else if (rangeKeys.length > 120) {
      logDebug("sync:range-too-large", { rangeDays: rangeKeys.length })
    }
  }

  const dates = new Set<string>([
    ...readinessByDate.keys(),
    ...sleepByDate.keys(),
    ...activityByDate.keys(),
    ...sleepDetailByDate.keys(),
    ...napMinutesByDate.keys(),
  ])

  if (dates.size === 0) {
    await supabase
      .from("oura_tokens")
      .update({ last_sync_at: new Date().toISOString() })
      .eq("user_id", userId)
    return { updated: 0, inserted: 0, startDate, endDate }
  }

  const { data: existingEntries, error: existingError } = await supabase
    .from("daily_entries")
    .select("id, date, sleep_duration_source, sleep_duration_minutes, oura_nap_minutes")
    .eq("user_id", userId)
    .gte("date", startDate)
    .lte("date", endDate)

  if (existingError) {
    throw existingError
  }

  const existingByDate = new Map(
    (existingEntries ?? []).map((entry: any) => [
      entry.date as string,
      {
        id: entry.id as string,
        sleepDurationSource: entry.sleep_duration_source as "manual" | "oura" | null,
        sleepDurationMinutes:
          typeof entry.sleep_duration_minutes === "number" ? (entry.sleep_duration_minutes as number) : null,
        ouraNapMinutes: typeof entry.oura_nap_minutes === "number" ? (entry.oura_nap_minutes as number) : 0,
      },
    ])
  )

  let updated = 0
  let inserted = 0

  for (const date of Array.from(dates).sort()) {
    const readiness = readinessByDate.get(date)
    const sleep = sleepByDate.get(date)
    const sleepDetail = sleepDetailByDate.get(date)
    const activity = activityByDate.get(date)
    const napMinutes = napMinutesByDate.get(date) ?? 0

    const sleepMinutes =
      typeof sleepDetail?.total_sleep_duration === "number"
        ? Math.round(sleepDetail.total_sleep_duration / 60)
        : typeof sleep?.total_sleep_duration === "number"
          ? Math.round(sleep.total_sleep_duration / 60)
        : null

    const payload: Record<string, unknown> = {}
    if (readiness) {
      const score = coerceNumber(readiness.score)
      if (score !== null) {
        payload.oura_readiness = score
      }
    }
    if (sleep) {
      const score = coerceNumber(sleep.score)
      if (score !== null) {
        payload.oura_sleep_score = score
      }
    }
    if (sleepDetail || sleep) {
      if (typeof sleepMinutes === "number") {
        payload.oura_sleep_minutes = sleepMinutes
      }
      const sleepStartAt = sleepDetail?.bedtime_start ?? sleep?.bedtime_start ?? null
      const sleepEndAt = sleepDetail?.bedtime_end ?? sleep?.bedtime_end ?? null
      if (sleepStartAt) {
        payload.oura_sleep_start_at = sleepStartAt
      }
      if (sleepEndAt) {
        payload.oura_sleep_end_at = sleepEndAt
      }
    }
    payload.oura_nap_minutes = napMinutes
    if (activity) {
      const score = coerceNumber(activity.score)
      const steps = coerceNumber(activity.steps)
      if (score !== null) {
        payload.oura_activity_score = score
      }
      if (steps !== null) {
        payload.oura_steps = steps
      }
    }

    const updatedAt = pickLatest([readiness?.updated_at, sleep?.updated_at, activity?.updated_at, sleepDetail?.updated_at])
    if (updatedAt) {
      payload.oura_updated_at = updatedAt
    }

    const existing = existingByDate.get(date) ?? null
    const hasSleepData = Boolean(sleepDetail || sleep)
    const shouldUpdateSleep = shouldApplyOuraSleep({
      updateSleep,
      sleepMinutes,
      hasSleepData,
      existingSleepDurationSource: existing?.sleepDurationSource,
    })

    if (shouldUpdateSleep) {
      payload.sleep_duration_minutes = sleepMinutes
      payload.sleep_duration_source = "oura"
    }

    const baseSleepMinutes =
      shouldUpdateSleep && typeof sleepMinutes === "number"
        ? sleepMinutes
        : existing?.sleepDurationMinutes ?? null

    payload.sleep_total_minutes =
      typeof baseSleepMinutes === "number"
        ? baseSleepMinutes + napMinutes
        : napMinutes > 0
          ? napMinutes
          : null

    if (existing?.id) {
      const { error } = await supabase
        .from("daily_entries")
        .update(payload)
        .eq("id", existing.id)
        .eq("user_id", userId)

      if (error) {
        throw error
      }
      updated += 1
    } else {
      const { error } = await supabase.from("daily_entries").insert({
        user_id: userId,
        date,
        ...payload,
      })
      if (error) {
        if (error.code === "23505") {
          const { error: updateError } = await supabase
            .from("daily_entries")
            .update(payload)
            .eq("user_id", userId)
            .eq("date", date)

          if (updateError) {
            throw updateError
          }
        } else {
          throw error
        }
      } else {
        inserted += 1
      }
    }
  }

  await supabase
    .from("oura_tokens")
    .update({ last_sync_at: new Date().toISOString() })
    .eq("user_id", userId)

  return { updated, inserted, startDate, endDate }
}
