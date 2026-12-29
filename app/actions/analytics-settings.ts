"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase-server"
import { createAdminClient } from "@/lib/supabase-admin"
import {
  DATA_CHART_REGISTRY_DEFAULTS,
  DATA_OVERLAY_DEFAULTS,
  type AnalyticsChartPreference,
  type AnalyticsOverlayPreference,
} from "@/lib/analytics-settings"

type AnalyticsChartRegistryRow = {
  chart_id: string
  section: string
  title: string
  description: string | null
  default_enabled: boolean
  default_order: number
  dependencies: unknown
  metadata: unknown
}

type AnalyticsUserChartSettingRow = {
  chart_id: string
  enabled: boolean | null
  display_order: number | null
  options: unknown
}

type AnalyticsOverlayRegistryRow = {
  overlay_id: string
  label: string
  default_enabled: boolean
  default_order: number
  metadata: unknown
}

type AnalyticsUserOverlaySettingRow = {
  overlay_id: string
  enabled: boolean | null
  display_order: number | null
}

const isMissingRelationOrColumn = (error: unknown) => {
  if (!error || typeof error !== "object") return false
  const code = "code" in error ? String((error as { code?: unknown }).code ?? "") : ""
  return code === "42P01" || code === "42703"
}

const isForeignKeyViolation = (error: unknown) => {
  if (!error || typeof error !== "object") return false
  const code = "code" in error ? String((error as { code?: unknown }).code ?? "") : ""
  return code === "23503"
}

const asStringArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === "string")
}

const asRecord = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {}
  return value as Record<string, unknown>
}

const requireUser = async () => {
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  if (error || !user) {
    throw new Error("Not authenticated")
  }
  return { supabase, user }
}

const ensureChartRegistryDefaults = async () => {
  const admin = createAdminClient()
  if (!admin) return
  const { error } = await admin.from("analytics_chart_registry").upsert(
    DATA_CHART_REGISTRY_DEFAULTS.map((row) => ({
      chart_id: row.chartId,
      section: row.section,
      title: row.title,
      description: row.description,
      default_enabled: row.defaultEnabled,
      default_order: row.defaultOrder,
      dependencies: row.dependencies,
      metadata: row.metadata,
    })),
    { onConflict: "chart_id" }
  )
  if (error && !isMissingRelationOrColumn(error)) {
    throw error
  }
}

const ensureOverlayRegistryDefaults = async () => {
  const admin = createAdminClient()
  if (!admin) return
  const { error } = await admin.from("analytics_overlay_registry").upsert(
    DATA_OVERLAY_DEFAULTS.map((row) => ({
      overlay_id: row.overlayId,
      label: row.label,
      default_enabled: row.defaultEnabled,
      default_order: row.defaultOrder,
      metadata: row.metadata,
    })),
    { onConflict: "overlay_id" }
  )
  if (error && !isMissingRelationOrColumn(error)) {
    throw error
  }
}

export async function getAnalyticsPreferences(): Promise<{
  charts: AnalyticsChartPreference[]
  overlays: AnalyticsOverlayPreference[]
}> {
  const { supabase, user } = await requireUser()

  try {
    await Promise.all([ensureChartRegistryDefaults(), ensureOverlayRegistryDefaults()])
  } catch (error) {
    console.error("Failed to seed analytics defaults:", error)
  }

  const [chartRegistryQuery, userChartQuery, overlayRegistryQuery, userOverlayQuery] = await Promise.all([
    supabase
      .from("analytics_chart_registry")
      .select("chart_id, section, title, description, default_enabled, default_order, dependencies, metadata"),
    supabase
      .from("analytics_user_chart_settings")
      .select("chart_id, enabled, display_order, options")
      .eq("user_id", user.id),
    supabase
      .from("analytics_overlay_registry")
      .select("overlay_id, label, default_enabled, default_order, metadata"),
    supabase
      .from("analytics_user_overlay_settings")
      .select("overlay_id, enabled, display_order")
      .eq("user_id", user.id),
  ])

  const chartRegistryRows =
    chartRegistryQuery.error && isMissingRelationOrColumn(chartRegistryQuery.error)
      ? []
      : ((chartRegistryQuery.data ?? []) as AnalyticsChartRegistryRow[])
  const userChartRows =
    userChartQuery.error && isMissingRelationOrColumn(userChartQuery.error)
      ? []
      : ((userChartQuery.data ?? []) as AnalyticsUserChartSettingRow[])
  const overlayRegistryRows =
    overlayRegistryQuery.error && isMissingRelationOrColumn(overlayRegistryQuery.error)
      ? []
      : ((overlayRegistryQuery.data ?? []) as AnalyticsOverlayRegistryRow[])
  const userOverlayRows =
    userOverlayQuery.error && isMissingRelationOrColumn(userOverlayQuery.error)
      ? []
      : ((userOverlayQuery.data ?? []) as AnalyticsUserOverlaySettingRow[])

  if (chartRegistryQuery.error && !isMissingRelationOrColumn(chartRegistryQuery.error)) {
    throw chartRegistryQuery.error
  }
  if (userChartQuery.error && !isMissingRelationOrColumn(userChartQuery.error)) {
    throw userChartQuery.error
  }
  if (overlayRegistryQuery.error && !isMissingRelationOrColumn(overlayRegistryQuery.error)) {
    throw overlayRegistryQuery.error
  }
  if (userOverlayQuery.error && !isMissingRelationOrColumn(userOverlayQuery.error)) {
    throw userOverlayQuery.error
  }

  const resolvedChartRegistry =
    chartRegistryRows.length > 0
      ? chartRegistryRows
      : DATA_CHART_REGISTRY_DEFAULTS.map((row) => ({
          chart_id: row.chartId,
          section: row.section,
          title: row.title,
          description: row.description,
          default_enabled: row.defaultEnabled,
          default_order: row.defaultOrder,
          dependencies: row.dependencies,
          metadata: row.metadata,
        }))
  const resolvedOverlayRegistry =
    overlayRegistryRows.length > 0
      ? overlayRegistryRows
      : DATA_OVERLAY_DEFAULTS.map((row) => ({
          overlay_id: row.overlayId,
          label: row.label,
          default_enabled: row.defaultEnabled,
          default_order: row.defaultOrder,
          metadata: row.metadata,
        }))

  const userChartById = new Map(userChartRows.map((row) => [row.chart_id, row]))
  const userOverlayById = new Map(userOverlayRows.map((row) => [row.overlay_id, row]))

  const charts: AnalyticsChartPreference[] = resolvedChartRegistry
    .map((row) => {
      const userSetting = userChartById.get(row.chart_id)
      const defaultOrder = Number.isFinite(row.default_order) ? row.default_order : 0
      return {
        chartId: row.chart_id,
        section: row.section,
        title: row.title,
        description: row.description,
        defaultEnabled: row.default_enabled,
        defaultOrder,
        enabled: userSetting?.enabled ?? row.default_enabled,
        displayOrder: userSetting?.display_order ?? defaultOrder,
        dependencies: asStringArray(row.dependencies),
        metadata: asRecord(row.metadata),
        options: asRecord(userSetting?.options),
      }
    })
    .sort((a, b) => (a.displayOrder === b.displayOrder ? a.title.localeCompare(b.title) : a.displayOrder - b.displayOrder))

  const overlays: AnalyticsOverlayPreference[] = resolvedOverlayRegistry
    .map((row) => {
      const userSetting = userOverlayById.get(row.overlay_id)
      const defaultOrder = Number.isFinite(row.default_order) ? row.default_order : 0
      return {
        overlayId: row.overlay_id,
        label: row.label,
        defaultEnabled: row.default_enabled,
        defaultOrder,
        enabled: userSetting?.enabled ?? row.default_enabled,
        displayOrder: userSetting?.display_order ?? defaultOrder,
        metadata: asRecord(row.metadata),
      }
    })
    .sort((a, b) => (a.displayOrder === b.displayOrder ? a.label.localeCompare(b.label) : a.displayOrder - b.displayOrder))

  return { charts, overlays }
}

export async function updateAnalyticsChartPreference(
  chartId: string,
  patch: {
    enabled?: boolean
    displayOrder?: number
    options?: Record<string, unknown>
  }
) {
  const { supabase, user } = await requireUser()
  try {
    await ensureChartRegistryDefaults()
  } catch (error) {
    console.error("Failed to ensure chart registry defaults:", error)
  }
  const payload: {
    user_id: string
    chart_id: string
    enabled?: boolean
    display_order?: number
    options?: Record<string, unknown>
  } = {
    user_id: user.id,
    chart_id: chartId,
  }
  if (patch.enabled !== undefined) payload.enabled = patch.enabled
  if (patch.displayOrder !== undefined) payload.display_order = patch.displayOrder
  if (patch.options !== undefined) payload.options = patch.options

  const { error } = await supabase.from("analytics_user_chart_settings").upsert(payload)
  if (error) {
    if (isMissingRelationOrColumn(error)) {
      throw new Error("Analytics settings tables are missing. Run Part 5 SQL first.")
    }
    if (isForeignKeyViolation(error)) {
      throw new Error("Chart registry defaults are missing. Ensure Part 5 SQL has been fully applied.")
    }
    throw error
  }

  revalidatePath("/data")
  revalidatePath("/settings")
  return { success: true, chartId }
}

export async function setAnalyticsChartOrder(chartIds: string[]) {
  const { supabase, user } = await requireUser()
  try {
    await ensureChartRegistryDefaults()
  } catch (error) {
    console.error("Failed to ensure chart registry defaults:", error)
  }
  const deduped = Array.from(new Set(chartIds))
  const { data: existingRows, error: existingError } = await supabase
    .from("analytics_user_chart_settings")
    .select("chart_id, enabled, options")
    .eq("user_id", user.id)
    .in("chart_id", deduped)

  if (existingError && !isMissingRelationOrColumn(existingError)) {
    throw existingError
  }

  const existingById = new Map(
    ((existingRows ?? []) as Array<{ chart_id: string; enabled: boolean | null; options: unknown }>).map((row) => [
      row.chart_id,
      row,
    ])
  )
  const payload = deduped.map((chartId, index) => {
    const existing = existingById.get(chartId)
    return {
      user_id: user.id,
      chart_id: chartId,
      enabled: existing?.enabled ?? null,
      display_order: (index + 1) * 10,
      options: asRecord(existing?.options),
    }
  })

  const { error } = await supabase.from("analytics_user_chart_settings").upsert(payload)
  if (error) {
    if (isMissingRelationOrColumn(error)) {
      throw new Error("Analytics settings tables are missing. Run Part 5 SQL first.")
    }
    if (isForeignKeyViolation(error)) {
      throw new Error("Chart registry defaults are missing. Ensure Part 5 SQL has been fully applied.")
    }
    throw error
  }

  revalidatePath("/data")
  revalidatePath("/settings")
  return { success: true }
}

export async function resetAnalyticsChartPreferences() {
  const { supabase, user } = await requireUser()
  const { error } = await supabase.from("analytics_user_chart_settings").delete().eq("user_id", user.id)
  if (error) {
    if (isMissingRelationOrColumn(error)) {
      throw new Error("Analytics settings tables are missing. Run Part 5 SQL first.")
    }
    throw error
  }
  revalidatePath("/data")
  revalidatePath("/settings")
  return { success: true }
}

export async function updateAnalyticsOverlayPreference(
  overlayId: string,
  patch: {
    enabled?: boolean
    displayOrder?: number
  }
) {
  const { supabase, user } = await requireUser()
  try {
    await ensureOverlayRegistryDefaults()
  } catch (error) {
    console.error("Failed to ensure overlay registry defaults:", error)
  }
  const payload: {
    user_id: string
    overlay_id: string
    enabled?: boolean
    display_order?: number
  } = {
    user_id: user.id,
    overlay_id: overlayId,
  }
  if (patch.enabled !== undefined) payload.enabled = patch.enabled
  if (patch.displayOrder !== undefined) payload.display_order = patch.displayOrder

  const { error } = await supabase.from("analytics_user_overlay_settings").upsert(payload)
  if (error) {
    if (isMissingRelationOrColumn(error)) {
      throw new Error("Analytics overlay tables are missing. Run Part 5 SQL first.")
    }
    if (isForeignKeyViolation(error)) {
      throw new Error("Overlay registry defaults are missing. Ensure Part 5 SQL has been fully applied.")
    }
    throw error
  }

  revalidatePath("/data")
  revalidatePath("/settings")
  return { success: true, overlayId }
}

export async function setAnalyticsOverlayOrder(overlayIds: string[]) {
  const { supabase, user } = await requireUser()
  try {
    await ensureOverlayRegistryDefaults()
  } catch (error) {
    console.error("Failed to ensure overlay registry defaults:", error)
  }
  const deduped = Array.from(new Set(overlayIds))
  const { data: existingRows, error: existingError } = await supabase
    .from("analytics_user_overlay_settings")
    .select("overlay_id, enabled")
    .eq("user_id", user.id)
    .in("overlay_id", deduped)

  if (existingError && !isMissingRelationOrColumn(existingError)) {
    throw existingError
  }

  const existingById = new Map(
    ((existingRows ?? []) as Array<{ overlay_id: string; enabled: boolean | null }>).map((row) => [row.overlay_id, row])
  )
  const payload = deduped.map((overlayId, index) => {
    const existing = existingById.get(overlayId)
    return {
      user_id: user.id,
      overlay_id: overlayId,
      enabled: existing?.enabled ?? null,
      display_order: (index + 1) * 10,
    }
  })

  const { error } = await supabase.from("analytics_user_overlay_settings").upsert(payload)
  if (error) {
    if (isMissingRelationOrColumn(error)) {
      throw new Error("Analytics overlay tables are missing. Run Part 5 SQL first.")
    }
    if (isForeignKeyViolation(error)) {
      throw new Error("Overlay registry defaults are missing. Ensure Part 5 SQL has been fully applied.")
    }
    throw error
  }

  revalidatePath("/data")
  revalidatePath("/settings")
  return { success: true }
}

export async function resetAnalyticsOverlayPreferences() {
  const { supabase, user } = await requireUser()
  const { error } = await supabase.from("analytics_user_overlay_settings").delete().eq("user_id", user.id)
  if (error) {
    if (isMissingRelationOrColumn(error)) {
      throw new Error("Analytics overlay tables are missing. Run Part 5 SQL first.")
    }
    throw error
  }
  revalidatePath("/data")
  revalidatePath("/settings")
  return { success: true }
}
