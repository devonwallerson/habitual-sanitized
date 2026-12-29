"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import useSWR from "swr"
import {
  Archive,
  ArrowRight,
  BarChart3,
  Car,
  ChevronRight,
  ClipboardList,
  Dumbbell,
  Leaf,
  MapPin,
  NotebookText,
  PlaneTakeoff,
  Settings,
  TriangleAlert,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { SelectorSheet } from "@/components/ui/selector-sheet"
import { CalendarModal } from "@/components/calendar-modal"
import { cn } from "@/lib/utils"
import { formatDateForDB } from "@/lib/calendar-utils"
import { getHomeDashboardData } from "@/app/actions/home"
import { trackRouteAsync } from "@/lib/route-perf"
import { APP_BRAND } from "@/lib/brand"
import { HOME_MODULE_IDS, HOME_PINNED_MODULE_IDS, type HomeModuleId } from "@/lib/app-settings"
import { useAppSettings } from "@/components/app-settings-provider"

const MODULE_META: Record<
  HomeModuleId,
  {
    label: string
    subtitle: string
    href: string
    icon: typeof ClipboardList
  }
> = {
  daily: {
    label: "Daily",
    subtitle: "Body + mind log",
    href: "/daily",
    icon: ClipboardList,
  },
  fitness: {
    label: "Fitness",
    subtitle: "Training + recovery",
    href: "/workouts",
    icon: Dumbbell,
  },
  data: {
    label: "Data",
    subtitle: "Analytics + supercalendar",
    href: "/data",
    icon: BarChart3,
  },
  devlog: {
    label: "Devlog",
    subtitle: "Build history",
    href: "/devlog",
    icon: NotebookText,
  },
  places: {
    label: "Places",
    subtitle: "Locations + context",
    href: "/places",
    icon: MapPin,
  },
  travel: {
    label: "Travel",
    subtitle: "Trips + itinerary",
    href: "/travel",
    icon: PlaneTakeoff,
  },
  cars: {
    label: "Cars",
    subtitle: "Garage + diary",
    href: "/cars",
    icon: Car,
  },
  weed: {
    label: "Weed",
    subtitle: "Catalog + usage",
    href: "/weed",
    icon: Leaf,
  },
  exports: {
    label: "Exports",
    subtitle: "Reports + backups",
    href: "/exports",
    icon: Archive,
  },
  settings: {
    label: "Settings",
    subtitle: "System + app config",
    href: "/settings",
    icon: Settings,
  },
}

type HomeDensity = "compact" | "comfortable"

const toRelativeTime = (value: string | null) => {
  if (!value) return "Never"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "Unknown"
  const deltaMs = Date.now() - date.getTime()
  const minutes = Math.floor(deltaMs / 60000)
  if (minutes < 1) return "Just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

const toSortedModuleOrder = (value: unknown): HomeModuleId[] => {
  const configured = Array.isArray(value)
    ? value.filter((item): item is HomeModuleId => typeof item === "string" && item in MODULE_META)
    : []
  const seen = new Set<HomeModuleId>()
  const ordered: HomeModuleId[] = []
  configured.forEach((item) => {
    if (seen.has(item)) return
    seen.add(item)
    ordered.push(item)
  })
  HOME_MODULE_IDS.forEach((item) => {
    if (seen.has(item)) return
    seen.add(item)
    ordered.push(item)
  })
  return ordered
}

const toPinnedModules = (value: unknown, moduleOrder: HomeModuleId[]): HomeModuleId[] => {
  const configured = Array.isArray(value)
    ? value.filter((item): item is HomeModuleId => typeof item === "string" && item in MODULE_META)
    : []
  const seen = new Set<HomeModuleId>()
  const pinned: HomeModuleId[] = []

  configured.forEach((item) => {
    if (seen.has(item)) return
    seen.add(item)
    pinned.push(item)
  })

  moduleOrder.forEach((item) => {
    if (pinned.length >= 3 || seen.has(item)) return
    seen.add(item)
    pinned.push(item)
  })

  HOME_PINNED_MODULE_IDS.forEach((item) => {
    if (pinned.length >= 3 || seen.has(item)) return
    seen.add(item)
    pinned.push(item)
  })

  return pinned.slice(0, 3)
}

export default function HomePage() {
  const router = useRouter()
  const [now, setNow] = useState(() => new Date())
  const [isOpsSheetOpen, setIsOpsSheetOpen] = useState(false)
  const [isCalendarOpen, setIsCalendarOpen] = useState(false)
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined)
  const { settings: appSettings } = useAppSettings()

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000)
    return () => window.clearInterval(timer)
  }, [])

  const todayKey = useMemo(() => formatDateForDB(now), [now])
  const {
    data: dashboard,
    error: dashboardError,
    isLoading: dashboardLoading,
  } = useSWR(
    ["home-dashboard", todayKey],
    () =>
      trackRouteAsync("home", "dashboard-bootstrap", () => getHomeDashboardData(todayKey), {
        date: todayKey,
      }),
    {
      revalidateOnFocus: false,
      dedupingInterval: 45000,
    }
  )

  const homeSettings = appSettings.home ?? {}
  const showQuickActions = homeSettings.show_quick_actions !== false
  const showOpsChip =
    typeof homeSettings.show_ops_chip === "boolean" ? homeSettings.show_ops_chip : homeSettings.show_sync_status !== false
  const homeDensity: HomeDensity = homeSettings.density === "compact" ? "compact" : "comfortable"

  const moduleOrder = useMemo(() => toSortedModuleOrder(homeSettings.module_order), [homeSettings.module_order])
  const pinnedModules = useMemo(
    () => toPinnedModules(homeSettings.pinned_modules, moduleOrder),
    [homeSettings.pinned_modules, moduleOrder]
  )
  const allModules = useMemo(
    () => moduleOrder.filter((moduleId) => !pinnedModules.includes(moduleId)),
    [moduleOrder, pinnedModules]
  )

  const dateLabel = now.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  })
  const timeLabel = now.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  })

  const quickDailyHref = `/daily?date=${todayKey}`
  const quickFitnessHref = `/workouts?date=${todayKey}`

  const continueContextByModule = useMemo(() => {
    const map = new Map<HomeModuleId, string>()
    ;(dashboard?.continueContexts ?? []).forEach((context) => {
      if (!map.has(context.moduleId)) {
        map.set(context.moduleId, context.href)
      }
    })
    return map
  }, [dashboard?.continueContexts])

  const resolveModuleHref = (moduleId: HomeModuleId) => {
    if (moduleId === "daily") return continueContextByModule.get("daily") ?? quickDailyHref
    if (moduleId === "fitness") return continueContextByModule.get("fitness") ?? quickFitnessHref
    if (moduleId === "travel") return `/travel?date=${todayKey}`
    if (moduleId === "data") return continueContextByModule.get("data") ?? "/data?tab=overview"
    return MODULE_META[moduleId].href
  }

  const nextActionHref = dashboard?.nextAction.href ?? quickDailyHref
  const nextActionLabel = dashboard?.nextAction.label ?? "Daily"
  const completionPercent = dashboard?.dailyTriageSummary.completionPercent ?? 0
  const missingFields = dashboard?.triageDetails.missingFields ?? []
  const fitnessTodayState = dashboard?.fitnessTodayState

  const completionToneClass =
    completionPercent >= 80
      ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-200"
      : completionPercent >= 60
        ? "border-amber-300/35 bg-amber-500/12 text-amber-200"
        : "border-rose-400/35 bg-rose-500/12 text-rose-200"

  const workoutStatusToneClass = !fitnessTodayState?.logged
    ? "border-white/15 bg-black/60"
    : fitnessTodayState.quality === "good"
      ? "border-emerald-400/35 bg-emerald-500/10"
      : fitnessTodayState.quality === "mid"
        ? "border-amber-300/35 bg-amber-500/10"
        : fitnessTodayState.quality === "bad"
          ? "border-rose-400/35 bg-rose-500/10"
          : "border-cyan-300/35 bg-cyan-500/10"
  const workoutIconToneClass = !fitnessTodayState?.logged
    ? "text-muted-foreground"
    : fitnessTodayState.quality === "good"
      ? "text-emerald-300"
      : fitnessTodayState.quality === "mid"
        ? "text-amber-300"
        : fitnessTodayState.quality === "bad"
          ? "text-rose-300"
          : "text-cyan-300"
  const workoutStatusLabel = !fitnessTodayState?.logged
    ? "Workout not logged"
    : fitnessTodayState.quality
      ? `Workout logged (${fitnessTodayState.quality})`
      : "Workout logged"

  const opsToneClass =
    dashboard?.opsHealthChip.status === "healthy"
      ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-200"
      : dashboard?.opsHealthChip.status === "failed"
        ? "border-rose-400/35 bg-rose-500/10 text-rose-200"
        : "border-amber-300/35 bg-amber-500/10 text-amber-200"

  const handleDateSelect = (date: Date) => {
    setSelectedDate(date)
    router.push(`/daily?date=${formatDateForDB(date)}`)
  }

  return (
    <>
      <main className="relative min-h-[100svh] overflow-x-hidden bg-[#030305] text-foreground">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -top-24 left-[8%] h-64 w-64 rounded-full bg-[hsl(var(--magenta))]/12 blur-3xl" />
          <div className="absolute top-16 right-[12%] h-64 w-64 rounded-full bg-cyan-500/8 blur-3xl" />
        </div>

        <div className="relative z-10 mx-auto w-full max-w-[1500px] px-4 py-4 pb-[calc(env(safe-area-inset-bottom)+6rem)] sm:px-6 sm:py-6 sm:pb-[calc(env(safe-area-inset-bottom)+2.25rem)]">
          <header className="mb-3 flex items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[10px] uppercase tracking-[0.34em] text-muted-foreground">{APP_BRAND.name}</p>
              <div className="text-lg font-semibold sm:text-xl">Home</div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsCalendarOpen(true)}
                className="rounded-xl border border-white/10 bg-black/40 px-3 py-1.5 text-right transition-colors hover:border-white/25"
                aria-label="Open calendar"
              >
                <div className="text-sm font-semibold text-foreground tabular-nums">{timeLabel}</div>
                <div className="text-[11px] text-muted-foreground">{dateLabel}</div>
              </button>
              <Button asChild variant="ghost" size="icon" className="h-10 w-10 border border-white/10 bg-black/45">
                <Link href="/settings">
                  <Settings className="h-4 w-4 text-[hsl(var(--magenta))]" />
                </Link>
              </Button>
            </div>
          </header>

          {dashboardError ? (
            <section className="mb-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
              Failed to load home summary.
            </section>
          ) : null}

          <section className="space-y-4">
            <article
              className={cn(
                "rounded-2xl border border-white/10 bg-black/40 backdrop-blur-xl",
                homeDensity === "compact" ? "p-3" : "p-4"
              )}
            >
              <div className="min-w-0 space-y-1">
                <div className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">Start / Resume</div>
                <h1 className="text-lg font-semibold leading-tight sm:text-xl">{nextActionLabel}</h1>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <div
                  className={cn(
                    "inline-flex h-10 min-w-[84px] items-center justify-center rounded-xl border px-3 text-center",
                    completionToneClass
                  )}
                >
                  <div className="text-2xl font-semibold leading-none tabular-nums">{completionPercent}%</div>
                </div>
                <span
                  className={cn(
                    "relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
                    workoutStatusToneClass
                  )}
                  title={workoutStatusLabel}
                  aria-label={workoutStatusLabel}
                >
                  <Dumbbell className={cn("h-4 w-4", workoutIconToneClass)} />
                  {!fitnessTodayState?.logged ? (
                    <span className="pointer-events-none absolute h-[1.5px] w-5 -rotate-[26deg] rounded-full bg-rose-300/90" />
                  ) : null}
                </span>
                <Button
                  asChild
                  size="sm"
                  className="h-10 min-w-0 flex-1 justify-between rounded-xl px-3 text-sm sm:flex-none"
                >
                  <Link href={nextActionHref}>
                    Continue
                    <ArrowRight className="ml-1 h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {dashboardLoading ? (
                  <span className="inline-flex rounded-full border border-white/15 px-2 py-0.5 text-xs text-muted-foreground">
                    Loading essentials...
                  </span>
                ) : missingFields.length === 0 ? (
                  <span className="inline-flex rounded-full border border-emerald-400/35 px-2 py-0.5 text-xs text-emerald-200">
                    Essentials complete
                  </span>
                ) : (
                  missingFields.map((field) => (
                    <span
                      key={field}
                      className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2 py-0.5 text-xs text-foreground"
                    >
                      <TriangleAlert className="h-3.5 w-3.5 text-amber-300" />
                      {field}
                    </span>
                  ))
                )}
              </div>
            </article>

            <div className="grid gap-3 xl:grid-cols-[0.85fr_1.15fr]">
              <article className="rounded-2xl border border-white/10 bg-black/40 p-3 backdrop-blur-xl sm:p-4">
                <div className="mb-2 text-[11px] uppercase tracking-[0.26em] text-muted-foreground">Pinned modules</div>
                <div className="grid grid-cols-3 gap-2">
                  {pinnedModules.map((moduleId) => {
                    const moduleMeta = MODULE_META[moduleId]
                    const Icon = moduleMeta.icon
                    return (
                      <Link
                        key={moduleId}
                        href={resolveModuleHref(moduleId)}
                        className="group rounded-xl border border-white/10 bg-black/60 px-2 py-3 transition-colors hover:border-[hsl(var(--magenta))]/55 hover:bg-black/75"
                      >
                        <span className="mb-2 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-black/70">
                          <Icon className="h-4 w-4 text-[hsl(var(--magenta))]" />
                        </span>
                        <div className="truncate text-sm font-medium text-foreground">{moduleMeta.label}</div>
                      </Link>
                    )
                  })}
                </div>
              </article>

              <article className="rounded-2xl border border-white/10 bg-black/35 p-3 backdrop-blur-xl sm:p-4">
                <div className="mb-2 text-[11px] uppercase tracking-[0.26em] text-muted-foreground">All modules</div>
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {allModules.map((moduleId) => {
                    const moduleMeta = MODULE_META[moduleId]
                    const Icon = moduleMeta.icon
                    return (
                      <Link
                        key={moduleId}
                        href={resolveModuleHref(moduleId)}
                        className="group rounded-xl border border-white/10 bg-black/50 px-3 py-2 transition-colors hover:border-white/30 hover:bg-black/70"
                      >
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-black/70">
                            <Icon className="h-4 w-4 text-[hsl(var(--magenta))]" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium text-foreground">{moduleMeta.label}</div>
                          </div>
                          <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                        </div>
                      </Link>
                    )
                  })}
                </div>
              </article>
            </div>

            {showOpsChip ? (
              <button
                type="button"
                className={cn(
                  "flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors",
                  opsToneClass
                )}
                onClick={() => setIsOpsSheetOpen(true)}
              >
                <div className="min-w-0">
                  <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Ops health</div>
                  <div className="truncate text-sm font-medium">{dashboard?.opsHealthChip.label ?? "Checking systems"}</div>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="truncate text-muted-foreground">{dashboard?.opsHealthChip.detail ?? "Loading"}</span>
                  <ChevronRight className="h-4 w-4" />
                </div>
              </button>
            ) : null}
          </section>
        </div>

        {showQuickActions ? (
          <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+0.4rem)] z-40 px-3 sm:hidden">
            <div className="grid grid-cols-1 gap-2 rounded-2xl border border-white/10 bg-black/80 p-2 backdrop-blur-xl">
              <Link
                href={nextActionHref}
                className="inline-flex h-11 items-center justify-center rounded-xl bg-[hsl(var(--magenta))]/25 text-sm font-medium text-foreground"
              >
                Continue
              </Link>
            </div>
          </div>
        ) : null}
      </main>

      <SelectorSheet
        isOpen={isOpsSheetOpen}
        onClose={() => setIsOpsSheetOpen(false)}
        title="Ops Health"
        subtitle="Sync and automation status"
      >
        <div className="space-y-3">
          <div className="rounded-xl border border-white/10 bg-black/70 px-3 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm text-foreground">Oura</div>
              <div
                className={cn(
                  "text-xs font-medium",
                  dashboard?.sync.ouraConnected
                    ? dashboard?.sync.ouraStale
                      ? "text-amber-300"
                      : "text-emerald-300"
                    : "text-muted-foreground"
                )}
              >
                {dashboard?.sync.ouraConnected
                  ? dashboard.sync.ouraStale
                    ? "Connected · stale"
                    : "Connected"
                  : "Not connected"}
              </div>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              Last sync: {toRelativeTime(dashboard?.sync.ouraLastSyncAt ?? null)}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/70 px-3 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm text-foreground">Automation</div>
              <div
                className={cn(
                  "text-xs font-medium capitalize",
                  dashboard?.sync.automationStatus === "healthy"
                    ? "text-emerald-300"
                    : dashboard?.sync.automationStatus === "failed"
                      ? "text-rose-300"
                      : "text-amber-300"
                )}
              >
                {dashboard?.sync.automationStatus ?? "unknown"}
              </div>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {dashboard?.sync.recentRuns.length
                ? `${dashboard.sync.recentRuns.length} recent cron runs captured`
                : "No recent cron runs yet"}
            </div>
          </div>

          {(dashboard?.sync.recentRuns ?? []).length ? (
            <div className="space-y-2">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">Recent runs</div>
              {(dashboard?.sync.recentRuns ?? []).map((run, index) => (
                <div key={`${run.startedAt ?? "none"}-${index}`} className="rounded-xl border border-white/10 bg-black/70 px-3 py-2">
                  <div className="flex items-center justify-between gap-2 text-sm text-foreground">
                    <span className="capitalize">{run.status}</span>
                    <span className="text-xs text-muted-foreground">{toRelativeTime(run.startedAt)}</span>
                  </div>
                  {run.errorText ? <div className="mt-1 text-xs text-rose-300">{run.errorText}</div> : null}
                </div>
              ))}
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm" variant="secondary">
              <Link href="/settings/automation?returnTo=/">Automation</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/perf">Perf</Link>
            </Button>
          </div>
        </div>
      </SelectorSheet>
      <CalendarModal
        isOpen={isCalendarOpen}
        onClose={() => setIsCalendarOpen(false)}
        onDateSelect={handleDateSelect}
        selectedDate={selectedDate}
      />
    </>
  )
}
