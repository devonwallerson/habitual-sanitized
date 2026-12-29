"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"

export type DateRailDay = {
  date: string
  weekdayLabel: string
  dayNumber: number
  isSelected: boolean
  isToday: boolean
  isOutOfRange: boolean
  hasLift: boolean
  hasStarted: boolean
  hasRecovery: boolean
  hasSauna: boolean
  hasRest: boolean
  hasLegacy: boolean
  workoutQuality: "good" | "mid" | "bad" | null
}

interface DateRailProps {
  days: DateRailDay[]
  onDateSelect: (date: string) => void
  onPrevWeek: () => void
  onNextWeek: () => void
  canGoPrev: boolean
  canGoNext: boolean
  isLoading: boolean
}

function getDotClass(day: DateRailDay): string {
  // Started but not saved — pulsing cyan
  if (day.hasStarted && !day.hasLift) return "bg-cyan-300 animate-pulse"
  // Logged lift
  if (day.hasLift) {
    if (day.workoutQuality === "good") return "bg-emerald-400"
    if (day.workoutQuality === "mid") return "bg-amber-400"
    if (day.workoutQuality === "bad") return "bg-rose-400"
    return "bg-violet-400"
  }
  // Recovery
  if (day.hasRecovery) return "bg-teal-400"
  // Sauna / spa only
  if (day.hasSauna) return "bg-amber-400"
  // Rest
  if (day.hasRest) return "bg-cyan-400/70"
  // Legacy
  if (day.hasLegacy) return "bg-[hsl(var(--magenta))]/70"
  // Nothing — dim placeholder so the rail stays consistent height
  return "bg-white/10"
}

export function DateRail({
  days,
  onDateSelect,
  onPrevWeek,
  onNextWeek,
  canGoPrev,
  canGoNext,
  isLoading,
}: DateRailProps) {
  const [touchStart, setTouchStart] = useState<number | null>(null)
  const [touchEnd, setTouchEnd] = useState<number | null>(null)

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchEnd(null)
    setTouchStart(e.targetTouches[0].clientX)
  }
  const handleTouchMove = (e: React.TouchEvent) => {
    setTouchEnd(e.targetTouches[0].clientX)
  }
  const handleTouchEnd = () => {
    if (touchStart === null || touchEnd === null) return
    const dist = touchStart - touchEnd
    if (dist > 50 && canGoNext) onNextWeek()
    if (dist < -50 && canGoPrev) onPrevWeek()
    setTouchStart(null)
    setTouchEnd(null)
  }

  if (isLoading) {
    return (
      <div className="flex gap-0.5">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="flex-1 flex flex-col items-center gap-1.5 py-2">
            <div className="h-2 w-5 rounded-full bg-white/10 animate-pulse" />
            <div className="h-9 w-9 rounded-full bg-white/10 animate-pulse" />
            <div className="h-1.5 w-1.5 rounded-full bg-white/10 animate-pulse" />
          </div>
        ))}
      </div>
    )
  }

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="select-none touch-pan-y"
    >
      <div className="flex gap-0.5">
        {days.map((day) => (
          <button
            key={day.date}
            type="button"
            onClick={() => { if (!day.isOutOfRange) onDateSelect(day.date) }}
            disabled={day.isOutOfRange}
            className={cn(
              "flex-1 flex flex-col items-center gap-1.5 py-1.5 rounded-xl touch-manipulation transition-colors",
              !day.isOutOfRange && !day.isSelected && "hover:bg-white/5 active:bg-white/8",
              day.isOutOfRange && "opacity-25 cursor-not-allowed"
            )}
          >
            {/* Weekday label */}
            <span className={cn(
              "text-[9px] font-semibold uppercase tracking-widest",
              day.isSelected ? "text-foreground" : "text-muted-foreground/50"
            )}>
              {day.weekdayLabel}
            </span>

            {/* Date bubble */}
            <span className={cn(
              "h-9 w-9 flex items-center justify-center rounded-full text-sm font-semibold transition-all",
              day.isSelected
                ? "bg-foreground text-background"
                : day.isToday
                  ? "ring-1 ring-white/40 text-foreground"
                  : "text-foreground/65"
            )}>
              {day.dayNumber}
            </span>

            {/* Activity dot */}
            <span className={cn("h-1.5 w-1.5 rounded-full transition-all", getDotClass(day))} />
          </button>
        ))}
      </div>
    </div>
  )
}
