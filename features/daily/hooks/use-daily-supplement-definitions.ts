"use client"

import { useCallback, useEffect, useState } from "react"
import { listDailySupplementDefinitions } from "@/app/actions/daily-supplements"
import {
  normalizeSupplementDefinitions,
  type DailySupplementDefinition,
} from "@/lib/daily-settings"

let supplementDefinitionsCache: DailySupplementDefinition[] | null = null
let supplementDefinitionsRequest: Promise<DailySupplementDefinition[]> | null = null

const setCachedDefinitions = (definitions: DailySupplementDefinition[]) => {
  supplementDefinitionsCache = normalizeSupplementDefinitions(definitions)
  supplementDefinitionsRequest = Promise.resolve(supplementDefinitionsCache)
  return supplementDefinitionsCache
}

const resolveInitialDefinitions = (definitions: DailySupplementDefinition[]) =>
  definitions.length > 0 ? normalizeSupplementDefinitions(definitions) : []

const loadDefinitions = async () => {
  if (supplementDefinitionsCache) return supplementDefinitionsCache
  if (!supplementDefinitionsRequest) {
    supplementDefinitionsRequest = listDailySupplementDefinitions()
      .then((definitions) => setCachedDefinitions(definitions))
      .catch((error) => {
        supplementDefinitionsRequest = null
        throw error
      })
  }
  return supplementDefinitionsRequest
}

export const updateDailySupplementDefinitionsCache = (definitions: DailySupplementDefinition[]) =>
  setCachedDefinitions(definitions)

export function useDailySupplementDefinitions(initialDefinitions: DailySupplementDefinition[] = []) {
  const [definitions, setDefinitionsState] = useState<DailySupplementDefinition[]>(
    supplementDefinitionsCache ?? resolveInitialDefinitions(initialDefinitions)
  )
  const [isLoading, setIsLoading] = useState(!supplementDefinitionsCache)
  const [loadError, setLoadError] = useState<string | null>(null)

  const setDefinitions = useCallback((next: DailySupplementDefinition[]) => {
    setDefinitionsState(setCachedDefinitions(next))
  }, [])

  const refreshDefinitions = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const next = await listDailySupplementDefinitions()
      setDefinitionsState(setCachedDefinitions(next))
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load supplement definitions."
      setLoadError(message)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    void loadDefinitions()
      .then((next) => {
        if (!active) return
        setDefinitionsState(next)
        setLoadError(null)
      })
      .catch((error) => {
        if (!active) return
        const message = error instanceof Error ? error.message : "Failed to load supplement definitions."
        setLoadError(message)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return {
    definitions,
    isLoading,
    loadError,
    refreshDefinitions,
    setDefinitions,
  }
}
