import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase-server"

export const dynamic = "force-dynamic"

const jobConfig = {
  oura: {
    path: "/api/cron/oura-sync",
    label: "Oura sync",
  },
  assessment: {
    path: "/api/cron/check-entry",
    label: "Telegram assessment",
  },
} as const

type CronJob = keyof typeof jobConfig
type CronTarget = "local" | "main"

const getBaseUrl = (target: CronTarget) => {
  if (target === "main") {
    return process.env.CRON_MAIN_URL || null
  }
  return process.env.CRON_LOCAL_URL || "http://localhost:3000"
}

export async function GET(request: NextRequest) {
  try {
    const cronSecret = process.env.CRON_SECRET
    const authHeader = request.headers.get("authorization")
    const secretParam = request.nextUrl.searchParams.get("secret")
    const isSecretAuthorized =
      authHeader === `Bearer ${cronSecret}` || secretParam === cronSecret
    let hasSession = false

    if (cronSecret && !isSecretAuthorized) {
      const supabase = await createClient()
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser()
      if (!error && user) {
        hasSession = true
      }
    }

    if (cronSecret && !isSecretAuthorized && !hasSession) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const searchParams = request.nextUrl.searchParams
    const target = (searchParams.get("target") || "local") as CronTarget
    const job = (searchParams.get("job") || "assessment") as CronJob
    const jobConfigEntry = jobConfig[job]

    if (!jobConfigEntry) {
      return NextResponse.json({ error: "Unknown cron job." }, { status: 400 })
    }

    const baseUrl = getBaseUrl(target)
    if (!baseUrl) {
      return NextResponse.json(
        { error: "CRON_MAIN_URL is not configured for main target." },
        { status: 400 }
      )
    }

    const url = new URL(jobConfigEntry.path, baseUrl)
    if (job === "assessment") {
      url.searchParams.set("type", searchParams.get("type") || "assessment")
    }

    if (cronSecret) {
      url.searchParams.set("secret", cronSecret)
    }

    const response = await fetch(url.toString(), { method: "GET" })
    const text = await response.text()
    let payload: unknown = text

    try {
      payload = JSON.parse(text)
    } catch {
      // Keep text payload for non-JSON responses.
    }

    return NextResponse.json({
      success: response.ok,
      status: response.status,
      target,
      job,
      label: jobConfigEntry.label,
      url: url.toString(),
      payload,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Cron test failed."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
