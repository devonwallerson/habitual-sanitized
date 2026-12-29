"use client"

import { Suspense, useEffect, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Calendar } from "lucide-react"
import { DailyEntryForm } from "@/components/daily-entry-form"
import { CalendarModal } from "@/components/calendar-modal"
import { Button } from "@/components/ui/button"
import { AppShell } from "@/components/ui/app-shell"
import { PageHeader } from "@/components/ui/page-header"
import { formatDateForDB } from "@/lib/calendar-utils"
import { dateStringToDate } from "@/lib/date-utils"
import { buildScopedSettingsHref, withReturnTo } from "@/lib/navigation"

const LAST_OPENED_STATE_KEY = "dailyLastOpenedState:v2"
const LEGACY_LAST_OPENED_DATE_KEY = "dailyLastOpenedDate"
const DAILY_LAST_OPENED_TTL_MS = 1 * 60 * 60 * 1000

type DailyLastOpenedState = {
  date: string
  accessedAtMs: number
}

const readDailyLastOpenedState = (): DailyLastOpenedState | null => {
  if (typeof window === "undefined") return null
  const raw = window.localStorage.getItem(LAST_OPENED_STATE_KEY)
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<DailyLastOpenedState>
      if (typeof parsed.date !== "string" || typeof parsed.accessedAtMs !== "number") {
        window.localStorage.removeItem(LAST_OPENED_STATE_KEY)
        return null
      }
      return { date: parsed.date, accessedAtMs: parsed.accessedAtMs }
    } catch {
      window.localStorage.removeItem(LAST_OPENED_STATE_KEY)
      return null
    }
  }

  const legacy = window.localStorage.getItem(LEGACY_LAST_OPENED_DATE_KEY)
  if (!legacy) return null
  const parsedLegacyDate = dateStringToDate(legacy)
  if (Number.isNaN(parsedLegacyDate.getTime())) {
    window.localStorage.removeItem(LEGACY_LAST_OPENED_DATE_KEY)
    return null
  }
  const migrated: DailyLastOpenedState = {
    date: legacy,
    accessedAtMs: Date.now(),
  }
  window.localStorage.setItem(LAST_OPENED_STATE_KEY, JSON.stringify(migrated))
  window.localStorage.removeItem(LEGACY_LAST_OPENED_DATE_KEY)
  return migrated
}

const writeDailyLastOpenedState = (state: DailyLastOpenedState) => {
  if (typeof window === "undefined") return
  window.localStorage.setItem(LAST_OPENED_STATE_KEY, JSON.stringify(state))
}

const clearDailyLastOpenedState = () => {
  if (typeof window === "undefined") return
  window.localStorage.removeItem(LAST_OPENED_STATE_KEY)
  window.localStorage.removeItem(LEGACY_LAST_OPENED_DATE_KEY)
}

export default function DailyPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-[100svh] bg-black">
          <div className="px-3 sm:px-6 py-4 sm:py-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
            <div className="mx-auto max-w-2xl rounded-xl border border-white/10 bg-black/70 p-4 text-sm text-muted-foreground">
              Loading daily entry...
            </div>
          </div>
        </main>
      }
    >
      <DailyPageContent />
    </Suspense>
  )
}

function DailyPageContent() {
  const pathname = usePathname()
  const router = useRouter()
  const [isCalendarOpen, setIsCalendarOpen] = useState(false)
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined)
  const [isDateReady, setIsDateReady] = useState(false)
  const searchParams = useSearchParams()
  const dateParam = searchParams.get("date")
  const settingsHref = buildScopedSettingsHref(withReturnTo(pathname, searchParams), "daily", undefined, {
    fromApp: true,
  })

  useEffect(() => {
    if (dateParam) {
      const parsed = dateStringToDate(dateParam)
      if (!Number.isNaN(parsed.getTime())) {
        setSelectedDate(parsed)
        writeDailyLastOpenedState({
          date: formatDateForDB(parsed),
          accessedAtMs: Date.now(),
        })
        setIsDateReady(true)
        return
      }
    }
    if (typeof window === "undefined") {
      setIsDateReady(true)
      return
    }
    const stored = readDailyLastOpenedState()
    if (!stored) {
      setSelectedDate(undefined)
      setIsDateReady(true)
      return
    }
    if (Date.now() - stored.accessedAtMs > DAILY_LAST_OPENED_TTL_MS) {
      clearDailyLastOpenedState()
      setSelectedDate(undefined)
      setIsDateReady(true)
      return
    }
    const parsedStoredDate = dateStringToDate(stored.date)
    if (Number.isNaN(parsedStoredDate.getTime())) {
      clearDailyLastOpenedState()
      setSelectedDate(undefined)
      setIsDateReady(true)
      return
    }
    setSelectedDate(parsedStoredDate)
    writeDailyLastOpenedState({
      date: formatDateForDB(parsedStoredDate),
      accessedAtMs: Date.now(),
    })
    setIsDateReady(true)
  }, [dateParam])

  useEffect(() => {
    if (!selectedDate) return
    const dateKey = formatDateForDB(selectedDate)
    writeDailyLastOpenedState({
      date: dateKey,
      accessedAtMs: Date.now(),
    })
    if (dateParam !== dateKey) {
      router.replace(`/daily?date=${dateKey}`)
    }
  }, [dateParam, router, selectedDate])

  useEffect(() => {
    if (typeof window === "undefined") return
    const handleVisibilityChange = () => {
      if (document.visibilityState !== "visible") return
      if (!selectedDate) return
      writeDailyLastOpenedState({
        date: formatDateForDB(selectedDate),
        accessedAtMs: Date.now(),
      })
    }
    document.addEventListener("visibilitychange", handleVisibilityChange)
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [selectedDate])

  const handleDateSelect = (date: Date) => {
    setSelectedDate(date)
  }

  return (
    <AppShell backgroundClassName="bg-black" containerClassName="px-3 sm:px-6">
      <PageHeader
        title="Daily"
        backHref="/"
        titleClassName="text-xs uppercase tracking-[0.3em] text-muted-foreground font-medium sm:text-xs"
        settingsHref={settingsHref}
        rightAction={
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsCalendarOpen(true)}
            className="h-9 w-9"
          >
            <Calendar className="h-4 w-4" />
          </Button>
        }
      />
        {isDateReady ? (
          <DailyEntryForm selectedDate={selectedDate} onDateChange={setSelectedDate} />
        ) : (
          <div className="mx-auto max-w-2xl rounded-xl border border-white/10 bg-black/70 p-4 text-sm text-muted-foreground">
            Loading daily entry...
          </div>
        )}
        <CalendarModal
          isOpen={isCalendarOpen}
          onClose={() => setIsCalendarOpen(false)}
          onDateSelect={handleDateSelect}
          selectedDate={selectedDate}
        />
    </AppShell>
  )
}
