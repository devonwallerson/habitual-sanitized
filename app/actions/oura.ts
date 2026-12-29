"use server"

import { createClient } from "@/lib/supabase-server"
import { formatDateForDB } from "@/lib/calendar-utils"
import { dateStringToDate } from "@/lib/date-utils"
import { syncOuraRange } from "@/lib/oura-sync"

const normalizeRange = (startDate: string, endDate: string) => {
  const start = dateStringToDate(startDate)
  const end = dateStringToDate(endDate)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new Error("Invalid date range.")
  }
  return start <= end
    ? { startDate: formatDateForDB(start), endDate: formatDateForDB(end) }
    : { startDate: formatDateForDB(end), endDate: formatDateForDB(start) }
}

export async function getOuraStatus() {
  const supabase = await createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { data, error } = await supabase
    .from("oura_tokens")
    .select("expires_at, last_sync_at, scope")
    .eq("user_id", user.id)
    .maybeSingle()

  if (error) {
    throw error
  }

  return {
    connected: Boolean(data),
    expiresAt: data?.expires_at ?? null,
    lastSyncAt: data?.last_sync_at ?? null,
    scope: data?.scope ?? null,
  }
}

export async function syncOuraForDate(dateString: string) {
  const supabase = await createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const parsed = dateStringToDate(dateString)
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Invalid date.")
  }
  const normalized = formatDateForDB(parsed)
  return syncOuraRange({
    supabase,
    userId: user.id,
    startDate: normalized,
    endDate: normalized,
    updateSleep: true,
  })
}

export async function syncOuraRangeForUser(startDate: string, endDate: string) {
  const supabase = await createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const normalized = normalizeRange(startDate, endDate)
  return syncOuraRange({
    supabase,
    userId: user.id,
    startDate: normalized.startDate,
    endDate: normalized.endDate,
    updateSleep: true,
  })
}

export async function disconnectOura() {
  const supabase = await createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { error } = await supabase.from("oura_tokens").delete().eq("user_id", user.id)
  if (error) {
    throw error
  }

  return { success: true }
}
