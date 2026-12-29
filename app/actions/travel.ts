"use server"

import { createClient } from "@/lib/supabase-server"
import { loadServerConfig } from "@/lib/config/server"
import type {
  TravelTrip,
  TravelTripCarLink,
  TravelTripEvent,
  TravelTripLocation,
  TravelTripType,
} from "@/lib/travel"


export interface TravelTripRow {
  id: string
  name: string
  start_date: string
  end_date: string
  trip_type: TravelTripType | null
  rating: number | null
  notes: string | null
  created_at: string
  updated_at: string
}

export interface TravelTripLocationRow {
  id: string
  trip_id: string
  place_id: string | null
  role: string | null
  notes: string | null
  created_at: string
}

export interface TravelTripEventRow {
  id: string
  trip_id: string
  event_id: string
  event_date: string | null
  drilldown: Record<string, unknown> | null
  created_at: string
}

export interface TravelTripCarLinkRow {
  id: string
  trip_id: string
  car_id: string
  created_at: string
}

export interface TravelEventSummary {
  eventId: string
  drilldown: Record<string, unknown> | null
}

export interface TravelTripInput {
  name: string
  startDate: string
  endDate: string
  tripType?: TravelTripType | null
  rating?: number | null
  notes?: string | null
}

const TRAVEL_EVENT_IDS = new Set(loadServerConfig().events.filter((event) => event.category === "travel").map((event) => event.id))

const mapTripRow = (row: TravelTripRow): TravelTrip => ({
  id: row.id,
  name: row.name,
  startDate: row.start_date,
  endDate: row.end_date,
  tripType: row.trip_type ?? null,
  rating: row.rating ?? null,
  notes: row.notes ?? null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const mapLocationRow = (row: TravelTripLocationRow): TravelTripLocation => ({
  id: row.id,
  tripId: row.trip_id,
  placeId: row.place_id,
  role: row.role ?? null,
  notes: row.notes ?? null,
  createdAt: row.created_at,
})

const mapEventRow = (row: TravelTripEventRow): TravelTripEvent => ({
  id: row.id,
  tripId: row.trip_id,
  eventId: row.event_id,
  eventDate: row.event_date,
  drilldown: row.drilldown ?? null,
  createdAt: row.created_at,
})

const mapCarLinkRow = (row: TravelTripCarLinkRow): TravelTripCarLink => ({
  id: row.id,
  tripId: row.trip_id,
  carId: row.car_id,
  createdAt: row.created_at,
})

const normalizeRange = (startDate: string, endDate: string) => {
  if (!startDate || !endDate) return { startDate, endDate }
  const start = new Date(`${startDate}T00:00:00`)
  const end = new Date(`${endDate}T00:00:00`)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return { startDate, endDate }
  }
  return start <= end ? { startDate, endDate } : { startDate: endDate, endDate: startDate }
}

const isLodgingCoveringDate = (
  drilldown: Record<string, unknown> | null,
  dateString: string
) => {
  if (!drilldown || drilldown.type !== "lodging") return false
  const value =
    typeof drilldown.value === "object" && drilldown.value !== null
      ? (drilldown.value as Record<string, unknown>)
      : null
  const startDate = typeof value?.startDate === "string" ? value.startDate : null
  const endDate = typeof value?.endDate === "string" ? value.endDate : null
  if (!startDate || !endDate) return false
  return dateString >= startDate && dateString <= endDate
}

async function requireUser(context = "travel") {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) {
    throw new Error("Not authenticated")
  }
  return { supabase, user }
}

export async function getTravelTrips(): Promise<TravelTrip[]> {
  const { supabase, user } = await requireUser("getTravelTrips")
  const { data, error } = await supabase
    .from("travel_trips")
    .select("id, name, start_date, end_date, trip_type, rating, notes, created_at, updated_at")
    .eq("user_id", user.id)
    .order("start_date", { ascending: false })

  if (error) {
    throw error
  }

  return ((data as TravelTripRow[]) || []).map(mapTripRow)
}

export async function getTravelTripById(id: string): Promise<TravelTrip | null> {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("travel_trips")
    .select("id, name, start_date, end_date, trip_type, rating, notes, created_at, updated_at")
    .eq("user_id", user.id)
    .eq("id", id)
    .single()

  if (error && error.code !== "PGRST116") {
    throw error
  }

  return data ? mapTripRow(data as TravelTripRow) : null
}

export async function createTravelTrip(input: TravelTripInput): Promise<TravelTrip> {
  const { supabase, user } = await requireUser()
  const normalized = normalizeRange(input.startDate, input.endDate)
  const payload = {
    user_id: user.id,
    name: input.name.trim(),
    start_date: normalized.startDate,
    end_date: normalized.endDate,
    trip_type: input.tripType ?? null,
    rating: typeof input.rating === "number" ? input.rating : null,
    notes: input.notes?.trim() || null,
  }
  const { data, error } = await supabase
    .from("travel_trips")
    .insert(payload)
    .select("id, name, start_date, end_date, trip_type, rating, notes, created_at, updated_at")
    .single()

  if (error) {
    throw error
  }

  return mapTripRow(data as TravelTripRow)
}

export async function updateTravelTrip(id: string, input: TravelTripInput): Promise<TravelTrip> {
  const { supabase, user } = await requireUser()
  const normalized = normalizeRange(input.startDate, input.endDate)
  const payload = {
    name: input.name.trim(),
    start_date: normalized.startDate,
    end_date: normalized.endDate,
    trip_type: input.tripType ?? null,
    rating: typeof input.rating === "number" ? input.rating : null,
    notes: input.notes?.trim() || null,
  }
  const { data, error } = await supabase
    .from("travel_trips")
    .update(payload)
    .eq("user_id", user.id)
    .eq("id", id)
    .select("id, name, start_date, end_date, trip_type, rating, notes, created_at, updated_at")
    .single()

  if (error) {
    throw error
  }

  return mapTripRow(data as TravelTripRow)
}

export async function deleteTravelTrip(id: string) {
  const { supabase, user } = await requireUser()
  const { error } = await supabase
    .from("travel_trips")
    .delete()
    .eq("user_id", user.id)
    .eq("id", id)

  if (error) {
    throw error
  }

  return { success: true }
}

export async function getTravelTripLocations(tripId: string): Promise<TravelTripLocation[]> {
  const { supabase, user } = await requireUser("getTravelTripLocations")
  const { data, error } = await supabase
    .from("travel_trip_locations")
    .select("id, trip_id, place_id, role, notes, created_at")
    .eq("user_id", user.id)
    .eq("trip_id", tripId)
    .order("created_at", { ascending: true })

  if (error) {
    throw error
  }

  return ((data as TravelTripLocationRow[]) || []).map(mapLocationRow)
}

export async function setTravelTripLocations(tripId: string, locations: Array<{ placeId: string | null; role?: string | null; notes?: string | null }>) {
  const { supabase, user } = await requireUser()
  const { error: deleteError } = await supabase
    .from("travel_trip_locations")
    .delete()
    .eq("user_id", user.id)
    .eq("trip_id", tripId)

  if (deleteError) {
    throw deleteError
  }

  if (locations.length === 0) {
    return { success: true }
  }

  const payload = locations.map((location) => ({
    user_id: user.id,
    trip_id: tripId,
    place_id: location.placeId,
    role: location.role ?? null,
    notes: location.notes ?? null,
  }))

  const { error } = await supabase.from("travel_trip_locations").insert(payload)
  if (error) {
    throw error
  }

  return { success: true }
}

export async function getTravelTripEvents(tripId: string): Promise<TravelTripEvent[]> {
  const { supabase, user } = await requireUser("getTravelTripEvents")
  const { data, error } = await supabase
    .from("travel_trip_events")
    .select("id, trip_id, event_id, event_date, drilldown, created_at")
    .eq("user_id", user.id)
    .eq("trip_id", tripId)
    .order("event_date", { ascending: true })

  if (error) {
    throw error
  }

  return ((data as TravelTripEventRow[]) || []).map(mapEventRow)
}

export async function getTravelEventSummariesByDate(dateString: string): Promise<TravelEventSummary[]> {
  const { supabase, user } = await requireUser("getTravelEventSummariesByDate")

  const { data: trips, error: tripsError } = await supabase
    .from("travel_trips")
    .select("id")
    .eq("user_id", user.id)
    .lte("start_date", dateString)
    .gte("end_date", dateString)

  if (tripsError) {
    throw tripsError
  }

  const summaryMap = new Map<string, TravelEventSummary>()

  const tripIds = ((trips as Array<{ id: string }> | null) ?? []).map((trip) => trip.id)
  if (tripIds.length > 0) {
    const { data, error } = await supabase
      .from("travel_trip_events")
      .select("event_id, event_date, drilldown, created_at")
      .eq("user_id", user.id)
      .in("trip_id", tripIds)
      .order("created_at", { ascending: true })

    if (error) {
      throw error
    }

    ;((data as Array<{ event_id: string; event_date: string | null; drilldown: Record<string, unknown> | null }> | null) ?? []).forEach((row) => {
      const appliesToDate = row.event_date === dateString || isLodgingCoveringDate(row.drilldown, dateString)
      if (!appliesToDate || !row.event_id) return
      if (!summaryMap.has(row.event_id) || row.event_date === dateString) {
        summaryMap.set(row.event_id, {
          eventId: row.event_id,
          drilldown: row.drilldown ?? null,
        })
      }
    })
  }

  const { data: dailyEntry, error: dailyEntryError } = await supabase
    .from("daily_entries")
    .select("events")
    .eq("user_id", user.id)
    .eq("date", dateString)
    .maybeSingle()

  if (dailyEntryError && dailyEntryError.code !== "PGRST116") {
    throw dailyEntryError
  }

  const dailyEvents =
    Array.isArray((dailyEntry as { events?: unknown } | null)?.events)
      ? (((dailyEntry as { events?: unknown[] } | null)?.events ?? []) as Array<{
          id?: string
          drilldown?: Record<string, unknown> | null
        }>)
      : []

  dailyEvents.forEach((event) => {
    if (!event.id || !TRAVEL_EVENT_IDS.has(event.id) || summaryMap.has(event.id)) return
    summaryMap.set(event.id, {
      eventId: event.id,
      drilldown: event.drilldown ?? null,
    })
  })

  return Array.from(summaryMap.values())
}

export async function setTravelTripEvents(tripId: string, events: Array<{ eventId: string; eventDate?: string | null; drilldown?: Record<string, unknown> | null }>) {
  const { supabase, user } = await requireUser()
  const { error: deleteError } = await supabase
    .from("travel_trip_events")
    .delete()
    .eq("user_id", user.id)
    .eq("trip_id", tripId)

  if (deleteError) {
    throw deleteError
  }

  if (events.length === 0) {
    return { success: true }
  }

  const payload = events.map((event) => ({
    user_id: user.id,
    trip_id: tripId,
    event_id: event.eventId,
    event_date: event.eventDate ?? null,
    drilldown: event.drilldown ?? null,
  }))

  const { error } = await supabase.from("travel_trip_events").insert(payload)
  if (error) {
    throw error
  }

  return { success: true }
}

export async function getTravelTripCarLinks(tripId: string): Promise<TravelTripCarLink[]> {
  const { supabase, user } = await requireUser("getTravelTripCarLinks")
  const { data, error } = await supabase
    .from("travel_trip_car_links")
    .select("id, trip_id, car_id, created_at")
    .eq("user_id", user.id)
    .eq("trip_id", tripId)
    .order("created_at", { ascending: true })

  if (error) {
    throw error
  }

  return ((data as TravelTripCarLinkRow[]) || []).map(mapCarLinkRow)
}

export async function setTravelTripCarLinks(tripId: string, carIds: string[]) {
  const { supabase, user } = await requireUser()
  const { error: deleteError } = await supabase
    .from("travel_trip_car_links")
    .delete()
    .eq("user_id", user.id)
    .eq("trip_id", tripId)

  if (deleteError) {
    throw deleteError
  }

  if (carIds.length === 0) {
    return { success: true }
  }

  const payload = carIds.map((carId) => ({
    user_id: user.id,
    trip_id: tripId,
    car_id: carId,
  }))

  const { error } = await supabase.from("travel_trip_car_links").insert(payload)
  if (error) {
    throw error
  }

  return { success: true }
}
