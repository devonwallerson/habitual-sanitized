"use client"

import { useCallback, useEffect, useState } from "react"
import { getCarLists } from "@/app/actions/car-lists"
import type { CarListWithItems } from "@/lib/car-lists"

type CarListsDataState = {
  lists: CarListWithItems[]
  isLoading: boolean
  error: string | null
  refresh: () => Promise<void>
}

export function useCarListsData(enabled = true): CarListsDataState {
  const [lists, setLists] = useState<CarListWithItems[]>([])
  const [isLoading, setIsLoading] = useState(enabled)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!enabled) {
      setIsLoading(false)
      setError(null)
      setLists([])
      return
    }
    setIsLoading(true)
    setError(null)
    try {
      const data = await getCarLists()
      setLists(data)
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to load car lists"
      setError(message)
      setLists([])
    } finally {
      setIsLoading(false)
    }
  }, [enabled])

  useEffect(() => {
    refresh()
  }, [refresh])

  return { lists, isLoading, error, refresh }
}
