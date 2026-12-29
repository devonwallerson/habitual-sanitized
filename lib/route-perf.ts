type PerfStatus = "success" | "error"
type PerfMeta = Record<string, unknown>
type PerfSamplePayload = {
  route: string
  operation: string
  durationMs: number
  status: PerfStatus
  meta: PerfMeta
}

export type RoutePerfTrace = {
  route: string
  operation: string
  startedAt: number
  meta?: PerfMeta
}

const now = () =>
  typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now()

const shouldLogPerf = () => {
  if (typeof window === "undefined") {
    return process.env.NODE_ENV !== "production"
  }
  if (process.env.NODE_ENV !== "production") return true
  try {
    return window.localStorage.getItem("habitual:perf") === "1"
  } catch {
    return false
  }
}

const shouldUploadPerf = () => {
  if (typeof window === "undefined") return false
  try {
    return window.localStorage.getItem("habitual:perf-upload") === "1"
  } catch {
    return false
  }
}

const uploadPerfSample = async (payload: PerfSamplePayload) => {
  try {
    await fetch("/api/perf-samples", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    })
  } catch {
    // Ignore network failures for perf background samples.
  }
}

const toDurationMs = (startedAt: number) => Number((now() - startedAt).toFixed(1))

export const startRoutePerfTrace = (
  route: string,
  operation: string,
  meta?: PerfMeta
): RoutePerfTrace => ({
  route,
  operation,
  startedAt: now(),
  meta,
})

export const endRoutePerfTrace = (
  trace: RoutePerfTrace,
  status: PerfStatus,
  meta?: PerfMeta
) => {
  const durationMs = toDurationMs(trace.startedAt)
  const mergedMeta = {
    ...(trace.meta ?? {}),
    ...(meta ?? {}),
  }
  const payload = {
    route: trace.route,
    operation: trace.operation,
    durationMs,
    status,
    ...mergedMeta,
  }
  if (shouldLogPerf()) {
    if (status === "error") {
      console.warn("[route-perf]", payload)
    } else {
      console.info("[route-perf]", payload)
    }
  }
  if (shouldUploadPerf()) {
    void uploadPerfSample({
      route: trace.route,
      operation: trace.operation,
      durationMs,
      status,
      meta: mergedMeta,
    })
  }
}

export async function trackRouteAsync<T>(
  route: string,
  operation: string,
  runner: () => Promise<T>,
  meta?: PerfMeta
) {
  const trace = startRoutePerfTrace(route, operation, meta)
  try {
    const result = await runner()
    endRoutePerfTrace(trace, "success")
    return result
  } catch (error) {
    endRoutePerfTrace(trace, "error", {
      error: error instanceof Error ? error.message : "unknown",
    })
    throw error
  }
}
