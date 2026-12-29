"use client"

import { Suspense } from "react"
import { usePathname, useSearchParams } from "next/navigation"
import { AppShell } from "@/components/ui/app-shell"
import { PageHeader } from "@/components/ui/page-header"
import { WorkoutTracker } from "@/components/workout-tracker"
import { buildScopedSettingsHref, withReturnTo } from "@/lib/navigation"

function WorkoutsPageClient() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const from = searchParams.get("from")
  const date = searchParams.get("date")
  const backHref = from === "daily" ? `/daily${date ? `?date=${date}` : ""}` : "/"
  const settingsHref = buildScopedSettingsHref(withReturnTo(pathname, searchParams), "fitness", undefined, {
    fromApp: true,
  })

  return (
    <AppShell>
      <PageHeader title="Fitness" backHref={backHref} settingsHref={settingsHref} />
      <WorkoutTracker />
    </AppShell>
  )
}

export default function WorkoutsPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-background">
          <div className="container mx-auto px-2 sm:px-4 py-4 sm:py-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
            <div className="rounded-xl border border-white/10 bg-black/70 p-4 text-sm text-muted-foreground">
              Loading workouts...
            </div>
          </div>
        </main>
      }
    >
      <WorkoutsPageClient />
    </Suspense>
  )
}
