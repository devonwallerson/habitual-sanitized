import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase-server"

export const dynamic = "force-dynamic"

type PerfSampleBody = {
  route?: unknown
  operation?: unknown
  durationMs?: unknown
  status?: unknown
  meta?: unknown
}

const normalizeText = (value: unknown, fallback: string) => {
  if (typeof value !== "string") return fallback
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed.slice(0, 120) : fallback
}

const normalizeDuration = (value: unknown) => {
  const numeric = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(numeric)) return null
  return Math.max(0, Math.round(numeric))
}

const normalizeMeta = (value: unknown) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {}
  }
  return value as Record<string, unknown>
}

export async function POST(request: NextRequest) {
  let body: PerfSampleBody
  try {
    body = (await request.json()) as PerfSampleBody
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 })
  }

  const durationMs = normalizeDuration(body.durationMs)
  if (durationMs === null) {
    return NextResponse.json({ error: "durationMs must be a number." }, { status: 400 })
  }

  const route = normalizeText(body.route, "unknown")
  const operation = normalizeText(body.operation, "unknown")
  const status = body.status === "error" ? "error" : "success"
  const meta = normalizeMeta(body.meta)

  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: "Not authenticated." }, { status: 401 })
    }

    const { error } = await supabase.from("app_perf_samples").insert({
      user_id: user.id,
      route,
      phase: operation,
      duration_ms: durationMs,
      meta: {
        status,
        ...meta,
      },
    })

    if (error) {
      if (error.code === "42P01") {
        return NextResponse.json(
          {
            stored: false,
            reason: "app_perf_samples table not found",
          },
          { status: 202 }
        )
      }
      console.error("Failed to insert perf sample:", error)
      return NextResponse.json({ error: "Failed to store perf sample." }, { status: 500 })
    }

    return NextResponse.json({ stored: true })
  } catch (error) {
    console.error("Perf sample API error:", error)
    return NextResponse.json({ error: "Internal server error." }, { status: 500 })
  }
}
