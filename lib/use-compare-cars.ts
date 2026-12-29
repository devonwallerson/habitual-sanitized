"use client"

import { useCallback, useEffect, useState } from "react"

const STORAGE_KEY = "personalhq:car-compare"

export function useCompareCars(max = 4) {
  const [ids, setIds] = useState<string[]>([])
  const [isLoaded, setIsLoaded] = useState(false)

  useEffect(() => {
    if (typeof window === "undefined") return
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored) {
      try {
        const parsed = JSON.parse(stored)
        if (Array.isArray(parsed)) {
          const normalized = parsed
            .filter((id): id is string => typeof id === "string")
            .filter((id, index, values) => values.indexOf(id) === index)
            .slice(-max)
          setIds(normalized)
        }
      } catch {
        setIds([])
        window.localStorage.removeItem(STORAGE_KEY)
      }
    }
    setIsLoaded(true)
  }, [max])

  useEffect(() => {
    if (!isLoaded || typeof window === "undefined") return
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids))
  }, [ids, isLoaded])

  const toggle = useCallback(
    (id: string) => {
      setIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id].slice(-max)))
    },
    [max]
  )

  const remove = useCallback((id: string) => {
    setIds((prev) => prev.filter((item) => item !== id))
  }, [])

  const clear = useCallback(() => {
    setIds([])
  }, [])

  const isSelected = useCallback((id: string) => ids.includes(id), [ids])

  return { ids, toggle, remove, clear, isSelected, isLoaded }
}
