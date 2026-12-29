"use server"

import { createClient } from "@/lib/supabase-server"

export interface DailyEntryLocationRow {
  place_id: string
}

export async function getDailyEntryLocations(entryId: string): Promise<DailyEntryLocationRow[]> {
  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { data, error } = await supabase
    .from("daily_entry_locations")
    .select("place_id")
    .eq("entry_id", entryId)

  if (error) {
    throw error
  }

  return (data as DailyEntryLocationRow[]) || []
}

export async function setDailyEntryLocations(entryId: string, placeIds: string[]) {
  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { error: deleteError } = await supabase
    .from("daily_entry_locations")
    .delete()
    .eq("entry_id", entryId)

  if (deleteError) {
    throw deleteError
  }

  if (placeIds.length === 0) {
    return { success: true }
  }

  const rows = placeIds.map((placeId) => ({
    entry_id: entryId,
    place_id: placeId,
  }))

  const { error: insertError } = await supabase
    .from("daily_entry_locations")
    .insert(rows)

  if (insertError) {
    throw insertError
  }

  return { success: true }
}

export async function addDailyEntryLocation(entryId: string, placeId: string) {
  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { data: existing, error: fetchError } = await supabase
    .from("daily_entry_locations")
    .select("id")
    .eq("entry_id", entryId)
    .eq("place_id", placeId)
    .single()

  if (fetchError && fetchError.code !== "PGRST116") {
    throw fetchError
  }

  if (existing?.id) {
    return { success: true }
  }

  const { error } = await supabase
    .from("daily_entry_locations")
    .insert({
      entry_id: entryId,
      place_id: placeId,
    })

  if (error) {
    throw error
  }

  return { success: true }
}

export async function removeDailyEntryLocation(entryId: string, placeId: string) {
  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { error } = await supabase
    .from("daily_entry_locations")
    .delete()
    .eq("entry_id", entryId)
    .eq("place_id", placeId)

  if (error) {
    throw error
  }

  return { success: true }
}
