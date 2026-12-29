"use client"

import { useMemo, useState } from "react"
import useSWR from "swr"
import { useAuth } from "@/components/auth-provider"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { getDevlogEntries } from "@/app/actions/devlogs"
import type { DevlogEntry, DevlogSource } from "@/lib/devlog"
import { DEFAULT_APP_TIMEZONE, getDateKeyInTimeZone } from "@/lib/timezone"

const SOURCE_BADGE: Record<DevlogSource, string> = {
  manual: "border-slate-500/40 bg-slate-500/10 text-slate-200",
  agent: "border-cyan-400/40 bg-cyan-500/10 text-cyan-200",
  commit: "border-violet-400/40 bg-violet-500/10 text-violet-200",
  import: "border-amber-400/40 bg-amber-500/10 text-amber-200",
}

const formatDateTime = (value: string) =>
  new Date(value).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: DEFAULT_APP_TIMEZONE,
  })

const formatDay = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: DEFAULT_APP_TIMEZONE,
  })

const formatDayKey = (dayKey: string) =>
  new Date(`${dayKey}T12:00:00.000Z`).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: DEFAULT_APP_TIMEZONE,
  })

const SIZE_BADGES = [
  { max: 25, label: "XS", className: "border-violet-400/40 bg-violet-500/10 text-violet-200" },
  { max: 100, label: "S", className: "border-sky-400/40 bg-sky-500/10 text-sky-200" },
  { max: 250, label: "M", className: "border-amber-400/40 bg-amber-500/10 text-amber-200" },
  { max: 600, label: "L", className: "border-orange-400/40 bg-orange-500/10 text-orange-200" },
  { max: 1500, label: "XL", className: "border-fuchsia-400/40 bg-fuchsia-500/10 text-fuchsia-200" },
  { max: 5000, label: "XXL", className: "border-rose-400/40 bg-rose-500/10 text-rose-200" },
  { max: Number.POSITIVE_INFINITY, label: "XXXL", className: "border-red-400/40 bg-red-500/10 text-red-200" },
]

const getEntryStats = (entry: DevlogEntry) => {
  const added = typeof entry.lines_added === "number" ? entry.lines_added : null
  const deleted = typeof entry.lines_deleted === "number" ? entry.lines_deleted : null
  const files = typeof entry.files_changed === "number" ? entry.files_changed : null
  const hasStats = added !== null || deleted !== null || files !== null
  const safeAdded = added ?? 0
  const safeDeleted = deleted ?? 0
  return {
    added: safeAdded,
    deleted: safeDeleted,
    files,
    total: safeAdded + safeDeleted,
    hasStats,
  }
}

const getSizeBadge = (total: number) =>
  SIZE_BADGES.find((badge) => total <= badge.max) ?? SIZE_BADGES[SIZE_BADGES.length - 1]

export function DevlogPanel() {
  const { user, loading: isAuthLoading } = useAuth()
  const [query, setQuery] = useState("")

  const { data: entries, error, isLoading } = useSWR(
    user ? ["devlog-entries", user.id] : null,
    () => getDevlogEntries({ limit: 200 }),
    { revalidateOnFocus: false }
  )

  const filteredEntries = useMemo(() => {
    if (!entries) return []
    if (!query.trim()) return entries
    const normalized = query.toLowerCase()
    return entries.filter((entry) => {
      const haystack = [
        entry.title,
        entry.summary,
        entry.details,
        entry.tags?.join(" ") ?? "",
        entry.commit_hashes?.join(" ") ?? "",
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
      return haystack.includes(normalized)
    })
  }, [entries, query])

  const latestEntry = entries?.[0] ?? null

  const groupedEntries = useMemo(() => {
    const map = new Map<string, DevlogEntry[]>()
    filteredEntries.forEach((entry) => {
      const dayKey = getDateKeyInTimeZone(new Date(entry.occurred_at), DEFAULT_APP_TIMEZONE)
      if (!map.has(dayKey)) {
        map.set(dayKey, [])
      }
      map.get(dayKey)?.push(entry)
    })
    return Array.from(map.entries()).map(([dayKey, dayEntries]) => {
      const stats = dayEntries.reduce(
        (acc, entry) => {
          const entryStats = getEntryStats(entry)
          if (!entryStats.hasStats) return acc
          acc.hasStats = true
          acc.added += entryStats.added
          acc.deleted += entryStats.deleted
          acc.total += entryStats.total
          if (typeof entryStats.files === "number") {
            acc.files += entryStats.files
          } else {
            acc.filesUnknown = true
          }
          return acc
        },
        { added: 0, deleted: 0, total: 0, files: 0, hasStats: false, filesUnknown: false }
      )
      return {
        dayKey,
        entries: dayEntries,
        stats,
      }
    })
  }, [filteredEntries])

  if (isAuthLoading) {
    return (
      <section className="mx-auto mt-8 max-w-4xl">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-sm text-muted-foreground">
          Loading devlog...
        </div>
      </section>
    )
  }

  if (!user) {
    return (
      <section className="mx-auto mt-8 max-w-4xl">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-sm text-muted-foreground">
          Sign in to view your devlog timeline.
        </div>
      </section>
    )
  }

  return (
    <section className="mx-auto mt-8 w-full max-w-7xl">
      <div className="rounded-2xl border border-violet-500/20 bg-[#05070b] p-6 sm:p-8 shadow-[0_0_35px_rgba(139,92,246,0.18)]">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-[0.35em] text-violet-300/60">devlog@lifehq</p>
            <h2 className="text-lg sm:text-2xl font-semibold text-violet-100">
              <span className="text-violet-400">~$</span> timeline
            </h2>
            <p className="text-sm text-violet-200/70">
              Grouped by day. Expand to see commit-level notes.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-violet-200/70">
            <span className="rounded-full border border-violet-500/20 bg-violet-500/5 px-3 py-1">
              {entries?.length ?? 0} commits
            </span>
            <span className="rounded-full border border-violet-500/20 bg-violet-500/5 px-3 py-1">
              Latest {latestEntry ? formatDay(latestEntry.occurred_at) : "N/A"}
            </span>
          </div>
        </div>

        <div className="mt-5">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by title, summary, tag, or commit hash"
            className="h-10 bg-black/60 text-sm text-violet-50 placeholder:text-violet-200/50 border-violet-500/30"
          />
        </div>

        <div className="mt-6 space-y-4">
          {isLoading ? (
            <div className="rounded-xl border border-violet-500/20 bg-violet-500/5 px-4 py-3 text-sm text-violet-200/70">
              Loading entries...
            </div>
          ) : null}
          {error ? (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              Failed to load devlog entries.
            </div>
          ) : null}
          {!isLoading && !error && groupedEntries.length === 0 ? (
            <div className="rounded-xl border border-violet-500/20 bg-violet-500/5 px-4 py-4 text-sm text-violet-200/70">
              No entries found. Ask me to log a commit to populate the timeline.
            </div>
          ) : null}

          {groupedEntries.map((group) => {
            const latest = group.entries[0]
            const daySizeBadge = group.stats.hasStats ? getSizeBadge(group.stats.total) : null
            return (
              <details
                key={group.dayKey}
                className="group rounded-xl border border-violet-500/20 bg-[#080b11] px-4 py-3 transition hover:border-violet-400/40"
              >
                <summary className="list-none cursor-pointer">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3 text-violet-100">
                      <span className="text-violet-400 transition-transform group-open:rotate-90">{">"}</span>
                      <div className="space-y-1">
                        <div className="text-sm font-semibold">{formatDayKey(group.dayKey)}</div>
                        <div className="text-xs text-violet-200/60">
                          {group.entries.length} commits | latest {latest ? formatDateTime(latest.occurred_at) : "N/A"}
                        </div>
                        {group.stats.hasStats ? (
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-violet-200/60">
                            <span className="text-emerald-300">+{group.stats.added}</span>
                            <span className="text-rose-300">-{group.stats.deleted}</span>
                            <span className="text-violet-200/70">chg {group.stats.total}</span>
                            {!group.stats.filesUnknown ? (
                              <span className="text-violet-200/60">{group.stats.files} files</span>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-violet-300/70">
                      <span>{group.entries.length === 1 ? "single entry" : "batch"}</span>
                      {daySizeBadge ? (
                        <span
                          className={cn(
                            "rounded-full border px-2 py-1 text-[10px] uppercase tracking-[0.2em]",
                            daySizeBadge.className
                          )}
                          title={`${group.stats.total} lines changed`}
                        >
                          {daySizeBadge.label}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </summary>

                <div className="mt-4 space-y-3 border-t border-violet-500/10 pt-4">
                  {group.entries.map((entry) => {
                    const commitLabel = entry.commit_hashes?.[0]?.slice(0, 7)
                    const entryStats = getEntryStats(entry)
                    const sizeBadge = entryStats.hasStats ? getSizeBadge(entryStats.total) : null
                    return (
                      <details
                        key={entry.id}
                        className="rounded-lg border border-violet-500/10 bg-black/60 px-3 py-3"
                      >
                        <summary className="list-none cursor-pointer">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                            <div className="space-y-1">
                              <div className="text-xs text-violet-200/60">
                                {formatDateTime(entry.occurred_at)}
                                {commitLabel ? ` | ${commitLabel}` : ""}
                              </div>
                              <div className="text-sm font-semibold text-violet-100">{entry.title}</div>
                              <div className="text-xs text-violet-200/70">
                                {entry.summary || "No summary available."}
                              </div>
                              {entryStats.hasStats ? (
                                <div className="flex flex-wrap items-center gap-2 text-[11px] text-violet-200/60">
                                  <span className="text-emerald-300">+{entryStats.added}</span>
                                  <span className="text-rose-300">-{entryStats.deleted}</span>
                                  <span className="text-violet-200/70">chg {entryStats.total}</span>
                                  {typeof entryStats.files === "number" ? (
                                    <span className="text-violet-200/60">{entryStats.files} files</span>
                                  ) : null}
                                </div>
                              ) : null}
                            </div>
                            <div className="flex items-center gap-2 sm:flex-col sm:items-end">
                              <div className="flex items-center gap-2">
                                <span
                                  className={cn(
                                    "rounded-full border px-2.5 py-1 text-[10px] uppercase tracking-[0.2em]",
                                    SOURCE_BADGE[entry.source]
                                  )}
                                >
                                  {entry.source}
                                </span>
                                {sizeBadge ? (
                                  <span
                                    className={cn(
                                      "rounded-full border px-2 py-1 text-[10px] uppercase tracking-[0.2em]",
                                      sizeBadge.className
                                    )}
                                    title={`${entryStats.total} lines changed`}
                                  >
                                    {sizeBadge.label}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        </summary>

                        <div className="mt-3 border-t border-violet-500/10 pt-3 text-xs text-violet-100 whitespace-pre-wrap">
                          {entry.details || "No details available."}
                        </div>

                        {entry.tags?.length ? (
                          <div className="mt-3 flex flex-wrap gap-2 text-xs text-violet-200/70">
                            {entry.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full border border-violet-500/20 bg-violet-500/10 px-2 py-1"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </details>
                    )
                  })}
                </div>
              </details>
            )
          })}
        </div>
      </div>
    </section>
  )
}
