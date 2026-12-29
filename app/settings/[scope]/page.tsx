import { Suspense } from "react"
import { notFound } from "next/navigation"
import { AppShell } from "@/components/ui/app-shell"
import { PageHeader } from "@/components/ui/page-header"
import { SettingsScopePageContent } from "@/components/settings/settings-scope-page-content"
import { APP_BRAND } from "@/lib/brand"
import { isSettingsScope } from "@/lib/settings"

export default function SettingsScopePage({ params }: { params: { scope: string } }) {
  if (!isSettingsScope(params.scope)) {
    notFound()
  }

  return (
    <Suspense
      fallback={
        <AppShell containerClassName="space-y-4">
          <PageHeader title="Settings" subtitle={APP_BRAND.name} backHref="/settings" />
          <div className="rounded-xl border border-white/10 bg-black/90 px-4 py-3 text-sm text-muted-foreground">
            Loading settings...
          </div>
        </AppShell>
      }
    >
      <SettingsScopePageContent scope={params.scope} />
    </Suspense>
  )
}
