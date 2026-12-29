"use client"

import { useSearchParams } from "next/navigation"
import { AppShell } from "@/components/ui/app-shell"
import { PageHeader } from "@/components/ui/page-header"
import { SettingsScopeContent } from "@/components/settings/settings-scope-content"
import { APP_BRAND } from "@/lib/brand"
import { buildSettingsHref, sanitizeReturnTo } from "@/lib/navigation"
import { normalizeDailySettingsSubsection, type SettingsScope } from "@/lib/settings"

const SCOPE_LABEL: Record<SettingsScope, string> = {
  profile: "Profile",
  apps: "Apps",
  daily: "Daily",
  fitness: "Fitness",
  automation: "Automation",
  account: "Account",
}

export function SettingsScopePageContent({ scope }: { scope: SettingsScope }) {
  const searchParams = useSearchParams()
  const returnTo = sanitizeReturnTo(searchParams.get("returnTo")) ?? "/"
  const fromApp = searchParams.get("fromApp") === "1"
  const subsection = normalizeDailySettingsSubsection(searchParams.get("subsection"))
  const settingsIndexHref = buildSettingsHref(returnTo)
  const backHref = fromApp ? returnTo : settingsIndexHref

  return (
    <AppShell containerClassName="space-y-4">
      <PageHeader title={SCOPE_LABEL[scope]} subtitle={APP_BRAND.name} backHref={backHref} />
      <SettingsScopeContent scope={scope} subsection={subsection} />
    </AppShell>
  )
}
