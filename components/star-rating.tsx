"use client"

import { Star } from "lucide-react"
import { cn } from "@/lib/utils"
import type { PointerEvent } from "react"

type StarRatingProps = {
  value: number | null | undefined
  onChange?: (next: number | null) => void
  readOnly?: boolean
  size?: "xs" | "sm" | "md"
  tone?: "amber" | "emerald"
}

const SIZE_MAP = {
  xs: { wrapper: "h-5 w-5", icon: "h-[18px] w-[18px]" },
  sm: { wrapper: "h-7 w-7", icon: "h-6 w-6" },
  md: { wrapper: "h-8 w-8", icon: "h-7 w-7" },
} as const

const TONE_MAP = {
  amber: "fill-amber-400 text-amber-400",
  emerald: "fill-emerald-400 text-emerald-400",
} as const

export function StarRating({ value, onChange, readOnly = false, size = "md", tone = "amber" }: StarRatingProps) {
  const current = value ?? 0
  const sizes = SIZE_MAP[size]
  const isInteractive = Boolean(onChange) && !readOnly
  const accessibleValue = Number.isFinite(current) ? current : 0

  const handlePointer = (event: PointerEvent<HTMLButtonElement>, star: number) => {
    if (!isInteractive) return
    const rect = event.currentTarget.getBoundingClientRect()
    const next = event.clientX - rect.left < rect.width / 2 ? star - 0.5 : star
    onChange?.(next === current ? null : next)
  }

  return (
    <div
      className="flex items-center gap-1"
      aria-label={readOnly ? `${accessibleValue} out of 5 stars` : undefined}
      role={readOnly ? "img" : "group"}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = Math.min(Math.max(current - (star - 1), 0), 1)
        return (
          <div key={star} className={cn("relative", sizes.wrapper)}>
            <Star aria-hidden="true" className={cn("text-muted-foreground/40", sizes.icon)} />
            <div className="absolute inset-0 overflow-hidden" style={{ width: `${filled * 100}%` }}>
              <Star aria-hidden="true" className={cn(TONE_MAP[tone], sizes.icon)} />
            </div>
            {isInteractive && (
              <button
                type="button"
                className="absolute -inset-1 rounded-[6px] touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
                onPointerDown={(event) => handlePointer(event, star)}
                aria-label={`Set rating near ${star} stars. Tap the left half for ${star - 0.5} and the right half for ${star}.`}
              />
            )}
          </div>
        )
      })}
    </div>
  )
}
