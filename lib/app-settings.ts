import {
  DEFAULT_DAILY_CONTEXT_TAGS,
  DEFAULT_DAILY_MIND_DESCRIPTORS,
  DEFAULT_DAILY_SYMPTOM_DEFINITIONS,
} from "@/lib/daily-settings"
import { DEFAULT_CARS_AI_SETTINGS, DEFAULT_PLACES_AI_SETTINGS } from "@/lib/ai-settings"

export const HOME_MODULE_IDS = [
  "daily",
  "fitness",
  "data",
  "devlog",
  "places",
  "travel",
  "cars",
  "weed",
  "exports",
  "settings",
] as const

export type HomeModuleId = (typeof HOME_MODULE_IDS)[number]
export const HOME_PINNED_MODULE_IDS = ["daily", "fitness", "data"] as const

export const APP_KEYS = ["daily", "fitness", "data", "home", "ui", "places", "cars"] as const
export type AppKey = (typeof APP_KEYS)[number]

export type AppSettingsValue = Record<string, unknown>
export type AppSettingsBundle = Record<AppKey, AppSettingsValue>

export const APP_SETTINGS_FALLBACKS: AppSettingsBundle = {
  daily: {
    layout: "streamlined",
    show_oura_panel: true,
    show_sleep_source_chip: true,
    show_travel_summary: true,
    mind_descriptors: DEFAULT_DAILY_MIND_DESCRIPTORS,
    symptom_definitions: DEFAULT_DAILY_SYMPTOM_DEFINITIONS,
    context_tags: DEFAULT_DAILY_CONTEXT_TAGS,
  },
  fitness: {
    show_calendar: true,
    show_legacy_quick_tag: true,
  },
  data: {
    chart_mode: "guided",
    show_snapshots: true,
  },
  home: {
    layout: "guided_hub",
    show_quick_actions: true,
    show_ops_chip: true,
    density: "comfortable",
    pinned_modules: [...HOME_PINNED_MODULE_IDS],
    module_order: [...HOME_MODULE_IDS],
  },
  ui: {
    theme: "dark",
    accent: "magenta",
  },
  places: {
    ...DEFAULT_PLACES_AI_SETTINGS,
  },
  cars: {
    ...DEFAULT_CARS_AI_SETTINGS,
  },
}

export const isAppKey = (value: string): value is AppKey => APP_KEYS.includes(value as AppKey)

export const mergeAppSettings = (defaults: AppSettingsValue, overrides: AppSettingsValue | null | undefined) => ({
  ...defaults,
  ...(overrides ?? {}),
})
