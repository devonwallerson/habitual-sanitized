import fs from "fs"
import path from "path"
import publicConfig from "@/config/habitual.public.json"
import type { HabitualConfig } from "@/lib/config/types"

const privateConfigPath = path.join(process.cwd(), "config/habitual.private.json")

export function loadServerConfig(): HabitualConfig {
  const fallbackConfig = publicConfig as HabitualConfig
  const envConfig = process.env.HABITUAL_PRIVATE_CONFIG
  if (envConfig) {
    try {
      const parsed = JSON.parse(envConfig) as Partial<HabitualConfig>
      return {
        ...fallbackConfig,
        ...parsed,
        events: parsed.events ?? fallbackConfig.events,
        moods: parsed.moods ?? fallbackConfig.moods,
        symptoms: parsed.symptoms ?? fallbackConfig.symptoms,
        thoughts: parsed.thoughts ?? fallbackConfig.thoughts,
      }
    } catch (error) {
      console.warn("Failed to parse HABITUAL_PRIVATE_CONFIG, falling back.", error)
    }
  }

  if (fs.existsSync(privateConfigPath)) {
    try {
      const raw = fs.readFileSync(privateConfigPath, "utf8")
      const parsed = JSON.parse(raw) as Partial<HabitualConfig>
      return {
        ...fallbackConfig,
        ...parsed,
        events: parsed.events ?? fallbackConfig.events,
        moods: parsed.moods ?? fallbackConfig.moods,
        symptoms: parsed.symptoms ?? fallbackConfig.symptoms,
        thoughts: parsed.thoughts ?? fallbackConfig.thoughts,
      }
    } catch (error) {
      console.warn("Failed to load private config, using public config.", error)
    }
  }

  return fallbackConfig
}
