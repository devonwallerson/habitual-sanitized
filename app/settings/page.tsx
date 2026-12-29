"use client"

import { Suspense } from "react"
import { AppShell } from "@/components/ui/app-shell"
import { PageHeader } from "@/components/ui/page-header"
import { SettingsIndexContent } from "@/components/settings/settings-index-content"
import { APP_BRAND } from "@/lib/brand"

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <AppShell containerClassName="space-y-4">
          <PageHeader title="Settings" subtitle={APP_BRAND.name} backHref="/" />
          <div className="rounded-xl border border-white/10 bg-black/90 px-4 py-3 text-sm text-muted-foreground">
            Loading settings...
          </div>
        </AppShell>
      }
    >
      <SettingsIndexContent />
    </Suspense>
  )
}
