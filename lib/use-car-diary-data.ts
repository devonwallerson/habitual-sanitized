"use client"

import { useCallback, useEffect, useState } from "react"
import { getCarDiaryEntries, getCarFeatureTags } from "@/app/actions/car-diary"
import type { CarDiaryEntry, CarFeatureTag } from "@/lib/car-diary"

type CarDiaryDataState = {
  entries: CarDiaryEntry[]
  featureTags: CarFeatureTag[]
  isLoading: boolean
  error: string | null
  refresh: () => Promise<void>
}

export function useCarDiaryData(): CarDiaryDataState {
  const [entries, setEntries] = useState<CarDiaryEntry[]>([])
  const [featureTags, setFeatureTags] = useState<CarFeatureTag[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const [entryData, tagData] = await Promise.all([getCarDiaryEntries(), getCarFeatureTags()])
      setEntries(entryData)
      setFeatureTags(tagData)
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to load diary entries"
      setError(message)
      setEntries([])
      setFeatureTags([])
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  return { entries, featureTags, isLoading, error, refresh }
}
