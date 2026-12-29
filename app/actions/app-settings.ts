"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase-server"
import {
  APP_KEYS,
  APP_SETTINGS_FALLBACKS,
  isAppKey,
  mergeAppSettings,
  type AppKey,
  type AppSettingsBundle,
  type AppSettingsValue,
} from "@/lib/app-settings"

type AppDefaultsRow = {
  app_key: string
  settings: AppSettingsValue | null
}

type UserAppRow = {
  app_key: string
  settings: AppSettingsValue | null
}

const isMissingRelationOrColumn = (error: unknown) => {
  if (!error || typeof error !== "object") return false
  const code = "code" in error ? String((error as { code?: unknown }).code ?? "") : ""
  return code === "42P01" || code === "42703"
}

const isMissingAppDefaultsKey = (error: unknown) => {
  if (!error || typeof error !== "object") return false
  const code = "code" in error ? String((error as { code?: unknown }).code ?? "") : ""
  const constraint =
    "constraint" in error ? String((error as { constraint?: unknown }).constraint ?? "") : ""
  return code === "23503" && constraint === "user_app_settings_app_key_fkey"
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

const fallbackBundle = (): AppSettingsBundle => ({
  daily: { ...APP_SETTINGS_FALLBACKS.daily },
  fitness: { ...APP_SETTINGS_FALLBACKS.fitness },
  data: { ...APP_SETTINGS_FALLBACKS.data },
  home: { ...APP_SETTINGS_FALLBACKS.home },
  ui: { ...APP_SETTINGS_FALLBACKS.ui },
  places: { ...APP_SETTINGS_FALLBACKS.places },
  cars: { ...APP_SETTINGS_FALLBACKS.cars },
})

export async function getAppSettingsBundle(): Promise<AppSettingsBundle> {
  const { supabase, user } = await requireUser()

  const bundle = fallbackBundle()

  const defaultsQuery = await supabase
    .from("app_settings_defaults")
    .select("app_key, settings")
    .in("app_key", [...APP_KEYS])

  if (!defaultsQuery.error) {
    ;((defaultsQuery.data ?? []) as AppDefaultsRow[]).forEach((row) => {
      if (!isAppKey(row.app_key)) return
      bundle[row.app_key] = mergeAppSettings(bundle[row.app_key], row.settings ?? {})
    })
  } else if (!isMissingRelationOrColumn(defaultsQuery.error)) {
    throw defaultsQuery.error
  }

  const userQuery = await supabase
    .from("user_app_settings")
    .select("app_key, settings")
    .eq("user_id", user.id)
    .in("app_key", [...APP_KEYS])

  if (!userQuery.error) {
    ;((userQuery.data ?? []) as UserAppRow[]).forEach((row) => {
      if (!isAppKey(row.app_key)) return
      bundle[row.app_key] = mergeAppSettings(bundle[row.app_key], row.settings ?? {})
    })
  } else if (!isMissingRelationOrColumn(userQuery.error)) {
    throw userQuery.error
  }

  return bundle
}

export async function getAppSettings(appKey: AppKey): Promise<AppSettingsValue> {
  const bundle = await getAppSettingsBundle()
  return bundle[appKey]
}

export async function updateUserAppSettings(appKey: AppKey, patch: AppSettingsValue) {
  const { supabase, user } = await requireUser()
  const current = await getAppSettings(appKey)
  const nextSettings = mergeAppSettings(current, patch)

  const { error } = await supabase.from("user_app_settings").upsert({
    user_id: user.id,
    app_key: appKey,
    settings: nextSettings,
  })

  if (error) {
    if (isMissingRelationOrColumn(error)) {
      throw new Error("App settings tables are missing. Run Part 2 SQL first.")
    }
    if (isMissingAppDefaultsKey(error)) {
      throw new Error("App settings defaults are missing for this app key. Run supabase-app-settings-ai.sql.")
    }
    throw error
  }

  revalidatePath("/settings")
  return { success: true, appKey, settings: nextSettings }
}

export async function resetUserAppSettings(appKey: AppKey) {
  const { supabase, user } = await requireUser()
  const { error } = await supabase
    .from("user_app_settings")
    .delete()
    .eq("user_id", user.id)
    .eq("app_key", appKey)

  if (error) {
    if (isMissingRelationOrColumn(error)) {
      throw new Error("App settings tables are missing. Run Part 2 SQL first.")
    }
    throw error
  }

  revalidatePath("/settings")
  return { success: true, appKey }
}
