"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useState } from "react"
import { ArrowDown, ArrowUp, Eye, EyeOff, Play, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useAuth } from "@/components/auth-provider"
import { useUserSettings } from "@/components/user-settings-provider"
import { useAppSettings } from "@/components/app-settings-provider"
import { disconnectOura, getOuraStatus } from "@/app/actions/oura"
import {
  getAnalyticsPreferences,
  resetAnalyticsChartPreferences,
  resetAnalyticsOverlayPreferences,
  setAnalyticsChartOrder,
  setAnalyticsOverlayOrder,
  updateAnalyticsChartPreference,
  updateAnalyticsOverlayPreference,
} from "@/app/actions/analytics-settings"
import {
  deleteFitnessMeasurementProfile,
  listFitnessMeasurementProfiles,
  upsertFitnessMeasurementProfile,
  type FitnessMeasurementInputKind,
  type FitnessMeasurementProfileRow,
} from "@/app/actions/fitness-routines"
import {
  replaceDailySupplementDefinitions,
} from "@/app/actions/daily-supplements"
import { type DailySettingsSubsection, type SettingsScope } from "@/lib/settings"
import { cn } from "@/lib/utils"
import { useDailySupplementDefinitions } from "@/features/daily/hooks/use-daily-supplement-definitions"
import { SettingsGroup, SettingsRow, SettingsToggleRow } from "@/components/settings/settings-primitives"
import {
  SimpleDefinitionEditor,
  SupplementDefinitionsEditor,
  SymptomDefinitionsEditor,
} from "@/components/settings/daily-registry-editors"
import AiDomainSettingsCard from "@/components/settings/ai-domain-settings-card"
import type { AnalyticsChartPreference, AnalyticsOverlayPreference } from "@/lib/analytics-settings"
import { HOME_MODULE_IDS, HOME_PINNED_MODULE_IDS, type HomeModuleId } from "@/lib/app-settings"
import { normalizeDailySettingsValue } from "@/lib/daily-settings"

const FITNESS_MEASUREMENT_KIND_OPTIONS: Array<{
  value: FitnessMeasurementInputKind
  label: string
}> = [
  { value: "barbell", label: "Barbell" },
  { value: "dumbbell", label: "Dumbbell" },
  { value: "machine_stack", label: "Machine stack" },
  { value: "plate_loaded_machine", label: "Plate loaded machine" },
  { value: "bodyweight_reps", label: "Bodyweight / reps" },
  { value: "duration", label: "Duration" },
  { value: "distance", label: "Distance" },
  { value: "checkbox", label: "Checkbox" },
  { value: "custom_json", label: "Custom JSON" },
]

const SCOPE_SECTION_NAV: Record<SettingsScope, Array<{ id: string; label: string }>> = {
  profile: [{ id: "settings-profile-preferences", label: "Preferences" }],
  apps: [
    { id: "settings-apps-defaults", label: "Defaults" },
    { id: "settings-apps-home", label: "Home" },
    { id: "settings-apps-data-charts", label: "Data Views" },
    { id: "settings-apps-data-overlays", label: "Overlays" },
    { id: "settings-apps-ai", label: "AI" },
    { id: "settings-apps-tools", label: "Tools" },
  ],
  daily: [
    { id: "settings-daily-core", label: "Core" },
    { id: "settings-daily-supplements", label: "Supplements" },
    { id: "settings-daily-mind", label: "Mind" },
    { id: "settings-daily-body", label: "Body" },
    { id: "settings-daily-context", label: "Context" },
    { id: "settings-daily-travel", label: "Travel" },
    { id: "settings-daily-intake", label: "Intake" },
    { id: "settings-daily-sync", label: "Sync" },
  ],
  fitness: [{ id: "settings-fitness-measurement", label: "Profiles" }],
  automation: [
    { id: "settings-automation-notifications", label: "Notifications" },
    { id: "settings-automation-cron", label: "Cron" },
    { id: "settings-automation-performance", label: "Performance" },
  ],
  account: [{ id: "settings-account-session", label: "Session" }],
}

const movePreferenceById = <T extends { chartId?: string; overlayId?: string }>(
  items: T[],
  id: string,
  direction: "up" | "down"
) => {
  const index = items.findIndex((item) => item.chartId === id || item.overlayId === id)
  if (index === -1) return items
  const targetIndex = direction === "up" ? index - 1 : index + 1
  if (targetIndex < 0 || targetIndex >= items.length) return items
  const next = [...items]
  const [moved] = next.splice(index, 1)
  next.splice(targetIndex, 0, moved)
  return next
}

const recomposeChartOrder = (
  source: AnalyticsChartPreference[],
  orderedTabs: AnalyticsChartPreference[]
) => {
  let tabIndex = 0
  return source.map((chart) => {
    if (chart.section !== "tabs") return chart
    const replacement = orderedTabs[tabIndex]
    tabIndex += 1
    return replacement ?? chart
  })
}

const HOME_MODULE_LABELS: Record<HomeModuleId, string> = {
  daily: "Daily",
  fitness: "Fitness",
  data: "Data",
  devlog: "Devlog",
  places: "Places",
  travel: "Travel",
  cars: "Cars",
  weed: "Weed",
  exports: "Exports",
  settings: "Settings",
}

export function SettingsScopeContent({
  scope,
  subsection,
}: {
  scope: SettingsScope
  subsection: DailySettingsSubsection | null
}) {
  const { signOut } = useAuth()
  const {
    viceModeEnabled,
    calorieTrackingEnabled,
    appetiteTrackingEnabled,
    socialMediaTrackingEnabled,
    timezone,
    profileMode,
    uiDensity,
    accentColor,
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
  } = useUserSettings()
  const { settings: appSettings, loadError: appSettingsError, updateSettings, resetSettings } = useAppSettings()

  const [highlightedSection, setHighlightedSection] = useState<DailySettingsSubsection | null>(subsection)
  const {
    definitions: supplementDefinitions,
    loadError: supplementDefinitionsError,
    setDefinitions: setSupplementDefinitions,
  } = useDailySupplementDefinitions([])

  const [ouraStatus, setOuraStatus] = useState<{
    connected: boolean
    lastSyncAt: string | null
    expiresAt: string | null
    scope: string | null
  } | null>(null)
  const [ouraStatusError, setOuraStatusError] = useState<string | null>(null)
  const [isOuraLoading, setIsOuraLoading] = useState(true)
  const [isOuraDisconnecting, setIsOuraDisconnecting] = useState(false)

  const [measurementProfiles, setMeasurementProfiles] = useState<FitnessMeasurementProfileRow[]>([])
  const [measurementProfilesLoading, setMeasurementProfilesLoading] = useState(true)
  const [measurementProfilesError, setMeasurementProfilesError] = useState<string | null>(null)
  const [profileNameInput, setProfileNameInput] = useState("")
  const [profileKindInput, setProfileKindInput] = useState<FitnessMeasurementInputKind>("custom_json")
  const [isSavingProfile, setIsSavingProfile] = useState(false)
  const [deletingProfileId, setDeletingProfileId] = useState<string | null>(null)
  const [profileStatus, setProfileStatus] = useState<{ success: boolean; message: string } | null>(null)
  const [analyticsCharts, setAnalyticsCharts] = useState<AnalyticsChartPreference[]>([])
  const [analyticsOverlays, setAnalyticsOverlays] = useState<AnalyticsOverlayPreference[]>([])
  const [analyticsLoading, setAnalyticsLoading] = useState(false)
  const [analyticsError, setAnalyticsError] = useState<string | null>(null)
  const [analyticsPendingKey, setAnalyticsPendingKey] = useState<string | null>(null)
  const [analyticsStatus, setAnalyticsStatus] = useState<{ success: boolean; message: string } | null>(null)

  const [isSending, setIsSending] = useState(false)
  const [notificationStatus, setNotificationStatus] = useState<{ success: boolean; message: string } | null>(null)
  const [cronStatus, setCronStatus] = useState<{
    success: boolean
    message: string
    status?: number
    url?: string
  } | null>(null)
  const [cronPendingKey, setCronPendingKey] = useState<string | null>(null)
  const [perfUploadEnabled, setPerfUploadEnabled] = useState(false)
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null)
  const sectionNavItems = SCOPE_SECTION_NAV[scope] ?? []
  const dataTabCharts = useMemo(() => analyticsCharts.filter((chart) => chart.section === "tabs"), [analyticsCharts])
  const dataOptionalCharts = useMemo(() => analyticsCharts.filter((chart) => chart.section !== "tabs"), [analyticsCharts])
  const homeModuleOrder = useMemo(() => {
    const configured = Array.isArray(appSettings.home?.module_order)
      ? appSettings.home.module_order.filter(
          (value): value is HomeModuleId => typeof value === "string" && value in HOME_MODULE_LABELS
        )
      : []
    const deduped: HomeModuleId[] = []
    const seen = new Set<HomeModuleId>()
    configured.forEach((value) => {
      if (seen.has(value)) return
      seen.add(value)
      deduped.push(value)
    })
    HOME_MODULE_IDS.forEach((value) => {
      if (seen.has(value)) return
      seen.add(value)
      deduped.push(value)
    })
    return deduped
  }, [appSettings.home?.module_order])
  const homePinnedModules = useMemo(() => {
    const configured = Array.isArray(appSettings.home?.pinned_modules)
      ? appSettings.home.pinned_modules.filter(
          (value): value is HomeModuleId => typeof value === "string" && value in HOME_MODULE_LABELS
        )
      : []
    const deduped: HomeModuleId[] = []
    const seen = new Set<HomeModuleId>()
    configured.forEach((value) => {
      if (seen.has(value)) return
      seen.add(value)
      deduped.push(value)
    })
    homeModuleOrder.forEach((value) => {
      if (deduped.length >= 3 || seen.has(value)) return
      seen.add(value)
      deduped.push(value)
    })
    HOME_PINNED_MODULE_IDS.forEach((value) => {
      if (deduped.length >= 3 || seen.has(value)) return
      seen.add(value)
      deduped.push(value)
    })
    return deduped.slice(0, 3)
  }, [appSettings.home?.pinned_modules, homeModuleOrder])
  const dailySettings = useMemo(() => normalizeDailySettingsValue(appSettings.daily), [appSettings.daily])

  useEffect(() => {
    if (!supplementDefinitionsError) return
    setNotificationStatus({ success: false, message: supplementDefinitionsError })
  }, [supplementDefinitionsError])

  const scrollToSection = (sectionId: string) => {
    const node = document.getElementById(sectionId)
    if (!node) return
    node.scrollIntoView({ behavior: "smooth", block: "start" })
    setActiveSectionId(sectionId)
  }

  const sectionHighlightClass = (key: DailySettingsSubsection) =>
    cn(
      "scroll-mt-24",
      highlightedSection === key && "ring-1 ring-[hsl(var(--magenta))/0.55] shadow-[0_0_16px_rgba(192,38,211,0.2)]"
    )

  const formatTimestamp = (value: string | null) => {
    if (!value) return "—"
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return "—"
    return date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
  }

  const loadOuraStatus = useCallback(async () => {
    setIsOuraLoading(true)
    try {
      const status = await getOuraStatus()
      setOuraStatus(status)
      setOuraStatusError(null)
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load Oura status."
      setOuraStatusError(message)
    } finally {
      setIsOuraLoading(false)
    }
  }, [])

  useEffect(() => {
    if (scope !== "daily") return
    void loadOuraStatus()
  }, [loadOuraStatus, scope])

  const loadMeasurementProfiles = useCallback(async () => {
    setMeasurementProfilesLoading(true)
    try {
      const rows = await listFitnessMeasurementProfiles()
      setMeasurementProfiles(rows)
      setMeasurementProfilesError(null)
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load fitness measurement profiles."
      setMeasurementProfilesError(message)
    } finally {
      setMeasurementProfilesLoading(false)
    }
  }, [])

  const loadAnalyticsPreferences = useCallback(async () => {
    setAnalyticsLoading(true)
    try {
      const payload = await getAnalyticsPreferences()
      setAnalyticsCharts(payload.charts)
      setAnalyticsOverlays(payload.overlays)
      setAnalyticsError(null)
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load analytics preferences."
      setAnalyticsError(message)
    } finally {
      setAnalyticsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (scope !== "fitness") return
    void loadMeasurementProfiles()
  }, [loadMeasurementProfiles, scope])

  useEffect(() => {
    if (scope !== "apps") return
    void loadAnalyticsPreferences()
  }, [loadAnalyticsPreferences, scope])

  useEffect(() => {
    if (scope !== "automation") return
    if (typeof window === "undefined") return
    try {
      setPerfUploadEnabled(window.localStorage.getItem("habitual:perf-upload") === "1")
    } catch {
      setPerfUploadEnabled(false)
    }
  }, [scope])

  useEffect(() => {
    if (scope !== "daily" || !subsection) return
    const sectionId = `settings-daily-${subsection}`
    const node = document.getElementById(sectionId)
    if (!node) return
    node.scrollIntoView({ behavior: "smooth", block: "start" })
    setHighlightedSection(subsection)
    const timeout = window.setTimeout(() => {
      setHighlightedSection((current) => (current === subsection ? null : current))
    }, 2400)
    setActiveSectionId(sectionId)
    return () => window.clearTimeout(timeout)
  }, [scope, subsection])

  const handleDisconnectOura = async () => {
    setIsOuraDisconnecting(true)
    try {
      await disconnectOura()
      await loadOuraStatus()
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to disconnect Oura."
      setOuraStatusError(message)
    } finally {
      setIsOuraDisconnecting(false)
    }
  }

  const handleCreateMeasurementProfile = async () => {
    const name = profileNameInput.trim()
    if (!name) {
      setProfileStatus({ success: false, message: "Profile name is required." })
      return
    }
    setIsSavingProfile(true)
    setProfileStatus(null)
    try {
      await upsertFitnessMeasurementProfile({ name, inputKind: profileKindInput })
      setProfileNameInput("")
      await loadMeasurementProfiles()
      setProfileStatus({ success: true, message: "Measurement profile created." })
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to create measurement profile."
      setProfileStatus({ success: false, message })
    } finally {
      setIsSavingProfile(false)
    }
  }

  const handleDeleteMeasurementProfile = async (profileId: string) => {
    setDeletingProfileId(profileId)
    setProfileStatus(null)
    try {
      await deleteFitnessMeasurementProfile(profileId)
      await loadMeasurementProfiles()
      setProfileStatus({ success: true, message: "Measurement profile deleted." })
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to delete measurement profile."
      setProfileStatus({ success: false, message })
    } finally {
      setDeletingProfileId(null)
    }
  }

  const sendTestNotification = async () => {
    setIsSending(true)
    setNotificationStatus(null)
    try {
      const response = await fetch("/api/telegram/test", { method: "POST" })
      const result = await response.json()
      if (!response.ok) {
        throw new Error(result?.message || "Failed to send test message")
      }
      setNotificationStatus({ success: true, message: result.message || "Test message sent" })
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to send test message"
      setNotificationStatus({ success: false, message })
    } finally {
      setIsSending(false)
    }
  }

  const runCronTest = async (target: "local" | "main", job: "oura" | "assessment") => {
    const key = `${target}-${job}`
    const label = `${target === "local" ? "Localhost" : "Main"} · ${
      job === "oura" ? "Oura sync" : "Telegram assessment"
    }`
    setCronPendingKey(key)
    setCronStatus(null)
    try {
      const response = await fetch(`/api/cron/test?target=${target}&job=${job}`, {
        method: "GET",
        cache: "no-store",
      })
      const result = await response.json()
      if (!response.ok) {
        throw new Error(result?.error || result?.message || "Cron test failed")
      }
      if (result?.success === false) {
        const detail = result?.payload?.error || result?.payload?.message || result?.message || "Cron call failed"
        setCronStatus({
          success: false,
          message: `${label}: ${detail}`,
          status: result?.status,
          url: result?.url,
        })
        return
      }
      const message = result?.payload?.message || result?.message || "Cron test complete"
      setCronStatus({
        success: true,
        message: `${label}: ${message}`,
        status: result?.status,
        url: result?.url,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : "Cron test failed"
      setCronStatus({ success: false, message: `${label}: ${message}` })
    } finally {
      setCronPendingKey(null)
    }
  }

  const togglePerfUpload = () => {
    if (typeof window === "undefined") return
    const next = !perfUploadEnabled
    try {
      if (next) {
        window.localStorage.setItem("habitual:perf-upload", "1")
      } else {
        window.localStorage.removeItem("habitual:perf-upload")
      }
      setPerfUploadEnabled(next)
    } catch {
      setPerfUploadEnabled(false)
    }
  }

  const updateAppToggle = async (
    appKey: "daily" | "fitness" | "data" | "home" | "ui",
    settingKey: string,
    next: boolean
  ) => {
    try {
      await updateSettings(appKey, { [settingKey]: next })
      setNotificationStatus(null)
    } catch (error) {
      const message = error instanceof Error ? error.message : `Failed to update ${appKey} setting.`
      setNotificationStatus({ success: false, message })
    }
  }

  const updateHomeSettingValue = async (patch: Record<string, unknown>) => {
    try {
      await updateSettings("home", patch)
      setNotificationStatus(null)
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to update home setting."
      setNotificationStatus({ success: false, message })
    }
  }

  const updateDailySettingValue = async (patch: Record<string, unknown>) => {
    try {
      await updateSettings("daily", patch)
      setNotificationStatus(null)
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to update daily setting."
      setNotificationStatus({ success: false, message })
      throw error
    }
  }

  const setPinnedModuleAtIndex = async (slotIndex: number, moduleId: HomeModuleId) => {
    const nextPinned = [...homePinnedModules]
    const collisionIndex = nextPinned.findIndex((value, index) => value === moduleId && index !== slotIndex)
    if (collisionIndex >= 0) {
      ;[nextPinned[slotIndex], nextPinned[collisionIndex]] = [nextPinned[collisionIndex], nextPinned[slotIndex]]
    } else {
      nextPinned[slotIndex] = moduleId
    }
    await updateHomeSettingValue({ pinned_modules: nextPinned })
  }

  const handleChartToggle = async (chartId: string, enabled: boolean) => {
    const key = `chart-toggle-${chartId}`
    setAnalyticsPendingKey(key)
    setAnalyticsStatus(null)
    const previous = analyticsCharts
    setAnalyticsCharts((current) => current.map((chart) => (chart.chartId === chartId ? { ...chart, enabled } : chart)))
    try {
      await updateAnalyticsChartPreference(chartId, { enabled })
      setAnalyticsStatus({ success: true, message: "Data view updated." })
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to update data view."
      setAnalyticsCharts(previous)
      setAnalyticsStatus({ success: false, message })
    } finally {
      setAnalyticsPendingKey(null)
    }
  }

  const handleOverlayToggle = async (overlayId: string, enabled: boolean) => {
    const key = `overlay-toggle-${overlayId}`
    setAnalyticsPendingKey(key)
    setAnalyticsStatus(null)
    const previous = analyticsOverlays
    setAnalyticsOverlays((current) =>
      current.map((overlay) => (overlay.overlayId === overlayId ? { ...overlay, enabled } : overlay))
    )
    try {
      await updateAnalyticsOverlayPreference(overlayId, { enabled })
      setAnalyticsStatus({ success: true, message: "Overlay updated." })
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to update overlay."
      setAnalyticsOverlays(previous)
      setAnalyticsStatus({ success: false, message })
    } finally {
      setAnalyticsPendingKey(null)
    }
  }

  const handleChartMove = async (chartId: string, direction: "up" | "down") => {
    const key = `chart-move-${chartId}-${direction}`
    setAnalyticsPendingKey(key)
    setAnalyticsStatus(null)
    const previous = analyticsCharts
    const movedTabs = movePreferenceById(dataTabCharts, chartId, direction)
    const nextCharts = recomposeChartOrder(analyticsCharts, movedTabs)
    setAnalyticsCharts(nextCharts)
    try {
      await setAnalyticsChartOrder(movedTabs.map((item) => item.chartId))
      setAnalyticsStatus({ success: true, message: "Data view order saved." })
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to reorder data views."
      setAnalyticsCharts(previous)
      setAnalyticsStatus({ success: false, message })
    } finally {
      setAnalyticsPendingKey(null)
    }
  }

  const handleOverlayMove = async (overlayId: string, direction: "up" | "down") => {
    const key = `overlay-move-${overlayId}-${direction}`
    setAnalyticsPendingKey(key)
    setAnalyticsStatus(null)
    const previous = analyticsOverlays
    const moved = movePreferenceById(analyticsOverlays, overlayId, direction)
    setAnalyticsOverlays(moved)
    try {
      await setAnalyticsOverlayOrder(moved.map((item) => item.overlayId))
      setAnalyticsStatus({ success: true, message: "Overlay order saved." })
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to reorder overlays."
      setAnalyticsOverlays(previous)
      setAnalyticsStatus({ success: false, message })
    } finally {
      setAnalyticsPendingKey(null)
    }
  }

  const handleResetDataAnalytics = async () => {
    setAnalyticsPendingKey("analytics-reset")
    setAnalyticsStatus(null)
    try {
      await Promise.all([resetAnalyticsChartPreferences(), resetAnalyticsOverlayPreferences()])
      await loadAnalyticsPreferences()
      setAnalyticsStatus({ success: true, message: "Data views and overlays reset to defaults." })
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to reset analytics settings."
      setAnalyticsStatus({ success: false, message })
    } finally {
      setAnalyticsPendingKey(null)
    }
  }

  const commonWarnings = useMemo(
    () => (
      <>
        {loadError ? (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            User settings failed to load. Using defaults until refresh.
          </div>
        ) : null}
        {appSettingsError ? (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            App defaults failed to load. Using cached values.
          </div>
        ) : null}
      </>
    ),
    [appSettingsError, loadError]
  )

  if (scope === "profile") {
    return (
      <div className="space-y-4">
        {sectionNavItems.length > 1 ? (
          <div className="sticky top-14 z-10 -mx-1 rounded-xl border border-white/10 bg-black/95 px-2 py-2 backdrop-blur">
            <div className="flex flex-wrap gap-2">
              {sectionNavItems.map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  className={cn(
                    "border-white/15 bg-black/60",
                    activeSectionId === item.id && "border-[hsl(var(--magenta))]/60 bg-[hsl(var(--magenta))]/15"
                  )}
                  onClick={() => scrollToSection(item.id)}
                >
                  {item.label}
                </Button>
              ))}
            </div>
          </div>
        ) : null}
        {commonWarnings}
        <div id="settings-profile-preferences">
          <SettingsGroup title="Profile">
          <div className="space-y-4 px-4 py-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Profile mode</div>
                <Select value={profileMode} onValueChange={(value) => void setProfileMode(value as "minimal" | "full")}>
                  <SelectTrigger className="border-white/15 bg-black">
                    <SelectValue placeholder="Select profile mode" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="minimal">Minimal</SelectItem>
                    <SelectItem value="full">Full</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Density</div>
                <Select value={uiDensity} onValueChange={(value) => void setUiDensity(value as "compact" | "comfortable" | "spacious")}>
                  <SelectTrigger className="border-white/15 bg-black">
                    <SelectValue placeholder="Select density" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="compact">Compact</SelectItem>
                    <SelectItem value="comfortable">Comfortable</SelectItem>
                    <SelectItem value="spacious">Spacious</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Timezone</div>
                <Select value={timezone} onValueChange={(value) => void setTimezone(value)}>
                  <SelectTrigger className="border-white/15 bg-black">
                    <SelectValue placeholder="Select timezone" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="America/New_York">America/New_York (EST/EDT)</SelectItem>
                    <SelectItem value="America/Chicago">America/Chicago (CST/CDT)</SelectItem>
                    <SelectItem value="America/Denver">America/Denver (MST/MDT)</SelectItem>
                    <SelectItem value="America/Los_Angeles">America/Los_Angeles (PST/PDT)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Accent</div>
                <Select value={accentColor} onValueChange={(value) => void setAccentColor(value)}>
                  <SelectTrigger className="border-white/15 bg-black">
                    <SelectValue placeholder="Select accent" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="magenta">Magenta</SelectItem>
                    <SelectItem value="cyan">Cyan</SelectItem>
                    <SelectItem value="emerald">Emerald</SelectItem>
                    <SelectItem value="amber">Amber</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          </SettingsGroup>
        </div>
      </div>
    )
  }

  if (scope === "apps") {
    return (
      <div className="space-y-4">
        {sectionNavItems.length > 1 ? (
          <div className="sticky top-14 z-10 -mx-1 rounded-xl border border-white/10 bg-black/95 px-2 py-2 backdrop-blur">
            <div className="flex flex-wrap gap-2">
              {sectionNavItems.map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  className={cn(
                    "border-white/15 bg-black/60",
                    activeSectionId === item.id && "border-[hsl(var(--magenta))]/60 bg-[hsl(var(--magenta))]/15"
                  )}
                  onClick={() => scrollToSection(item.id)}
                >
                  {item.label}
                </Button>
              ))}
            </div>
          </div>
        ) : null}
        {commonWarnings}
        <div id="settings-apps-defaults">
          <SettingsGroup title="App Defaults">
          <SettingsToggleRow
            title="Daily Oura Panel"
            description="Show Oura summary module in Daily."
            enabled={appSettings.daily?.show_oura_panel === true}
            onToggle={() =>
              void updateAppToggle("daily", "show_oura_panel", !(appSettings.daily?.show_oura_panel === true))
            }
          />
          <SettingsToggleRow
            title="Fitness Calendar"
            description="Keep workout calendar visible by default."
            enabled={appSettings.fitness?.show_calendar === true}
            onToggle={() =>
              void updateAppToggle("fitness", "show_calendar", !(appSettings.fitness?.show_calendar === true))
            }
          />
          <SettingsToggleRow
            title="Data Snapshots"
            description="Show data snapshots section by default."
            enabled={appSettings.data?.show_snapshots === true}
            onToggle={() =>
              void updateAppToggle("data", "show_snapshots", !(appSettings.data?.show_snapshots === true))
            }
            isLast
          />
          </SettingsGroup>
        </div>
        <div id="settings-apps-home">
          <SettingsGroup title="Home Hub">
            <SettingsToggleRow
              title="Show Quick Actions"
              description="Display sticky Continue / Fitness / Settings actions on mobile."
              enabled={appSettings.home?.show_quick_actions !== false}
              onToggle={() =>
                void updateAppToggle(
                  "home",
                  "show_quick_actions",
                  !(appSettings.home?.show_quick_actions !== false)
                )
              }
            />
            <SettingsToggleRow
              title="Show Ops Chip"
              description="Display compact sync and automation status chip on home."
              enabled={
                typeof appSettings.home?.show_ops_chip === "boolean"
                  ? appSettings.home.show_ops_chip
                  : appSettings.home?.show_sync_status !== false
              }
              onToggle={() =>
                void updateAppToggle(
                  "home",
                  "show_ops_chip",
                  !(
                    typeof appSettings.home?.show_ops_chip === "boolean"
                      ? appSettings.home.show_ops_chip
                      : appSettings.home?.show_sync_status !== false
                  )
                )
              }
            />
            <div className="space-y-2 border-t border-white/10 px-4 py-3">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">Home density</div>
              <Select
                value={appSettings.home?.density === "compact" ? "compact" : "comfortable"}
                onValueChange={(value) => void updateHomeSettingValue({ density: value })}
              >
                <SelectTrigger className="border-white/15 bg-black">
                  <SelectValue placeholder="Select density" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="compact">Compact</SelectItem>
                  <SelectItem value="comfortable">Comfortable</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 border-t border-white/10 px-4 py-3">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">Pinned modules</div>
              <p className="text-xs text-muted-foreground">Set the three primary module shortcuts on home.</p>
              <div className="space-y-2">
                {homePinnedModules.map((moduleId, index) => (
                  <div key={`${moduleId}-${index}`} className="grid grid-cols-[72px_1fr] items-center gap-2">
                    <div className="text-xs text-muted-foreground">Slot {index + 1}</div>
                    <Select
                      value={moduleId}
                      onValueChange={(value) => void setPinnedModuleAtIndex(index, value as HomeModuleId)}
                    >
                      <SelectTrigger className="border-white/15 bg-black">
                        <SelectValue placeholder="Select module" />
                      </SelectTrigger>
                      <SelectContent>
                        {homeModuleOrder.map((option) => (
                          <SelectItem key={option} value={option}>
                            {HOME_MODULE_LABELS[option]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </div>
          </SettingsGroup>
        </div>
        <div id="settings-apps-data-charts">
          <SettingsGroup title="Data Views">
            <div className="space-y-3 px-4 py-4">
              <p className="text-xs text-muted-foreground">Reorder tabs and toggle optional charts.</p>
              {analyticsLoading ? (
                <div className="text-sm text-muted-foreground">Loading data view preferences...</div>
              ) : analyticsError ? (
                <div className="text-sm text-destructive">{analyticsError}</div>
              ) : dataTabCharts.length === 0 ? (
                <div className="text-sm text-muted-foreground">No data views are available yet.</div>
              ) : (
                <div className="space-y-2">
                  <div className="overflow-hidden rounded-lg border border-white/10 bg-black/75">
                    {dataTabCharts.map((chart, index) => (
                      <div
                        key={chart.chartId}
                        className={cn(
                          "grid grid-cols-[1fr_auto] items-center gap-2 px-2 py-2",
                          index < dataTabCharts.length - 1 && "border-b border-white/10"
                        )}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm text-foreground">
                            {index + 1}. {chart.title}
                          </div>
                          {!chart.enabled ? <div className="text-[11px] text-muted-foreground">Hidden</div> : null}
                        </div>
                        <div className="flex items-center gap-0.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleChartMove(chart.chartId, "up")}
                            disabled={index === 0 || analyticsPendingKey !== null}
                            className="h-11 w-11 px-0"
                            aria-label={`Move ${chart.title} earlier`}
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleChartMove(chart.chartId, "down")}
                            disabled={index === dataTabCharts.length - 1 || analyticsPendingKey !== null}
                            className="h-11 w-11 px-0"
                            aria-label={`Move ${chart.title} later`}
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleChartToggle(chart.chartId, !chart.enabled)}
                            disabled={analyticsPendingKey !== null}
                            className={cn(
                              "h-11 w-11 px-0",
                              chart.enabled
                                ? "text-emerald-300 hover:text-emerald-200"
                                : "text-muted-foreground hover:text-foreground"
                            )}
                            aria-label={`${chart.enabled ? "Hide" : "Show"} ${chart.title}`}
                          >
                            {chart.enabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                  {dataOptionalCharts.length > 0 ? (
                    <div className="overflow-hidden rounded-lg border border-white/10 bg-black/60">
                      {dataOptionalCharts.map((chart, index) => (
                        <div
                          key={chart.chartId}
                          className={cn(
                            "grid grid-cols-[1fr_auto] items-center gap-2 px-2 py-2",
                            index < dataOptionalCharts.length - 1 && "border-b border-white/10"
                          )}
                        >
                          <div className="min-w-0">
                            <div className="truncate text-sm text-foreground">{chart.title}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {chart.enabled ? "Visible" : "Hidden"} · {chart.section.replace(/_/g, " ")}
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleChartToggle(chart.chartId, !chart.enabled)}
                            disabled={analyticsPendingKey !== null}
                            className={cn(
                              "h-11 w-11 px-0",
                              chart.enabled
                                ? "text-emerald-300 hover:text-emerald-200"
                                : "text-muted-foreground hover:text-foreground"
                            )}
                            aria-label={`${chart.enabled ? "Hide" : "Show"} ${chart.title}`}
                          >
                            {chart.enabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                          </Button>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </SettingsGroup>
        </div>
        <div id="settings-apps-data-overlays">
          <SettingsGroup title="Supercalendar Overlays">
            <div className="space-y-3 px-4 py-4">
              <p className="text-xs text-muted-foreground">
                Controls supercalendar overlay order and visibility.
              </p>
              {analyticsLoading ? (
                <div className="text-sm text-muted-foreground">Loading overlay preferences...</div>
              ) : analyticsError ? (
                <div className="text-sm text-destructive">{analyticsError}</div>
              ) : analyticsOverlays.length === 0 ? (
                <div className="text-sm text-muted-foreground">No overlays found.</div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-xl border border-white/10 bg-black/70 px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Current overlay order</div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {analyticsOverlays
                        .filter((overlay) => overlay.enabled)
                        .map((overlay, index) => (
                          <span
                            key={`overlay-order-${overlay.overlayId}`}
                            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/60 px-2 py-0.5 text-[11px] text-foreground/90"
                          >
                            <span className="text-muted-foreground">{index + 1}.</span>
                            {overlay.label}
                          </span>
                        ))}
                    </div>
                  </div>
                  {analyticsOverlays.map((overlay, index) => (
                    <div key={overlay.overlayId} className="rounded-xl border border-white/10 bg-black px-3 py-3">
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-white/15 bg-black/80 px-1 text-[10px] text-muted-foreground">
                                {index + 1}
                              </span>
                              <div className="truncate text-sm text-foreground">{overlay.label}</div>
                            </div>
                            <div className="truncate text-xs text-muted-foreground">{overlay.overlayId}</div>
                          </div>
                          <Button
                            type="button"
                            variant={overlay.enabled ? "secondary" : "outline"}
                            size="sm"
                            onClick={() => void handleOverlayToggle(overlay.overlayId, !overlay.enabled)}
                            disabled={analyticsPendingKey !== null}
                            className="h-11 min-w-[96px]"
                          >
                            {overlay.enabled ? (
                              <>
                                <Eye className="mr-1 h-3.5 w-3.5" />
                                Visible
                              </>
                            ) : (
                              <>
                                <EyeOff className="mr-1 h-3.5 w-3.5" />
                                Hidden
                              </>
                            )}
                          </Button>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void handleOverlayMove(overlay.overlayId, "up")}
                            disabled={index === 0 || analyticsPendingKey !== null}
                            className="h-11"
                          >
                            <ArrowUp className="mr-1 h-3.5 w-3.5" />
                            Earlier
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void handleOverlayMove(overlay.overlayId, "down")}
                            disabled={index === analyticsOverlays.length - 1 || analyticsPendingKey !== null}
                            className="h-11"
                          >
                            <ArrowDown className="mr-1 h-3.5 w-3.5" />
                            Later
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {analyticsStatus ? (
                <div className={`text-xs ${analyticsStatus.success ? "text-emerald-400" : "text-destructive"}`}>
                  {analyticsStatus.message}
                </div>
              ) : null}
            </div>
          </SettingsGroup>
        </div>
        <div id="settings-apps-ai">
          <SettingsGroup title="AI Helpers">
            <div className="space-y-4 px-4 py-4">
              <AiDomainSettingsCard
                appKey="places"
                title="Places AI prompt"
                description="Controls the compact score-drafting helper for new and existing place entries."
              />
              <AiDomainSettingsCard
                appKey="cars"
                title="Cars AI prompt"
                description="Save the Cars prompt here now so the upcoming assistant has its own separate taste instructions."
              />
            </div>
          </SettingsGroup>
        </div>
        <div id="settings-apps-tools">
          <SettingsGroup>
          <SettingsRow
            title="Reset Home Overrides"
            description="Return home dashboard settings to defaults."
            onClick={() => void resetSettings("home")}
          />
          <SettingsRow
            title="Reset Data Overrides"
            description="Return chart settings to global defaults."
            onClick={() => void resetSettings("data")}
          />
          <SettingsRow
            title="Reset Data View + Overlay Preferences"
            description="Clear Part 5 chart and overlay user overrides."
            onClick={() => void handleResetDataAnalytics()}
          />
          <SettingsRow title="Places App" description="Open dedicated Places manager." trailing={<Link href="/places" className="text-[hsl(var(--magenta))]">Open</Link>} isLast />
          </SettingsGroup>
        </div>
      </div>
    )
  }

  if (scope === "daily") {
    return (
      <div className="space-y-4">
        {sectionNavItems.length > 1 ? (
          <div className="sticky top-14 z-10 -mx-1 rounded-xl border border-white/10 bg-black/95 px-2 py-2 backdrop-blur">
            <div className="flex flex-wrap gap-2">
              {sectionNavItems.map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  className={cn(
                    "border-white/15 bg-black/60",
                    activeSectionId === item.id && "border-[hsl(var(--magenta))]/60 bg-[hsl(var(--magenta))]/15"
                  )}
                  onClick={() => scrollToSection(item.id)}
                >
                  {item.label}
                </Button>
              ))}
            </div>
          </div>
        ) : null}
        {commonWarnings}
        <div id="settings-daily-core">
          <SettingsGroup title="Daily Core" className={sectionHighlightClass("core")}>
            <SettingsToggleRow
              title="Vice Mode"
              description="Hide substances and vices in Daily surfaces."
              enabled={viceModeEnabled}
              disabled={isLoading}
              onToggle={() => setViceModeEnabled(!viceModeEnabled)}
            />
            <SettingsToggleRow
              title="Daily Oura Panel"
              description="Show the Oura summary module in Daily."
              enabled={appSettings.daily?.show_oura_panel === true}
              onToggle={() =>
                void updateAppToggle("daily", "show_oura_panel", !(appSettings.daily?.show_oura_panel === true))
              }
              isLast
            />
          </SettingsGroup>
        </div>

        <div id="settings-daily-supplements">
          <SettingsGroup title="Daily Supplements" className={sectionHighlightClass("supplements")}>
            <SupplementDefinitionsEditor
              value={supplementDefinitions}
              onSave={async (next) => {
                const saved = await replaceDailySupplementDefinitions(next)
                setSupplementDefinitions(saved)
              }}
            />
          </SettingsGroup>
        </div>

        <div id="settings-daily-mind">
          <SettingsGroup title="Daily Mind" className={sectionHighlightClass("mind")}>
            <SimpleDefinitionEditor
              title="Mind descriptor vocabulary"
              description="Seed the quicker reflection system with words you actually use."
              addLabel="Add descriptor"
              value={dailySettings.mindDescriptors}
              onSave={(next) => updateDailySettingValue({ mind_descriptors: next })}
            />
          </SettingsGroup>
        </div>

        <div id="settings-daily-body">
          <SettingsGroup title="Daily Body" className={sectionHighlightClass("body")}>
            <SymptomDefinitionsEditor
              value={dailySettings.symptomDefinitions}
              onSave={(next) => updateDailySettingValue({ symptom_definitions: next })}
            />
          </SettingsGroup>
        </div>

        <div id="settings-daily-context">
          <SettingsGroup title="Daily Context" className={sectionHighlightClass("context")}>
            <SimpleDefinitionEditor
              title="Context tag vocabulary"
              description="Keep lightweight life-context tags configurable instead of hardcoding them."
              addLabel="Add context tag"
              value={dailySettings.contextTags}
              onSave={(next) => updateDailySettingValue({ context_tags: next })}
            />
          </SettingsGroup>
        </div>

        <div id="settings-daily-travel">
          <SettingsGroup title="Daily Travel" className={sectionHighlightClass("travel")}>
            <SettingsToggleRow
              title="Show Travel Summary"
              description="Keep travel summaries visible in Daily while editing stays in Travel."
              enabled={dailySettings.showTravelSummary}
              onToggle={() => void updateDailySettingValue({ show_travel_summary: !dailySettings.showTravelSummary })}
              isLast
            />
          </SettingsGroup>
        </div>

        <div id="settings-daily-intake">
          <SettingsGroup title="Daily Intake" className={sectionHighlightClass("intake")}>
            <SettingsToggleRow
              title="Calorie Tracking"
              description="Show protein/calorie fields."
              enabled={calorieTrackingEnabled}
              disabled={isLoading}
              onToggle={() => setCalorieTrackingEnabled(!calorieTrackingEnabled)}
            />
            <SettingsToggleRow
              title="Appetite Tracking"
              description="Show appetite slider in Daily."
              enabled={appetiteTrackingEnabled}
              disabled={isLoading}
              onToggle={() => setAppetiteTrackingEnabled(!appetiteTrackingEnabled)}
            />
            <SettingsToggleRow
              title="Social Media Tracking"
              description="Show social usage slider in Daily."
              enabled={socialMediaTrackingEnabled}
              disabled={isLoading}
              onToggle={() => setSocialMediaTrackingEnabled(!socialMediaTrackingEnabled)}
              isLast
            />
          </SettingsGroup>
        </div>

        <div id="settings-daily-sync">
          <SettingsGroup title="Daily Sync" className={sectionHighlightClass("sync")}>
            <div className="space-y-3 px-4 py-4">
              <div className="text-sm text-muted-foreground">Oura integration and token health.</div>
              {isOuraLoading ? (
                <div className="text-sm text-muted-foreground">Loading Oura status...</div>
              ) : ouraStatus?.connected ? (
                <div className="space-y-2 text-sm text-muted-foreground">
                  <div>Connected</div>
                  <div>Last sync: {formatTimestamp(ouraStatus.lastSyncAt)}</div>
                  <div>Token expires: {formatTimestamp(ouraStatus.expiresAt)}</div>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild variant="secondary">
                      <Link href="/api/oura/connect">Reconnect</Link>
                    </Button>
                    <Button variant="destructive" onClick={handleDisconnectOura} disabled={isOuraDisconnecting}>
                      {isOuraDisconnecting ? "Disconnecting..." : "Disconnect"}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2 text-sm text-muted-foreground">
                  <div>Not connected.</div>
                  <Button asChild variant="secondary">
                    <Link href="/api/oura/connect">Connect Oura</Link>
                  </Button>
                </div>
              )}
              {ouraStatusError ? <div className="text-xs text-destructive">{ouraStatusError}</div> : null}
            </div>
          </SettingsGroup>
        </div>
      </div>
    )
  }

  if (scope === "fitness") {
    return (
      <div className="space-y-4">
        {commonWarnings}
        <div id="settings-fitness-measurement">
          <SettingsGroup title="Measurement Profiles">
          <div className="space-y-3 px-4 py-4">
            <div className="grid gap-3 sm:grid-cols-[1fr_220px_auto] sm:items-end">
              <div className="space-y-1.5">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Profile name</div>
                <Input
                  value={profileNameInput}
                  onChange={(event) => setProfileNameInput(event.target.value)}
                  placeholder="Example: Cable stack lbs"
                  className="border-white/15 bg-black"
                />
              </div>
              <div className="space-y-1.5">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Input kind</div>
                <Select value={profileKindInput} onValueChange={(value) => setProfileKindInput(value as FitnessMeasurementInputKind)}>
                  <SelectTrigger className="border-white/15 bg-black">
                    <SelectValue placeholder="Select input kind" />
                  </SelectTrigger>
                  <SelectContent>
                    {FITNESS_MEASUREMENT_KIND_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={handleCreateMeasurementProfile} disabled={isSavingProfile}>
                {isSavingProfile ? "Saving..." : "Add profile"}
              </Button>
            </div>

            {measurementProfilesLoading ? (
              <div className="text-sm text-muted-foreground">Loading profiles...</div>
            ) : measurementProfilesError ? (
              <div className="text-sm text-destructive">{measurementProfilesError}</div>
            ) : measurementProfiles.length === 0 ? (
              <div className="text-sm text-muted-foreground">No measurement profiles yet.</div>
            ) : (
              <div className="space-y-2">
                {measurementProfiles.map((profile) => (
                  <div key={profile.id} className="rounded-xl border border-white/10 bg-black px-3 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-sm text-foreground">{profile.name}</div>
                        <div className="truncate text-xs text-muted-foreground">
                          {profile.profile_key} · {profile.input_kind}
                        </div>
                      </div>
                      {profile.is_system ? (
                        <span className="rounded-full border border-white/15 px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                          System
                        </span>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleDeleteMeasurementProfile(profile.id)}
                          disabled={deletingProfileId === profile.id}
                        >
                          {deletingProfileId === profile.id ? "Removing..." : "Delete"}
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {profileStatus ? (
              <div className={`text-xs ${profileStatus.success ? "text-emerald-400" : "text-destructive"}`}>
                {profileStatus.message}
              </div>
            ) : null}
          </div>
          </SettingsGroup>
        </div>
      </div>
    )
  }

  if (scope === "automation") {
    return (
      <div className="space-y-4">
        {sectionNavItems.length > 1 ? (
          <div className="sticky top-14 z-10 -mx-1 rounded-xl border border-white/10 bg-black/95 px-2 py-2 backdrop-blur">
            <div className="flex flex-wrap gap-2">
              {sectionNavItems.map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  className={cn(
                    "border-white/15 bg-black/60",
                    activeSectionId === item.id && "border-[hsl(var(--magenta))]/60 bg-[hsl(var(--magenta))]/15"
                  )}
                  onClick={() => scrollToSection(item.id)}
                >
                  {item.label}
                </Button>
              ))}
            </div>
          </div>
        ) : null}
        <div id="settings-automation-notifications">
          <SettingsGroup title="Notifications">
          <div className="space-y-3 px-4 py-4">
            <Button onClick={sendTestNotification} disabled={isSending} className="gap-2">
              <Send className="h-4 w-4" />
              {isSending ? "Sending..." : "Send test message"}
            </Button>
            {notificationStatus ? (
              <div className={`text-sm ${notificationStatus.success ? "text-emerald-400" : "text-destructive"}`}>
                {notificationStatus.message}
              </div>
            ) : null}
          </div>
          </SettingsGroup>
        </div>

        <div id="settings-automation-cron">
          <SettingsGroup title="Cron Tests">
          <div className="space-y-3 px-4 py-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2 rounded-xl border border-white/10 bg-black p-3">
                <div className="text-sm font-medium">Localhost</div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    className="gap-2"
                    onClick={() => runCronTest("local", "oura")}
                    disabled={cronPendingKey === "local-oura"}
                  >
                    <Play className="h-4 w-4" />
                    {cronPendingKey === "local-oura" ? "Running..." : "Oura sync"}
                  </Button>
                  <Button
                    variant="secondary"
                    className="gap-2"
                    onClick={() => runCronTest("local", "assessment")}
                    disabled={cronPendingKey === "local-assessment"}
                  >
                    <Play className="h-4 w-4" />
                    {cronPendingKey === "local-assessment" ? "Running..." : "Telegram assessment"}
                  </Button>
                </div>
              </div>
              <div className="space-y-2 rounded-xl border border-white/10 bg-black p-3">
                <div className="text-sm font-medium">Main</div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    className="gap-2"
                    onClick={() => runCronTest("main", "oura")}
                    disabled={cronPendingKey === "main-oura"}
                  >
                    <Play className="h-4 w-4" />
                    {cronPendingKey === "main-oura" ? "Running..." : "Oura sync"}
                  </Button>
                  <Button
                    variant="secondary"
                    className="gap-2"
                    onClick={() => runCronTest("main", "assessment")}
                    disabled={cronPendingKey === "main-assessment"}
                  >
                    <Play className="h-4 w-4" />
                    {cronPendingKey === "main-assessment" ? "Running..." : "Telegram assessment"}
                  </Button>
                </div>
              </div>
            </div>
            {cronStatus ? (
              <div className="space-y-1">
                <div className={`text-sm ${cronStatus.success ? "text-emerald-400" : "text-destructive"}`}>
                  {cronStatus.message}
                  {typeof cronStatus.status === "number" ? ` (status ${cronStatus.status})` : ""}
                </div>
                {cronStatus.url ? <div className="break-all text-xs text-muted-foreground">{cronStatus.url}</div> : null}
              </div>
            ) : null}
          </div>
          </SettingsGroup>
        </div>

        <div id="settings-automation-performance">
          <SettingsGroup title="Performance">
          <div className="space-y-3 px-4 py-4">
            <div className="rounded-xl border border-white/10 bg-black p-3 text-sm text-muted-foreground">
              Capture route perf samples from this device and review p50/p95 timing in the dashboard.
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant={perfUploadEnabled ? "default" : "outline"} onClick={togglePerfUpload}>
                {perfUploadEnabled ? "Capture enabled" : "Enable capture"}
              </Button>
              <Button asChild variant="secondary">
                <Link href="/perf">Open perf dashboard</Link>
              </Button>
            </div>
          </div>
          </SettingsGroup>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div id="settings-account-session">
      <SettingsGroup title="Account">
        <div className="px-4 py-4 text-sm text-muted-foreground">Sign out of Life HQ on this device.</div>
        <div className="border-t border-white/10 px-4 py-3">
          <Button variant="destructive" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </SettingsGroup>
      </div>
    </div>
  )
}
