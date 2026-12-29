"use server"

import { createClient } from '@/lib/supabase-server'
import { revalidatePath } from 'next/cache'
import { formatDateForDB } from '@/lib/calendar-utils'
import type { SupplementData } from '@/lib/daily-settings'
import type { DailyBodyStateEntry } from '@/lib/daily-reflection'
import type { WeedUsageValue } from '@/lib/weed'

const hasMissingColumnError = (error: unknown) => {
  if (!error || typeof error !== "object") return false
  const code = "code" in error ? String((error as { code?: unknown }).code ?? "") : ""
  const message = "message" in error ? String((error as { message?: unknown }).message ?? "") : ""
  return code === "42703" || message.toLowerCase().includes("column")
}

const stripMindBodyColumns = <T extends Record<string, unknown>>(value: T) => {
  const next = { ...value }
  delete next.mind_headline_word
  delete next.mind_descriptors
  delete next.mind_tone_score
  delete next.mind_note
  delete next.body_state
  return next
}

export interface DailyEntryFormData {
  morningWeight: string
  proteinGrams: string
  caloriesIn: string
  caloriesOut: string
  socialMediaUsage: string
  appetiteLevel: string
  energyRating?: number | null
  stressRating?: number | null
  focusRating?: number | null
  productivityRating?: number | null
  sleepHours: string
  sleepMinutes: string
  sleepSource?: "manual" | "oura" | null
  ouraNapMinutes?: number | null
  sleepTotalMinutes?: number | null
  supplements: { [key: string]: SupplementData }
  mindHeadlineWord?: string | null
  mindDescriptors?: string[]
  mindToneScore?: number | null
  mindNote?: string | null
  primaryMoodTag?: string | null
  moodModifiers?: string[]
  moodIntensity?: number | null
  moodTags: string[]
  bodyState?: DailyBodyStateEntry[]
  symptoms: Array<{
    id: string
    severity?: "low" | "medium" | "high" | "light" | "moderate" | "extreme" | "throw_up"
    trigger?: string | null
    timing?: string | null
    note?: string | null
  }>
  events: Array<{ 
    id: string
    gymId?: string | null
    drilldown?: {
      type:
        | "usage"
        | "weed_usage"
        | "intensity"
        | "workout_type"
        | "libido"
        | "workout_quality"
        | "distance"
        | "duration"
        | "flight"
        | "road_trip"
        | "lodging"
        | "swim"
        | "sauna"
      value:
        | "low"
        | "medium"
        | "high"
        | "wake_and_bake"
        | "upper"
        | "lower"
        | "good"
        | "mid"
        | "bad"
        | "0_1"
        | "1_2"
        | "2_5"
        | "5_plus"
        | { minutes: number | null }
        | { legs: Array<{ from: string | null; to: string | null }> }
        | { start: string | null; end: string | null; stops: Array<string | null>; durationHours?: number | null }
        | { placeId: string | null; startDate?: string | null; endDate?: string | null }
        | { intensity: "low" | "medium" | "high" | null; laps?: number | null }
        | { intensity: "low" | "medium" | "high" | null; durationMinutes?: number | null }
        | WeedUsageValue
    }
  }>
  thoughts: string[]
  thoughtPriorities?: string[]
}

// Get today's date in YYYY-MM-DD format (user's local timezone)
function getTodayDateString(): string {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// Get or create today's entry
export async function getOrCreateTodayEntry() {
  const supabase = await createClient()
  const today = getTodayDateString()

  // Get current user
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error('Not authenticated')
  }

  // Try to get today's entry
  const { data: existingEntry, error: fetchError } = await supabase
    .from('daily_entries')
    .select('*')
    .eq('user_id', user.id)
    .eq('date', today)
    .single()

  if (fetchError && fetchError.code !== "PGRST116") {
    throw fetchError
  }

  // If entry exists, return it
  if (existingEntry) {
    return existingEntry
  }

  // If not found, create a new entry (ignore duplicates to avoid race errors)
  const { data: upserted, error: upsertError } = await supabase
    .from('daily_entries')
    .upsert(
      {
        user_id: user.id,
        date: today,
      },
      { onConflict: 'user_id,date', ignoreDuplicates: true }
    )
    .select()

  if (upsertError) {
    throw upsertError
  }

  if (upserted && upserted.length > 0) {
    return upserted[0]
  }

  const { data: fallbackEntry, error: fallbackError } = await supabase
    .from('daily_entries')
    .select('*')
    .eq('user_id', user.id)
    .eq('date', today)
    .single()

  if (fallbackError) {
    throw fallbackError
  }

  return fallbackEntry
}

// Update entry for a specific date
export async function updateEntryByDate(dateString: string, data: Partial<DailyEntryFormData>) {
  const supabase = await createClient()

  // Get current user
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error('Not authenticated')
  }

  // Prepare the update object
  const updateData: any = {}

  if (data.morningWeight !== undefined) {
    updateData.morning_weight_lbs = data.morningWeight ? parseFloat(data.morningWeight) : null
  }
  if (data.proteinGrams !== undefined) {
    updateData.protein_grams = data.proteinGrams ? parseInt(data.proteinGrams) : null
  }
  if (data.caloriesIn !== undefined) {
    updateData.calories_in = data.caloriesIn ? parseInt(data.caloriesIn) : null
  }
  if (data.caloriesOut !== undefined) {
    updateData.calories_out = data.caloriesOut ? parseInt(data.caloriesOut) : null
  }
  if (data.socialMediaUsage !== undefined) {
    const parsed = data.socialMediaUsage === "" ? null : Number(data.socialMediaUsage)
    updateData.social_media_usage = Number.isFinite(parsed) ? parsed : null
  }
  if (data.appetiteLevel !== undefined) {
    const parsed = data.appetiteLevel === "" ? null : Number(data.appetiteLevel)
    updateData.appetite_level = Number.isFinite(parsed) ? parsed : null
  }
  if (data.energyRating !== undefined) {
    updateData.energy_rating = typeof data.energyRating === "number" ? data.energyRating : null
  }
  if (data.stressRating !== undefined) {
    updateData.stress_rating = typeof data.stressRating === "number" ? data.stressRating : null
  }
  if (data.focusRating !== undefined) {
    updateData.focus_rating = typeof data.focusRating === "number" ? data.focusRating : null
  }
  if (data.productivityRating !== undefined) {
    updateData.productivity_rating =
      typeof data.productivityRating === "number" ? data.productivityRating : null
  }
  if (data.sleepHours !== undefined || data.sleepMinutes !== undefined) {
    // Convert hours and minutes to total minutes
    const hours = data.sleepHours ? parseInt(data.sleepHours) || 0 : 0
    const minutes = data.sleepMinutes ? parseInt(data.sleepMinutes) || 0 : 0
    const totalMinutes = hours * 60 + minutes
    const napMinutes =
      typeof data.ouraNapMinutes === "number" && data.ouraNapMinutes > 0
        ? Math.round(data.ouraNapMinutes)
        : 0
    updateData.sleep_duration_minutes = totalMinutes > 0 ? totalMinutes : null
    updateData.sleep_total_minutes = totalMinutes > 0 || napMinutes > 0 ? totalMinutes + napMinutes : null
    if (data.sleepSource !== undefined) {
      updateData.sleep_duration_source = data.sleepSource
    } else {
      updateData.sleep_duration_source = totalMinutes > 0 ? "manual" : null
    }
  }
  if (data.ouraNapMinutes !== undefined) {
    const napMinutes =
      typeof data.ouraNapMinutes === "number" && data.ouraNapMinutes > 0
        ? Math.round(data.ouraNapMinutes)
        : 0
    updateData.oura_nap_minutes = napMinutes
    if (data.sleepTotalMinutes !== undefined) {
      updateData.sleep_total_minutes =
        typeof data.sleepTotalMinutes === "number" && data.sleepTotalMinutes >= 0
          ? Math.round(data.sleepTotalMinutes)
          : null
    }
  }
  if (data.mindHeadlineWord !== undefined) {
    updateData.mind_headline_word = data.mindHeadlineWord ? data.mindHeadlineWord.trim() : null
  }
  if (data.mindDescriptors !== undefined) {
    const normalized = data.mindDescriptors
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean)
    updateData.mind_descriptors = normalized.length > 0 ? normalized : null
  }
  if (data.mindToneScore !== undefined) {
    updateData.mind_tone_score =
      typeof data.mindToneScore === "number" && Number.isFinite(data.mindToneScore)
        ? Math.round(data.mindToneScore)
        : null
  }
  if (data.mindNote !== undefined) {
    updateData.mind_note = data.mindNote ? data.mindNote.trim() : null
  }
  if (data.moodTags !== undefined) {
    updateData.mood_tags = data.moodTags.length > 0 ? data.moodTags : null
  }
  if (data.primaryMoodTag !== undefined) {
    updateData.primary_mood_tag = data.primaryMoodTag ? data.primaryMoodTag : null
  }
  if (data.moodModifiers !== undefined) {
    updateData.mood_modifiers = data.moodModifiers.length > 0 ? data.moodModifiers : []
  }
  if (data.moodIntensity !== undefined) {
    updateData.mood_intensity = typeof data.moodIntensity === "number" ? data.moodIntensity : null
  }
  if (data.bodyState !== undefined) {
    updateData.body_state = data.bodyState.length > 0 ? data.bodyState : null
  }
  if (data.symptoms !== undefined) {
    updateData.symptoms = data.symptoms.length > 0 ? data.symptoms : null
  }
  if (data.events !== undefined) {
    updateData.events = data.events.length > 0 ? data.events : null
  }
  if (data.thoughts !== undefined) {
    updateData.thoughts = data.thoughts.length > 0 ? data.thoughts : null
  }
  if (data.thoughtPriorities !== undefined) {
    const normalized = data.thoughtPriorities
      .filter((thought) => typeof thought === "string" && thought.trim().length > 0)
      .slice(0, 3)
    updateData.thought_priorities = normalized.length > 0 ? normalized : null
  }

  // Update the entry (no .select() to save bandwidth - we don't need the response)
  let { error } = await supabase
    .from('daily_entries')
    .update(updateData)
    .eq('user_id', user.id)
    .eq('date', dateString)

  if (error && hasMissingColumnError(error)) {
    const fallbackData = stripMindBodyColumns(updateData)
    const fallbackResult = await supabase
      .from('daily_entries')
      .update(fallbackData)
      .eq('user_id', user.id)
      .eq('date', dateString)
    error = fallbackResult.error
  }

  if (error) {
    throw error
  }

  revalidatePath('/daily')
  return { success: true }
}

// Update today's entry (convenience function)
export async function updateTodayEntry(data: Partial<DailyEntryFormData>) {
  const today = getTodayDateString()
  return updateEntryByDate(today, data)
}

// Get or create entry for a specific date
export async function getOrCreateEntryByDate(dateString: string) {
  const supabase = await createClient()

  // Get current user
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error('Not authenticated')
  }

  // Try to get entry for date
  const { data: existingEntry, error: fetchError } = await supabase
    .from('daily_entries')
    .select('*')
    .eq('user_id', user.id)
    .eq('date', dateString)
    .single()

  if (fetchError && fetchError.code !== "PGRST116") {
    throw fetchError
  }

  // If entry exists, return it
  if (existingEntry) {
    return existingEntry
  }

  // If not found, create a new entry (ignore duplicates to avoid race errors)
  const { data: upserted, error: upsertError } = await supabase
    .from('daily_entries')
    .upsert(
      {
        user_id: user.id,
        date: dateString,
      },
      { onConflict: 'user_id,date', ignoreDuplicates: true }
    )
    .select()

  if (upsertError) {
    throw upsertError
  }

  if (upserted && upserted.length > 0) {
    return upserted[0]
  }

  const { data: fallbackEntry, error: fallbackError } = await supabase
    .from('daily_entries')
    .select('*')
    .eq('user_id', user.id)
    .eq('date', dateString)
    .single()

  if (fallbackError) {
    throw fallbackError
  }

  return fallbackEntry
}

// Get entries for a date range (for calendar)
export async function getEntriesForDateRange(startDate: string, endDate: string) {
  const supabase = await createClient()

  // Get current user
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error('Not authenticated')
  }

  const { data: entries, error } = await supabase
    .from('daily_entries')
    .select('*')
    .eq('user_id', user.id)
    .gte('date', startDate)
    .lte('date', endDate)
    .order('date', { ascending: true })

  if (error) {
    throw error
  }

  return entries || []
}

export interface DailyEntryEventSnapshot {
  date: string
  events: DailyEntryFormData["events"] | null
}

export async function getEntryEventSnapshots(
  startDate: string,
  endDate: string
): Promise<DailyEntryEventSnapshot[]> {
  const supabase = await createClient()

  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { data, error } = await supabase
    .from("daily_entries")
    .select("date, events")
    .eq("user_id", user.id)
    .gte("date", startDate)
    .lte("date", endDate)
    .order("date", { ascending: true })

  if (error) {
    throw error
  }

  return (data as DailyEntryEventSnapshot[]) || []
}

// Get the first entry date (earliest date in database)
export async function getFirstEntryDate(): Promise<string | null> {
  const supabase = await createClient()

  // Get current user
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error('Not authenticated')
  }

  const { data: entries, error } = await supabase
    .from('daily_entries')
    .select('date')
    .eq('user_id', user.id)
    .order('date', { ascending: true })
    .limit(1)

  if (error) {
    throw error
  }

  return entries && entries.length > 0 ? entries[0].date : null
}

export async function applyEventToDateRange(
  startDate: string,
  endDate: string,
  event: DailyEntryFormData["events"][number],
  previousRange?: { startDate: string; endDate: string }
) {
  if (!startDate || !endDate) {
    throw new Error("Start and end dates are required")
  }

  const start = new Date(`${startDate}T00:00:00`)
  const end = new Date(`${endDate}T00:00:00`)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new Error("Invalid date range")
  }

  const normalizedStart = start <= end ? start : end
  const normalizedEnd = start <= end ? end : start
  let from = normalizedStart
  let to = normalizedEnd

  let previousStart: Date | null = null
  let previousEnd: Date | null = null
  if (previousRange?.startDate && previousRange?.endDate) {
    const prevStart = new Date(`${previousRange.startDate}T00:00:00`)
    const prevEnd = new Date(`${previousRange.endDate}T00:00:00`)
    if (!Number.isNaN(prevStart.getTime()) && !Number.isNaN(prevEnd.getTime())) {
      previousStart = prevStart <= prevEnd ? prevStart : prevEnd
      previousEnd = prevStart <= prevEnd ? prevEnd : prevStart
      if (previousStart < from) from = previousStart
      if (previousEnd > to) to = previousEnd
    }
  }

  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { data: entries, error } = await supabase
    .from("daily_entries")
    .select("id, date, events")
    .eq("user_id", user.id)
    .gte("date", formatDateForDB(from))
    .lte("date", formatDateForDB(to))

  if (error) {
    throw error
  }

  const entryMap = new Map<string, { id: string; events: any[] | null }>()
  ;(entries ?? []).forEach((entry: any) => {
    entryMap.set(entry.date, { id: entry.id, events: entry.events ?? null })
  })

  const isWithinRange = (target: Date, rangeStart: Date, rangeEnd: Date) => {
    return target >= rangeStart && target <= rangeEnd
  }

  const date = new Date(from)
  while (date <= to) {
    const dateString = formatDateForDB(date)
    const existing = entryMap.get(dateString)
    const existingEvents = (existing?.events ?? []) as DailyEntryFormData["events"]
    const inNewRange = isWithinRange(date, normalizedStart, normalizedEnd)
    const inPreviousRange = previousStart && previousEnd
      ? isWithinRange(date, previousStart, previousEnd)
      : false

    if (inNewRange) {
      const nextEvents = [
        ...existingEvents.filter((item) => item.id !== event.id),
        event,
      ]
      if (existing?.id) {
        const { error: updateError } = await supabase
          .from("daily_entries")
          .update({ events: nextEvents })
          .eq("id", existing.id)
          .eq("user_id", user.id)

        if (updateError) {
          throw updateError
        }
      } else {
        const { error: insertError } = await supabase
          .from("daily_entries")
          .insert({
            user_id: user.id,
            date: dateString,
            events: nextEvents,
          })

        if (insertError) {
          throw insertError
        }
      }
    } else if (inPreviousRange) {
      if (!existing?.id) {
        date.setDate(date.getDate() + 1)
        continue
      }
      const nextEvents = existingEvents.filter((item) => item.id !== event.id)
      const { error: updateError } = await supabase
        .from("daily_entries")
        .update({ events: nextEvents.length > 0 ? nextEvents : null })
        .eq("id", existing.id)
        .eq("user_id", user.id)

      if (updateError) {
        throw updateError
      }
    }

    date.setDate(date.getDate() + 1)
  }

  revalidatePath("/daily")
  return { success: true }
}

export async function clearEventFromDateRange(
  startDate: string,
  endDate: string,
  eventId: string
) {
  if (!startDate || !endDate) {
    throw new Error("Start and end dates are required")
  }

  const start = new Date(`${startDate}T00:00:00`)
  const end = new Date(`${endDate}T00:00:00`)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new Error("Invalid date range")
  }

  const normalizedStart = start <= end ? start : end
  const normalizedEnd = start <= end ? end : start

  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { data: entries, error } = await supabase
    .from("daily_entries")
    .select("id, date, events")
    .eq("user_id", user.id)
    .gte("date", formatDateForDB(normalizedStart))
    .lte("date", formatDateForDB(normalizedEnd))

  if (error) {
    throw error
  }

  for (const entry of entries ?? []) {
    const existingEvents = (entry.events ?? []) as DailyEntryFormData["events"]
    if (existingEvents.length === 0) continue
    const nextEvents = existingEvents.filter((item) => item.id !== eventId)
    if (nextEvents.length === existingEvents.length) continue

    const { error: updateError } = await supabase
      .from("daily_entries")
      .update({ events: nextEvents.length > 0 ? nextEvents : null })
      .eq("id", entry.id)
      .eq("user_id", user.id)

    if (updateError) {
      throw updateError
    }
  }

  revalidatePath("/daily")
  return { success: true }
}

// Wipe all data from an entry (sets all fields to null)
export async function wipeEntry(entryId: string) {
  const supabase = await createClient()

  // Get current user
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error('Not authenticated')
  }

  // Set all fields to null
  let { error } = await supabase
    .from('daily_entries')
    .update({
      morning_weight_lbs: null,
      oura_readiness: null,
      oura_sleep_score: null,
      oura_sleep_minutes: null,
      oura_activity_score: null,
      oura_steps: null,
      oura_sleep_start_at: null,
      oura_sleep_end_at: null,
      oura_updated_at: null,
      protein_grams: null,
      calories_in: null,
      calories_out: null,
      appetite_level: null,
      energy_rating: null,
      stress_rating: null,
      focus_rating: null,
      productivity_rating: null,
      sleep_duration_minutes: null,
      sleep_duration_source: null,
      oura_nap_minutes: 0,
      sleep_total_minutes: null,
      mind_headline_word: null,
      mind_descriptors: null,
      mind_tone_score: null,
      mind_note: null,
      primary_mood_tag: null,
      mood_modifiers: [],
      mood_intensity: null,
      body_state: null,
      symptoms: null,
      mood_tags: null,
      events: null,
      thoughts: null,
      thought_priorities: null,
      social_media_usage: null,
      last_edited_at: new Date().toISOString(),
    })
    .eq('id', entryId)
    .eq('user_id', user.id)

  if (error && hasMissingColumnError(error)) {
    const fallbackResult = await supabase
      .from('daily_entries')
      .update({
        morning_weight_lbs: null,
        oura_readiness: null,
        oura_sleep_score: null,
        oura_sleep_minutes: null,
        oura_activity_score: null,
        oura_steps: null,
        oura_sleep_start_at: null,
        oura_sleep_end_at: null,
        oura_updated_at: null,
        protein_grams: null,
        calories_in: null,
        calories_out: null,
        appetite_level: null,
        energy_rating: null,
        stress_rating: null,
        focus_rating: null,
        productivity_rating: null,
        sleep_duration_minutes: null,
        sleep_duration_source: null,
        oura_nap_minutes: 0,
        sleep_total_minutes: null,
        primary_mood_tag: null,
        mood_modifiers: [],
        mood_intensity: null,
        symptoms: null,
        mood_tags: null,
        events: null,
        thoughts: null,
        thought_priorities: null,
        social_media_usage: null,
        last_edited_at: new Date().toISOString(),
      })
      .eq('id', entryId)
      .eq('user_id', user.id)
    error = fallbackResult.error
  }

  if (error) {
    throw error
  }

  const { error: locationError } = await supabase
    .from("daily_entry_locations")
    .delete()
    .eq("entry_id", entryId)

  if (locationError) {
    throw locationError
  }

  const { error: supplementDeleteError } = await supabase
    .from("daily_entry_supplements")
    .delete()
    .eq("entry_id", entryId)

  if (supplementDeleteError) {
    throw supplementDeleteError
  }

  revalidatePath('/daily')
  return { success: true }
}
