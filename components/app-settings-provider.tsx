"use client"

import { createContext, useCallback, useContext, useEffect, useState } from "react"
import {
  getAppSettingsBundle,
  resetUserAppSettings,
  updateUserAppSettings,
} from "@/app/actions/app-settings"
import {
  APP_KEYS,
  APP_SETTINGS_FALLBACKS,
  type AppKey,
  type AppSettingsBundle,
  type AppSettingsValue,
} from "@/lib/app-settings"

type AppSettingsContextValue = {
  settings: AppSettingsBundle
  isLoading: boolean
  loadError: string | null
  updateSettings: (appKey: AppKey, patch: AppSettingsValue) => Promise<void>
  resetSettings: (appKey: AppKey) => Promise<void>
}

const AppSettingsContext = createContext<AppSettingsContextValue | null>(null)
const APP_SETTINGS_CACHE_KEY = "appSettingsCacheV1"

const getFallbackSettings = (): AppSettingsBundle =>
  Object.fromEntries(
    APP_KEYS.map((appKey) => [appKey, { ...APP_SETTINGS_FALLBACKS[appKey] }])
  ) as AppSettingsBundle

const readCache = () => {
  if (typeof window === "undefined") return null
  const raw = window.localStorage.getItem(APP_SETTINGS_CACHE_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as AppSettingsBundle
  } catch {
    return null
  }
}

const writeCache = (value: AppSettingsBundle) => {
  if (typeof window === "undefined") return
  window.localStorage.setItem(APP_SETTINGS_CACHE_KEY, JSON.stringify(value))
}

export function AppSettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettingsBundle>(getFallbackSettings)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const cached = readCache()
    if (cached) {
      setSettings(cached)
      setIsLoading(false)
    }

    async function load() {
      setLoadError(null)
      try {
        const next = await getAppSettingsBundle()
        if (!active) return
        setSettings(next)
        writeCache(next)
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to load app settings."
        if (!active) return
        setLoadError(message)
      } finally {
        if (active) setIsLoading(false)
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [])

  const updateSettings = useCallback(async (appKey: AppKey, patch: AppSettingsValue) => {
    setSettings((prev) => {
      const next = {
        ...prev,
        [appKey]: {
          ...prev[appKey],
          ...patch,
        },
      }
      writeCache(next)
      return next
    })
    await updateUserAppSettings(appKey, patch)
  }, [])

  const resetSettings = useCallback(async (appKey: AppKey) => {
    await resetUserAppSettings(appKey)
    const next = await getAppSettingsBundle()
    setSettings(next)
    writeCache(next)
  }, [])

  return (
    <AppSettingsContext.Provider
      value={{
        settings,
        isLoading,
        loadError,
        updateSettings,
        resetSettings,
      }}
    >
      {children}
    </AppSettingsContext.Provider>
  )
}

export function useAppSettings() {
  const context = useContext(AppSettingsContext)
  if (!context) {
    throw new Error("AppSettingsProvider is missing")
  }
  return context
}
