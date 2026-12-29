import Link from "next/link"
import { ChevronLeft } from "lucide-react"
import { createClient } from "@/lib/supabase-server"
import { Button } from "@/components/ui/button"

type PerfRow = {
  id: number
  route: string
  phase: string
  duration_ms: number
  meta: Record<string, unknown> | null
  created_at: string
}

const formatDateTime = (value: string) => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })
}

const percentile = (values: number[], p: number) => {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.max(0, Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1))
  return sorted[index]
}

export default async function PerfPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return (
      <main className="min-h-[100svh] bg-[#030507] p-6 text-slate-100">
        <p className="text-sm text-slate-300">Sign in to view performance samples.</p>
      </main>
    )
  }

  const { data, error } = await supabase
    .from("app_perf_samples")
    .select("id, route, phase, duration_ms, meta, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(250)

  const rows = ((data as PerfRow[] | null) ?? [])
  const p50 = percentile(rows.map((row) => row.duration_ms), 50)
  const p95 = percentile(rows.map((row) => row.duration_ms), 95)

  return (
    <main className="min-h-[100svh] bg-[#030507] text-slate-100">
      <div className="mx-auto w-full max-w-5xl px-4 py-6 pb-[calc(env(safe-area-inset-bottom)+2.5rem)] sm:px-6 sm:py-8">
        <div className="flex items-center gap-3">
          <Button
            asChild
            variant="ghost"
            size="icon"
            className="h-10 w-10 rounded-full border border-fuchsia-400/40 bg-black/70 text-fuchsia-200 hover:bg-black"
          >
            <Link href="/settings?section=automation">
              <ChevronLeft className="h-5 w-5" />
            </Link>
          </Button>
          <div>
            <p className="text-[10px] uppercase tracking-[0.35em] text-fuchsia-200/70">Performance</p>
            <h1 className="text-xl font-semibold">Route Perf Samples</h1>
          </div>
        </div>

        <section className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-black/40 px-4 py-3">
            <p className="text-[11px] uppercase tracking-[0.2em] text-slate-400">Samples</p>
            <p className="mt-1 text-2xl font-semibold">{rows.length}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/40 px-4 py-3">
            <p className="text-[11px] uppercase tracking-[0.2em] text-slate-400">P50</p>
            <p className="mt-1 text-2xl font-semibold">{p50 !== null ? `${p50}ms` : "—"}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/40 px-4 py-3">
            <p className="text-[11px] uppercase tracking-[0.2em] text-slate-400">P95</p>
            <p className="mt-1 text-2xl font-semibold">{p95 !== null ? `${p95}ms` : "—"}</p>
          </div>
        </section>

        {error ? (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-100">
            {error.code === "42P01"
              ? "Run Part 6 SQL first: table `app_perf_samples` does not exist yet."
              : "Unable to load perf samples."}
          </div>
        ) : null}

        <section className="mt-4 overflow-hidden rounded-xl border border-white/10 bg-black/30">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="border-b border-white/10 text-xs uppercase tracking-[0.2em] text-slate-400">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">When</th>
                  <th className="px-4 py-3 text-left font-medium">Route</th>
                  <th className="px-4 py-3 text-left font-medium">Operation</th>
                  <th className="px-4 py-3 text-right font-medium">Duration</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                      No samples yet. Set `localStorage.habitual:perf-upload = 1` and use the app.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr key={row.id} className="border-b border-white/5 last:border-b-0">
                      <td className="px-4 py-2 text-slate-300">{formatDateTime(row.created_at)}</td>
                      <td className="px-4 py-2 font-medium text-slate-100">{row.route}</td>
                      <td className="px-4 py-2 text-slate-300">{row.phase}</td>
                      <td className="px-4 py-2 text-right font-semibold tabular-nums text-slate-100">
                        {row.duration_ms}ms
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  )
}
