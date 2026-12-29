import type { EventWithUsage } from "@/components/events-selector"
import type { LiftLog } from "@/lib/workouts"

const TRAINING_RECOVERY_EVENT_IDS = new Set(["walking", "running", "swimming", "hiking"])

type RecoveryProjection = {
  distanceMiles: number | null
  durationMinutes: number | null
  hikingIntensity: "low" | "medium" | "high" | null
  swimIntensity: "low" | "medium" | "high" | null
  swimLaps: number | null
}

const distanceToBand = (distanceMiles: number) => {
  if (distanceMiles < 1) return "0_1"
  if (distanceMiles < 2) return "1_2"
  if (distanceMiles < 5) return "2_5"
  return "5_plus"
}

export const projectRecoveryEventsFromLogs = (
  logs: LiftLog[],
  existingEvents: EventWithUsage[]
): EventWithUsage[] => {
  const existingById = new Map(existingEvents.map((event) => [event.id, event]))
  const seen = new Map<string, RecoveryProjection>()

  logs.forEach((log) => {
    const variant = log.variant
    if (!variant || !TRAINING_RECOVERY_EVENT_IDS.has(variant)) return

    const current = seen.get(variant) ?? {
      distanceMiles: null,
      durationMinutes: null,
      hikingIntensity: null,
      swimIntensity: null,
      swimLaps: null,
    }

    if (variant === "walking") {
      const distance = typeof log.distanceMiles === "number" ? log.distanceMiles : null
      if (distance !== null) {
        current.distanceMiles =
          typeof current.distanceMiles === "number" ? Math.max(current.distanceMiles, distance) : distance
      }
    } else if (variant === "running") {
      const duration = typeof log.durationMinutes === "number" ? log.durationMinutes : null
      if (duration !== null) {
        current.durationMinutes =
          typeof current.durationMinutes === "number" ? Math.max(current.durationMinutes, duration) : duration
      }
    } else if (variant === "swimming") {
      if (log.recoveryIntensity) {
        current.swimIntensity = log.recoveryIntensity
      }
      if (typeof log.recoveryLaps === "number") {
        current.swimLaps =
          typeof current.swimLaps === "number" ? Math.max(current.swimLaps, log.recoveryLaps) : log.recoveryLaps
      }
    } else if (variant === "hiking") {
      if (typeof log.durationMinutes === "number") {
        current.durationMinutes =
          typeof current.durationMinutes === "number"
            ? Math.max(current.durationMinutes, log.durationMinutes)
            : log.durationMinutes
      }
      if (log.recoveryIntensity) {
        current.hikingIntensity = log.recoveryIntensity
      }
    }

    seen.set(variant, current)
  })

  return Array.from(seen.entries()).map(([id, meta]) => {
    if (id === "walking") {
      if (typeof meta.distanceMiles === "number") {
        return {
          id,
          drilldown: { type: "distance", value: distanceToBand(meta.distanceMiles) },
        }
      }
      return existingById.get(id) ?? { id }
    }
    if (id === "running") {
      if (typeof meta.durationMinutes === "number") {
        return {
          id,
          drilldown: { type: "duration", value: { minutes: meta.durationMinutes } },
        }
      }
      return existingById.get(id) ?? { id }
    }
    if (id === "swimming") {
      const intensity = meta.swimIntensity ?? null
      const laps = typeof meta.swimLaps === "number" ? meta.swimLaps : null
      if (intensity || typeof laps === "number") {
        return {
          id,
          drilldown: { type: "swim", value: { intensity, laps } },
        }
      }
      return existingById.get(id) ?? { id }
    }
    if (id === "hiking") {
      if (meta.hikingIntensity) {
        return {
          id,
          drilldown: { type: "intensity", value: meta.hikingIntensity },
        }
      }
      return existingById.get(id) ?? { id }
    }
    return existingById.get(id) ?? { id }
  })
}
