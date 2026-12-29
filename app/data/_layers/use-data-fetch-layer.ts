"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import useSWR, { useSWRConfig } from "swr"
import { trackRouteAsync } from "@/lib/route-perf"
import { getEntriesForRange } from "@/app/actions/data-entries"
import { getWorkoutEntriesForRange } from "@/app/actions/workout-entries"
import {
  getFitnessSessionAnalyticsForRange,
  type FitnessSessionAnalyticsRow,
} from "@/app/actions/fitness-session-analytics"
import { getLocationTagsForRange } from "@/app/actions/location-tags"
import { getGyms, type GymRow } from "@/app/actions/gyms"
import { getAnalyticsPreferences } from "@/app/actions/analytics-settings"

export type DataFetchWindow = {
  start: string
  end: string
}

export type DataFetchLayerOptions = {
  includeWorkouts?: boolean
  includeFitnessSessions?: boolean
  includeLocationTags?: boolean
  includeGyms?: boolean
}

export function useDataFetchLayer(fetchWindow: DataFetchWindow, options?: DataFetchLayerOptions) {
  const { mutate } = useSWRConfig()
  const [isRefreshing, setIsRefreshing] = useState(false)
  const includeWorkouts = options?.includeWorkouts ?? true
  const includeFitnessSessions = options?.includeFitnessSessions ?? true
  const includeLocationTags = options?.includeLocationTags ?? true
  const includeGyms = options?.includeGyms ?? true

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true)
    try {
      const refreshCalls: Array<Promise<unknown>> = [
        mutate(["entries", fetchWindow.start, fetchWindow.end]),
      ]
      if (includeWorkouts) {
        refreshCalls.push(mutate(["workouts", fetchWindow.start, fetchWindow.end]))
      }
      if (includeFitnessSessions) {
        refreshCalls.push(mutate(["fitness-sessions", fetchWindow.start, fetchWindow.end]))
      }
      if (includeLocationTags) {
        refreshCalls.push(mutate(["location-tags", fetchWindow.start, fetchWindow.end]))
      }
      if (includeGyms) {
        refreshCalls.push(mutate("gyms"))
      }
      await Promise.all(refreshCalls)
    } finally {
      setIsRefreshing(false)
    }
  }, [
    fetchWindow.end,
    fetchWindow.start,
    includeFitnessSessions,
    includeGyms,
    includeLocationTags,
    includeWorkouts,
    mutate,
  ])

  const {
    data: entriesData,
    error: entriesError,
    isLoading: entriesLoading,
  } = useSWR(
    ["entries", fetchWindow.start, fetchWindow.end],
    () =>
      trackRouteAsync("data", "entries-fetch", () => getEntriesForRange(fetchWindow.start, fetchWindow.end), {
        start: fetchWindow.start,
        end: fetchWindow.end,
      }),
    { revalidateOnFocus: false, dedupingInterval: 60000, keepPreviousData: true }
  )

  const {
    data: workoutData,
    error: workoutError,
    isLoading: workoutsLoading,
  } = useSWR(
    includeWorkouts ? ["workouts", fetchWindow.start, fetchWindow.end] : null,
    () =>
      trackRouteAsync(
        "data",
        "workouts-fetch",
        () => getWorkoutEntriesForRange(fetchWindow.start, fetchWindow.end),
        {
          start: fetchWindow.start,
          end: fetchWindow.end,
        }
      ),
    { revalidateOnFocus: false, dedupingInterval: 90000, keepPreviousData: true }
  )

  const {
    data: fitnessSessionData,
    error: fitnessSessionError,
    isLoading: fitnessSessionsLoading,
  } = useSWR(
    includeFitnessSessions ? ["fitness-sessions", fetchWindow.start, fetchWindow.end] : null,
    () =>
      trackRouteAsync(
        "data",
        "fitness-sessions-fetch",
        () => getFitnessSessionAnalyticsForRange(fetchWindow.start, fetchWindow.end),
        {
          start: fetchWindow.start,
          end: fetchWindow.end,
        }
      ),
    { revalidateOnFocus: false, dedupingInterval: 90000, keepPreviousData: true }
  )

  const {
    data: locationTagData,
    error: locationTagError,
    isLoading: locationTagsLoading,
  } = useSWR(
    includeLocationTags ? ["location-tags", fetchWindow.start, fetchWindow.end] : null,
    () =>
      trackRouteAsync(
        "data",
        "location-tags-fetch",
        () => getLocationTagsForRange(fetchWindow.start, fetchWindow.end),
        {
          start: fetchWindow.start,
          end: fetchWindow.end,
        }
      ),
    { revalidateOnFocus: false, dedupingInterval: 180000, keepPreviousData: true }
  )

  const {
    data: gymsData,
    error: gymsError,
    isLoading: gymsLoading,
  } = useSWR(includeGyms ? "gyms" : null, () => trackRouteAsync("data", "gyms-fetch", () => getGyms()), {
    revalidateOnFocus: false,
    dedupingInterval: 600000,
    keepPreviousData: true,
  })

  const { data: analyticsPreferencesData, error: analyticsPreferencesError } = useSWR(
    "analytics-preferences",
    () => trackRouteAsync("data", "analytics-preferences-fetch", () => getAnalyticsPreferences()),
    { revalidateOnFocus: false, dedupingInterval: 600000 }
  )

  const entries = useMemo(() => entriesData ?? [], [entriesData])
  const workoutEntries = useMemo(() => workoutData ?? [], [workoutData])
  const fitnessSessions = useMemo<FitnessSessionAnalyticsRow[]>(() => fitnessSessionData ?? [], [fitnessSessionData])
  const locationTags = useMemo(() => locationTagData ?? [], [locationTagData])
  const gyms = useMemo<GymRow[]>(() => gymsData ?? [], [gymsData])

  const isLoading = entriesLoading || workoutsLoading || fitnessSessionsLoading || locationTagsLoading || gymsLoading
  const loadError = entriesError || workoutError || fitnessSessionError || locationTagError || gymsError
    ? "Unable to load data."
    : null

  useEffect(() => {
    if (entriesError || workoutError || fitnessSessionError || locationTagError || gymsError) {
      console.error(
        "Failed to load data entries:",
        entriesError ?? workoutError ?? fitnessSessionError ?? locationTagError ?? gymsError
      )
    }
  }, [entriesError, fitnessSessionError, gymsError, locationTagError, workoutError])

  useEffect(() => {
    if (!analyticsPreferencesError) return
    console.error("Failed to load analytics preferences:", analyticsPreferencesError)
  }, [analyticsPreferencesError])

  return {
    entries,
    workoutEntries,
    fitnessSessions,
    locationTags,
    gyms,
    analyticsPreferencesData,
    isRefreshing,
    handleRefresh,
    isLoading,
    loadError,
  }
}
