"use server"

import { createClient } from "@/lib/supabase-server"
import { revalidatePath } from "next/cache"

export interface UserSettings {
  vice_mode_enabled: boolean
  calorie_tracking_enabled: boolean
  appetite_tracking_enabled: boolean
  social_media_tracking_enabled: boolean
  timezone: string
  profile_mode: "minimal" | "full"
  ui_density: "compact" | "comfortable" | "spacious"
  accent_color: string
}

const DEFAULT_SETTINGS: UserSettings = {
  vice_mode_enabled: false,
  calorie_tracking_enabled: false,
  appetite_tracking_enabled: false,
  social_media_tracking_enabled: false,
  timezone: "America/New_York",
  profile_mode: "minimal",
  ui_density: "comfortable",
  accent_color: "magenta",
}

const isMissingColumnError = (error: unknown) => {
  if (!error || typeof error !== "object") return false
  const code = "code" in error ? String((error as { code?: unknown }).code ?? "") : ""
  return code === "42703"
}

export async function getUserSettings(): Promise<UserSettings> {
  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    return { ...DEFAULT_SETTINGS }
  }

  const { data, error } = await supabase
    .from("user_settings")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle()

  if (error) {
    throw error
  }

  if (!data) {
    const { data: inserted, error: insertError } = await supabase
      .from("user_settings")
      .insert({
        user_id: user.id,
        ...DEFAULT_SETTINGS,
      })
      .select("*")
      .single()

    if (insertError) {
      throw insertError
    }

    return {
      vice_mode_enabled: Boolean(inserted?.vice_mode_enabled),
      calorie_tracking_enabled: inserted?.calorie_tracking_enabled ?? false,
      appetite_tracking_enabled: inserted?.appetite_tracking_enabled ?? false,
      social_media_tracking_enabled: inserted?.social_media_tracking_enabled ?? false,
      timezone:
        typeof inserted?.timezone === "string" && inserted.timezone.length > 0
          ? inserted.timezone
          : DEFAULT_SETTINGS.timezone,
      profile_mode: inserted?.profile_mode === "full" ? "full" : "minimal",
      ui_density:
        inserted?.ui_density === "compact" || inserted?.ui_density === "spacious"
          ? inserted.ui_density
          : "comfortable",
      accent_color:
        typeof inserted?.accent_color === "string" && inserted.accent_color.length > 0
          ? inserted.accent_color
          : DEFAULT_SETTINGS.accent_color,
    }
  }

  return {
    vice_mode_enabled: Boolean(data.vice_mode_enabled),
    calorie_tracking_enabled: data.calorie_tracking_enabled ?? false,
    appetite_tracking_enabled: data.appetite_tracking_enabled ?? false,
    social_media_tracking_enabled: data.social_media_tracking_enabled ?? false,
    timezone:
      typeof data.timezone === "string" && data.timezone.length > 0
        ? data.timezone
        : DEFAULT_SETTINGS.timezone,
    profile_mode: data.profile_mode === "full" ? "full" : "minimal",
    ui_density:
      data.ui_density === "compact" || data.ui_density === "spacious"
        ? data.ui_density
        : "comfortable",
    accent_color:
      typeof data.accent_color === "string" && data.accent_color.length > 0
        ? data.accent_color
        : DEFAULT_SETTINGS.accent_color,
  }
}

export async function updateUserSettings(next: UserSettings) {
  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) {
    throw new Error("Not authenticated")
  }

  const { error } = await supabase
    .from("user_settings")
    .upsert({ user_id: user.id, ...next })

  if (error) {
    if (isMissingColumnError(error)) {
      const fallbackPayload = {
        user_id: user.id,
        vice_mode_enabled: next.vice_mode_enabled,
        calorie_tracking_enabled: next.calorie_tracking_enabled,
        appetite_tracking_enabled: next.appetite_tracking_enabled,
        social_media_tracking_enabled: next.social_media_tracking_enabled,
      }
      const fallbackResult = await supabase.from("user_settings").upsert(fallbackPayload)
      if (fallbackResult.error) {
        throw fallbackResult.error
      }
      revalidatePath("/settings")
      return { success: true, compatibilityMode: true }
    }
    throw error
  }

  revalidatePath("/settings")
  return { success: true }
}
