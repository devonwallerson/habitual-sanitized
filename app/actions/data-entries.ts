"use server"

import { createClient } from "@/lib/supabase-server"
import { normalizeSupplementLogs, type SupplementData } from "@/lib/daily-settings"
import type { DailyBodyStateEntry } from "@/lib/daily-reflection"

export interface DataEntryRow {
  id?: string
  date: string
  morning_weight_lbs: number | null
  oura_readiness: number | null
  oura_sleep_score: number | null
  oura_sleep_minutes: number | null
  oura_activity_score: number | null
  oura_steps: number | null
  oura_sleep_start_at: string | null
  oura_sleep_end_at: string | null
  oura_updated_at: string | null
  protein_grams: number | null
  calories_in: number | null
  calories_out: number | null
  sleep_duration_minutes: number | null
  sleep_duration_source: "manual" | "oura" | null
  oura_nap_minutes: number | null
  sleep_total_minutes: number | null
  social_media_usage: number | null
  appetite_level: number | null
  energy_rating: number | null
  stress_rating: number | null
  focus_rating: number | null
  productivity_rating: number | null
  supplements: Record<string, SupplementData> | null
  mind_headline_word?: string | null
  mind_descriptors?: string[] | null
  mind_tone_score?: number | null
  mind_note?: string | null
  primary_mood_tag: string | null
  mood_modifiers: string[] | null
  mood_intensity: number | null
  mood_tags: string[] | null
  body_state?: DailyBodyStateEntry[] | null
  symptoms: Array<{ id: string; severity?: string; trigger?: string | null; timing?: string | null; note?: string | null }> | null
  events: Array<{
    id: string
    gymId?: string | null
    drilldown?: {
      type: string
      value:
        | string
        | { legs?: Array<{ from: string | null; to: string | null }> }
        | { start?: string | null; end?: string | null; stops?: Array<string | null>; durationHours?: number | null }
        | { intensity?: "low" | "medium" | "high" | null; durationMinutes?: number | null }
    }
  }> | null
  thoughts: string[] | null
  thought_priorities: string[] | null
}

export async function getEntriesForRange(startDate: string, endDate: string): Promise<DataEntryRow[]> {
  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const baseSelect = [
    "id",
    "date",
    "morning_weight_lbs",
    "oura_readiness",
    "oura_sleep_score",
    "oura_sleep_minutes",
    "oura_activity_score",
    "oura_steps",
    "oura_sleep_start_at",
    "oura_sleep_end_at",
    "oura_updated_at",
    "protein_grams",
    "calories_in",
    "calories_out",
    "sleep_duration_minutes",
    "sleep_duration_source",
    "oura_nap_minutes",
    "sleep_total_minutes",
    "social_media_usage",
    "appetite_level",
    "energy_rating",
    "stress_rating",
    "focus_rating",
    "productivity_rating",
    "primary_mood_tag",
    "mood_modifiers",
    "mood_intensity",
    "mood_tags",
    "symptoms",
    "events",
    "thoughts",
    "thought_priorities",
  ]
  const extendedSelect = [
    ...baseSelect.slice(0, 25),
    "mind_headline_word",
    "mind_descriptors",
    "mind_tone_score",
    "mind_note",
    ...baseSelect.slice(25),
    "body_state",
  ]
  const runQuery = async (selectColumns: string[]) =>
    supabase
      .from("daily_entries")
      .select(selectColumns.join(","))
      .eq("user_id", user.id)
      .gte("date", startDate)
      .lte("date", endDate)
      .order("date", { ascending: true })

  const initialResult = await runQuery(extendedSelect)
  let data = (initialResult.data ?? null) as unknown as DataEntryRow[] | null
  let error = initialResult.error

  if (error && (String((error as { code?: unknown }).code ?? "") === "42703" || String((error as { message?: unknown }).message ?? "").toLowerCase().includes("column"))) {
    const fallback = await runQuery(baseSelect)
    data = ((fallback.data ?? []) as unknown as DataEntryRow[]).map((entry) => ({
      ...(entry as DataEntryRow),
      supplements: null,
      mind_headline_word: null,
      mind_descriptors: null,
      mind_tone_score: null,
      mind_note: null,
      body_state: null,
    }))
    error = fallback.error
  }

  if (error) {
    throw error
  }

  const entries = (data ?? []) as DataEntryRow[]
  const entryIds = entries
    .map((entry) => (typeof entry.id === "string" ? entry.id : null))
    .filter((value): value is string => Boolean(value))

  if (entryIds.length === 0) {
    return entries
  }

  const { data: supplementRows, error: supplementError } = await supabase
    .from("daily_entry_supplements")
    .select("entry_id, supplement_key, taken, amount, unit, slots, raw_data")
    .in("entry_id", entryIds)

  if (supplementError) {
    if (
      typeof supplementError === "object" &&
      supplementError &&
      "code" in supplementError &&
      (String((supplementError as { code?: unknown }).code ?? "") === "42P01" ||
        String((supplementError as { code?: unknown }).code ?? "") === "42703" ||
        String((supplementError as { code?: unknown }).code ?? "") === "PGRST205")
    ) {
      return entries
    }
    throw supplementError
  }

  const supplementsByEntryId = new Map<string, Record<string, SupplementData>>()
  ;(
    (supplementRows ?? []) as Array<{
      entry_id: string
      supplement_key: string
      taken: boolean | null
      amount: number | string | null
      unit: string | null
      slots: Record<string, boolean> | null
      raw_data: Record<string, unknown> | null
    }>
  ).forEach((row) => {
    const current = supplementsByEntryId.get(row.entry_id) ?? {}
    const normalized = normalizeSupplementLogs({
      [row.supplement_key]: {
        ...(row.raw_data ?? {}),
        taken: row.taken === true,
        amount:
          typeof row.amount === "number"
            ? row.amount
            : typeof row.amount === "string" && row.amount.trim()
              ? Number(row.amount)
              : null,
        unit: row.unit,
        slots: row.slots,
      },
    })
    supplementsByEntryId.set(row.entry_id, { ...current, ...normalized })
  })

  return entries.map((entry) =>
    entry.id
      ? { ...entry, supplements: supplementsByEntryId.get(entry.id) ?? null }
      : { ...entry, supplements: null }
  )
}
