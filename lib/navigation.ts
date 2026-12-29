import type { ReadonlyURLSearchParams } from "next/navigation"
import type { DailySettingsSubsection, SettingsScope } from "@/lib/settings"

export const sanitizeReturnTo = (value: string | null | undefined) => {
  if (!value) return null
  if (!value.startsWith("/")) return null
  if (value.startsWith("//")) return null
  return value
}

export const withReturnTo = (pathname: string, searchParams?: ReadonlyURLSearchParams | URLSearchParams | null) => {
  const query = searchParams?.toString()
  return query ? `${pathname}?${query}` : pathname
}

export const buildSettingsHref = (returnTo: string) => {
  const safe = sanitizeReturnTo(returnTo) ?? "/"
  return `/settings?returnTo=${encodeURIComponent(safe)}`
}

export const buildScopedSettingsHref = (
  returnTo: string,
  scope: SettingsScope,
  subsection?: DailySettingsSubsection,
  options?: { fromApp?: boolean }
) => {
  const safe = sanitizeReturnTo(returnTo) ?? "/"
  const params = new URLSearchParams()
  params.set("returnTo", safe)
  if (subsection) {
    params.set("subsection", subsection)
  }
  if (options?.fromApp) {
    params.set("fromApp", "1")
  }
  return `/settings/${scope}?${params.toString()}`
}
