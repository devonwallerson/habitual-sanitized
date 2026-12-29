"use server"

import { createClient } from "@/lib/supabase-server"

export interface LocationTagRow {
  place_id: string
  date: string
}

export async function getAllLocationTags(): Promise<LocationTagRow[]> {
  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { data, error } = await supabase
    .from("daily_entry_locations")
    .select("place_id, daily_entries!inner(date, user_id)")
    .eq("daily_entries.user_id", user.id)

  if (error) {
    throw error
  }

  return (data || []).map((row: any) => ({
    place_id: row.place_id as string,
    date: row.daily_entries?.date as string,
  }))
}

export async function getLocationTagsForRange(startDate: string, endDate: string): Promise<LocationTagRow[]> {
  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { data, error } = await supabase
    .from("daily_entry_locations")
    .select("place_id, daily_entries!inner(date, user_id)")
    .eq("daily_entries.user_id", user.id)
    .gte("daily_entries.date", startDate)
    .lte("daily_entries.date", endDate)

  if (error) {
    throw error
  }

  return (data || []).map((row: any) => ({
    place_id: row.place_id as string,
    date: row.daily_entries?.date as string,
  }))
}
