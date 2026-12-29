export const SETTINGS_SCOPES = ["profile", "apps", "daily", "fitness", "automation", "account"] as const

export type SettingsScope = (typeof SETTINGS_SCOPES)[number]

export const DAILY_SETTINGS_SUBSECTIONS = [
  "core",
  "supplements",
  "mind",
  "body",
  "context",
  "travel",
  "intake",
  "sync",
] as const

export type DailySettingsSubsection = (typeof DAILY_SETTINGS_SUBSECTIONS)[number]

export const isSettingsScope = (value: string): value is SettingsScope =>
  SETTINGS_SCOPES.includes(value as SettingsScope)

export const normalizeDailySettingsSubsection = (value: string | null): DailySettingsSubsection | null => {
  if (!value) return null
  return DAILY_SETTINGS_SUBSECTIONS.includes(value as DailySettingsSubsection)
    ? (value as DailySettingsSubsection)
    : null
}

export const mapLegacySettingsSection = (
  section: string | null
): { scope: SettingsScope; subsection?: DailySettingsSubsection } | null => {
  if (!section) return null
  if (section === "daily-core") return { scope: "daily", subsection: "core" }
  if (section === "daily-supplements") return { scope: "daily", subsection: "supplements" }
  if (section === "daily-mind") return { scope: "daily", subsection: "mind" }
  if (section === "daily-body") return { scope: "daily", subsection: "body" }
  if (section === "daily-context") return { scope: "daily", subsection: "context" }
  if (section === "daily-travel") return { scope: "daily", subsection: "travel" }
  if (section === "daily-intake") return { scope: "daily", subsection: "intake" }
  if (section === "daily-sync") return { scope: "daily", subsection: "sync" }
  return null
}
