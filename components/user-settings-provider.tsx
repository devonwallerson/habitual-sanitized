"use client"

import { createContext, useCallback, useContext, useEffect, useState } from "react"
import { getUserSettings, updateUserSettings } from "@/app/actions/user-settings"

type ProfileMode = "minimal" | "full"
type UiDensity = "compact" | "comfortable" | "spacious"

type SettingsPayload = {
  vice_mode_enabled: boolean
  calorie_tracking_enabled: boolean
  appetite_tracking_enabled: boolean
  social_media_tracking_enabled: boolean
  timezone: string
  profile_mode: ProfileMode
  ui_density: UiDensity
  accent_color: string
}

interface UserSettingsContextValue {
  viceModeEnabled: boolean
  calorieTrackingEnabled: boolean
  appetiteTrackingEnabled: boolean
  socialMediaTrackingEnabled: boolean
  timezone: string
  profileMode: ProfileMode
  uiDensity: UiDensity
  accentColor: string
  isLoading: boolean
  loadError: string | null
  setViceModeEnabled: (next: boolean) => Promise<void>
  setCalorieTrackingEnabled: (next: boolean) => Promise<void>
  setAppetiteTrackingEnabled: (next: boolean) => Promise<void>
  setSocialMediaTrackingEnabled: (next: boolean) => Promise<void>
  setTimezone: (next: string) => Promise<void>
  setProfileMode: (next: ProfileMode) => Promise<void>
  setUiDensity: (next: UiDensity) => Promise<void>
  setAccentColor: (next: string) => Promise<void>
}

const UserSettingsContext = createContext<UserSettingsContextValue | null>(null)
const SETTINGS_CACHE_KEY = "userSettingsCacheV2"

const DEFAULT_SETTINGS: SettingsPayload = {
  vice_mode_enabled: false,
  calorie_tracking_enabled: false,
  appetite_tracking_enabled: false,
  social_media_tracking_enabled: false,
  timezone: "America/New_York",
  profile_mode: "minimal",
  ui_density: "comfortable",
  accent_color: "magenta",
}

const normalizePayload = (input: Partial<SettingsPayload> | null | undefined): SettingsPayload => ({
  vice_mode_enabled: Boolean(input?.vice_mode_enabled),
  calorie_tracking_enabled: Boolean(input?.calorie_tracking_enabled),
  appetite_tracking_enabled: Boolean(input?.appetite_tracking_enabled),
  social_media_tracking_enabled: Boolean(input?.social_media_tracking_enabled),
  timezone:
    typeof input?.timezone === "string" && input.timezone.length > 0
      ? input.timezone
      : DEFAULT_SETTINGS.timezone,
  profile_mode: input?.profile_mode === "full" ? "full" : "minimal",
  ui_density:
    input?.ui_density === "compact" || input?.ui_density === "spacious"
      ? input.ui_density
      : "comfortable",
  accent_color:
    typeof input?.accent_color === "string" && input.accent_color.length > 0
      ? input.accent_color
      : DEFAULT_SETTINGS.accent_color,
})

const readSettingsCache = () => {
  if (typeof window === "undefined") return null
  const raw = window.localStorage.getItem(SETTINGS_CACHE_KEY)
  if (!raw) return null
  try {
    return normalizePayload(JSON.parse(raw) as Partial<SettingsPayload>)
  } catch {
    return null
  }
}

const writeSettingsCache = (next: SettingsPayload) => {
  if (typeof window === "undefined") return
  window.localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(next))
}

export function UserSettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<SettingsPayload>(DEFAULT_SETTINGS)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let isActive = true
    const cached = readSettingsCache()
    if (cached) {
      setSettings(cached)
      setIsLoading(false)
    }

    async function load() {
      setLoadError(null)
      try {
        const next = normalizePayload(await getUserSettings())
        if (!isActive) return
        setSettings(next)
        writeSettingsCache(next)
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to load settings."
        console.error("Failed to load user settings:", error)
        if (isActive) {
          setLoadError(cached ? "Settings failed to load. Using last saved values." : message)
        }
      } finally {
        if (isActive) setIsLoading(false)
      }
    }

    void load()
    return () => {
      isActive = false
    }
  }, [])

  const persistSettings = useCallback(
    async (next: SettingsPayload) => {
      const previous = settings
      setSettings(next)
      writeSettingsCache(next)
      try {
        await updateUserSettings(next)
      } catch (error) {
        setSettings(previous)
        writeSettingsCache(previous)
        throw error
      }
    },
    [settings]
  )

  const setViceModeEnabled = useCallback(
    async (next: boolean) => {
      await persistSettings({ ...settings, vice_mode_enabled: next })
    },
    [persistSettings, settings]
  )

  const setCalorieTrackingEnabled = useCallback(
    async (next: boolean) => {
      await persistSettings({ ...settings, calorie_tracking_enabled: next })
    },
    [persistSettings, settings]
  )

  const setAppetiteTrackingEnabled = useCallback(
    async (next: boolean) => {
      await persistSettings({ ...settings, appetite_tracking_enabled: next })
    },
    [persistSettings, settings]
  )

  const setSocialMediaTrackingEnabled = useCallback(
    async (next: boolean) => {
      await persistSettings({ ...settings, social_media_tracking_enabled: next })
    },
    [persistSettings, settings]
  )

  const setTimezone = useCallback(
    async (next: string) => {
      await persistSettings({ ...settings, timezone: next })
    },
    [persistSettings, settings]
  )

  const setProfileMode = useCallback(
    async (next: ProfileMode) => {
      await persistSettings({ ...settings, profile_mode: next })
    },
    [persistSettings, settings]
  )

  const setUiDensity = useCallback(
    async (next: UiDensity) => {
      await persistSettings({ ...settings, ui_density: next })
    },
    [persistSettings, settings]
  )

  const setAccentColor = useCallback(
    async (next: string) => {
      await persistSettings({ ...settings, accent_color: next })
    },
    [persistSettings, settings]
  )

  return (
    <UserSettingsContext.Provider
      value={{
        viceModeEnabled: settings.vice_mode_enabled,
        calorieTrackingEnabled: settings.calorie_tracking_enabled,
        appetiteTrackingEnabled: settings.appetite_tracking_enabled,
        socialMediaTrackingEnabled: settings.social_media_tracking_enabled,
        timezone: settings.timezone,
        profileMode: settings.profile_mode,
        uiDensity: settings.ui_density,
        accentColor: settings.accent_color,
        isLoading,
        loadError,
        setViceModeEnabled,
        setCalorieTrackingEnabled,
        setAppetiteTrackingEnabled,
        setSocialMediaTrackingEnabled,
        setTimezone,
        setProfileMode,
        setUiDensity,
        setAccentColor,
      }}
    >
      {children}
    </UserSettingsContext.Provider>
  )
}

export function useUserSettings() {
  const context = useContext(UserSettingsContext)
  if (!context) {
    throw new Error("UserSettingsProvider is missing")
  }
  return context
}
