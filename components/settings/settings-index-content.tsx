"use client"

import { useEffect } from "react"
import type { ComponentType } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { AppWindow, Bot, CalendarCheck2, Dumbbell, Shield, UserRound } from "lucide-react"
import { AppShell } from "@/components/ui/app-shell"
import { PageHeader } from "@/components/ui/page-header"
import { SettingsGroup, SettingsRow } from "@/components/settings/settings-primitives"
import { APP_BRAND } from "@/lib/brand"
import { buildScopedSettingsHref, sanitizeReturnTo } from "@/lib/navigation"
import { mapLegacySettingsSection, type SettingsScope } from "@/lib/settings"

const SCOPE_META: Array<{
  scope: SettingsScope
  label: string
  description: string
  icon: ComponentType<{ className?: string }>
}> = [
  {
    scope: "profile",
    label: "Profile",
    description: "Identity, density, accent, timezone",
    icon: UserRound,
  },
  {
    scope: "apps",
    label: "Apps",
    description: "Cross-app defaults and overrides",
    icon: AppWindow,
  },
  {
    scope: "daily",
    label: "Daily",
    description: "Mind/body tracking and Oura",
    icon: CalendarCheck2,
  },
  {
    scope: "fitness",
    label: "Fitness",
    description: "Workout templates and routines",
    icon: Dumbbell,
  },
  {
    scope: "automation",
    label: "Automation",
    description: "Notifications and cron diagnostics",
    icon: Bot,
  },
  {
    scope: "account",
    label: "Account",
    description: "Session and sign-out controls",
    icon: Shield,
  },
]

export function SettingsIndexContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const returnTo = sanitizeReturnTo(searchParams.get("returnTo")) ?? "/"
  const legacySection = mapLegacySettingsSection(searchParams.get("section"))

  useEffect(() => {
    if (!legacySection) return
    const target = buildScopedSettingsHref(returnTo, legacySection.scope, legacySection.subsection)
    router.replace(target)
  }, [legacySection, returnTo, router])

  return (
    <AppShell containerClassName="space-y-4">
      <PageHeader title="Settings" subtitle={APP_BRAND.name} backHref={returnTo} />
      <SettingsGroup title="Settings">
        {SCOPE_META.map((item, index) => (
          <SettingsRow
            key={item.scope}
            icon={item.icon}
            title={item.label}
            description={item.description}
            onClick={() => router.push(buildScopedSettingsHref(returnTo, item.scope))}
            isLast={index === SCOPE_META.length - 1}
          />
        ))}
      </SettingsGroup>
    </AppShell>
  )
}
