"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase-server"
import {
  DEFAULT_DAILY_SUPPLEMENT_DEFINITIONS,
  normalizeSupplementDefinitions,
  normalizeSupplementLogs,
  type DailySupplementDefinition,
  type SupplementData,
} from "@/lib/daily-settings"

type SupplementDefinitionRow = {
  supplement_key: string
  name: string
  tracking_mode: string
  default_slots: string[] | null
  unit: string | null
  active: boolean | null
  required: boolean | null
  sort_order: number | null
}

type SupplementLogRow = {
  supplement_key: string
  taken: boolean | null
  amount: number | string | null
  unit: string | null
  slots: Record<string, boolean> | null
  raw_data: Record<string, unknown> | null
}

const isMissingRelationOrColumn = (error: unknown) => {
  if (!error || typeof error !== "object") return false
  const code = "code" in error ? String((error as { code?: unknown }).code ?? "") : ""
  return code === "42P01" || code === "42703" || code === "PGRST205"
}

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

const definitionToRow = (userId: string, definition: DailySupplementDefinition) => ({
  user_id: userId,
  supplement_key: definition.id,
  name: definition.name,
  tracking_mode: definition.trackingMode,
  default_slots: definition.defaultSlots,
  unit: definition.unit,
  active: definition.active,
  required: definition.required,
  sort_order: definition.sortOrder,
})

const rowToDefinition = (row: SupplementDefinitionRow, index: number): DailySupplementDefinition => ({
  id: row.supplement_key,
  name: row.name,
  trackingMode:
    row.tracking_mode === "scheduled" || row.tracking_mode === "dose" ? row.tracking_mode : "toggle",
  defaultSlots: Array.isArray(row.default_slots) && row.default_slots.length > 0
    ? (row.default_slots.filter((slot): slot is "am" | "pm" | "as_needed" =>
        slot === "am" || slot === "pm" || slot === "as_needed"
      ))
    : ["am"],
  unit: row.unit ?? null,
  active: row.active !== false,
  required: row.required === true,
  sortOrder: typeof row.sort_order === "number" ? row.sort_order : index,
  aliases: [],
})

const toNumberOrNull = (value: number | string | null | undefined) => {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

const buildLogRow = (entryId: string, supplementKey: string, data: SupplementData) => ({
  entry_id: entryId,
  supplement_key: supplementKey,
  taken: data.taken === true,
  amount: typeof data.amount === "number" ? data.amount : typeof data.grams === "number" ? data.grams : null,
  unit: data.unit ?? null,
  slots: data.slots ?? null,
  raw_data: data as unknown as Record<string, unknown>,
})

const hydrateLogsFromRows = (rows: SupplementLogRow[]) =>
  rows.reduce<Record<string, SupplementData>>((acc, row) => {
    const raw = row.raw_data ?? {}
    acc[row.supplement_key] = {
      ...((raw as unknown) as Partial<SupplementData>),
      taken: row.taken === true,
      amount: toNumberOrNull(row.amount),
      unit: row.unit ?? (typeof raw.unit === "string" ? raw.unit : null),
      slots: row.slots ?? (raw.slots as Record<string, boolean> | undefined),
    }
    return acc
  }, {})

const ensureSupplementSeedData = async (
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  definitions: DailySupplementDefinition[]
) => {
  const rows = definitions.map((definition) => definitionToRow(userId, definition))
  const { error } = await supabase
    .from("daily_supplement_definitions")
    .upsert(rows, { onConflict: "user_id,supplement_key" })
  if (error && !isMissingRelationOrColumn(error)) {
    throw error
  }
}

async function getOrCreateEntryIdForDate(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  dateString: string
) {
  const { data: existing, error: fetchError } = await supabase
    .from("daily_entries")
    .select("id")
    .eq("user_id", userId)
    .eq("date", dateString)
    .single()

  if (!fetchError && existing?.id) return existing.id as string
  if (fetchError && fetchError.code !== "PGRST116") throw fetchError

  const { data: inserted, error: insertError } = await supabase
    .from("daily_entries")
    .upsert(
      {
        user_id: userId,
        date: dateString,
      },
      { onConflict: "user_id,date", ignoreDuplicates: true }
    )
    .select("id")
    .single()

  if (!insertError && inserted?.id) return inserted.id as string
  if (insertError && insertError.code !== "PGRST116") throw insertError

  const { data: fallback, error: fallbackError } = await supabase
    .from("daily_entries")
    .select("id")
    .eq("user_id", userId)
    .eq("date", dateString)
    .single()

  if (fallbackError) throw fallbackError
  return fallback.id as string
}

export async function listDailySupplementDefinitions(): Promise<DailySupplementDefinition[]> {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("daily_supplement_definitions")
    .select("supplement_key, name, tracking_mode, default_slots, unit, active, required, sort_order")
    .eq("user_id", user.id)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true })

  if (error) {
    if (isMissingRelationOrColumn(error)) {
      throw new Error("Supplement tables are missing. Run the Daily supplements SQL pack first.")
    }
    throw error
  }

  const rows = (data ?? []) as SupplementDefinitionRow[]
  if (rows.length === 0) {
    const seededDefinitions = normalizeSupplementDefinitions(DEFAULT_DAILY_SUPPLEMENT_DEFINITIONS)
    await ensureSupplementSeedData(supabase, user.id, seededDefinitions)
    return seededDefinitions
  }

  return normalizeSupplementDefinitions(rows.map(rowToDefinition))
}

export async function replaceDailySupplementDefinitions(
  definitions: DailySupplementDefinition[]
): Promise<DailySupplementDefinition[]> {
  const { supabase, user } = await requireUser()
  const normalized = normalizeSupplementDefinitions(definitions)
  const rows = normalized.map((definition) => definitionToRow(user.id, definition))
  const { error } = await supabase
    .from("daily_supplement_definitions")
    .upsert(rows, { onConflict: "user_id,supplement_key" })

  if (error) {
    if (isMissingRelationOrColumn(error)) {
      throw new Error("Supplement tables are missing. Run the Daily supplements SQL pack first.")
    }
    throw error
  }

  revalidatePath("/settings")
  revalidatePath("/daily")
  return normalized
}

export async function getDailySupplementLogsByDate(dateString: string): Promise<Record<string, SupplementData>> {
  const { supabase, user } = await requireUser()
  const entryId = await getOrCreateEntryIdForDate(supabase, user.id, dateString)
  const { data, error } = await supabase
    .from("daily_entry_supplements")
    .select("supplement_key, taken, amount, unit, slots, raw_data")
    .eq("entry_id", entryId)

  if (error) {
    if (isMissingRelationOrColumn(error)) {
      throw new Error("Supplement tables are missing. Run the Daily supplements SQL pack first.")
    }
    throw error
  }

  const rows = (data ?? []) as SupplementLogRow[]
  return rows.length > 0 ? hydrateLogsFromRows(rows) : {}
}

export async function saveDailySupplementLogsByDate(
  dateString: string,
  logs: Record<string, SupplementData>
) {
  const { supabase, user } = await requireUser()
  const entryId = await getOrCreateEntryIdForDate(supabase, user.id, dateString)
  const normalized = normalizeSupplementLogs(logs)
  const keys = Object.keys(normalized)
  const { data: existingRows, error: existingError } = await supabase
    .from("daily_entry_supplements")
    .select("supplement_key")
    .eq("entry_id", entryId)

  if (existingError && !isMissingRelationOrColumn(existingError)) {
    throw existingError
  }

  const existingKeys = Array.isArray(existingRows)
    ? existingRows
        .map((row) => (typeof row.supplement_key === "string" ? row.supplement_key : null))
        .filter((value): value is string => Boolean(value))
    : []
  const keysToDelete = existingKeys.filter((key) => !keys.includes(key))

  if (keysToDelete.length > 0) {
    const { error: deleteError } = await supabase
      .from("daily_entry_supplements")
      .delete()
      .eq("entry_id", entryId)
      .in("supplement_key", keysToDelete)

    if (deleteError && !isMissingRelationOrColumn(deleteError)) {
      throw deleteError
    }
  }

  if (keys.length > 0) {
    const rows = keys.map((key) => buildLogRow(entryId, key, normalized[key]))
    const { error } = await supabase
      .from("daily_entry_supplements")
      .upsert(rows, { onConflict: "entry_id,supplement_key" })

    if (error) {
      if (isMissingRelationOrColumn(error)) {
        throw new Error("Supplement tables are missing. Run the Daily supplements SQL pack first.")
      }
      throw error
    }
  }

  revalidatePath("/daily")
  revalidatePath("/data")
  return { success: true }
}
