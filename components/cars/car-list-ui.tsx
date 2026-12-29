"use client"

import type { CarListType } from "@/lib/car-lists"
import type { Car } from "@/lib/cars-mock"
import { cn } from "@/lib/utils"

export const CAR_LIST_TYPE_OPTIONS: Array<{ value: CarListType; label: string; toneClass: string }> = [
  {
    value: "general",
    label: "General",
    toneClass: "border-white/10 bg-white/[0.06] text-white/72",
  },
  {
    value: "hot",
    label: "Hot",
    toneClass: "border-amber-300/30 bg-amber-300/10 text-amber-200",
  },
  {
    value: "comparison",
    label: "Compare",
    toneClass: "border-[hsl(var(--magenta))]/35 bg-[hsl(var(--magenta))]/10 text-[hsl(var(--magenta))]",
  },
]

export const getCarListTypeLabel = (value: CarListType) =>
  CAR_LIST_TYPE_OPTIONS.find((option) => option.value === value)?.label ?? "General"

export const getCarListTypeToneClass = (value: CarListType) =>
  CAR_LIST_TYPE_OPTIONS.find((option) => option.value === value)?.toneClass ?? CAR_LIST_TYPE_OPTIONS[0].toneClass

export function CarListTypeChooser({
  value,
  onChange,
  className,
}: {
  value: CarListType
  onChange: (value: CarListType) => void
  className?: string
}) {
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {CAR_LIST_TYPE_OPTIONS.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-[11px] uppercase tracking-[0.22em] transition",
              active
                ? option.toneClass
                : "border-white/10 bg-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export function CarListCover({
  cars,
  title,
  className,
  overlay,
}: {
  cars: Car[]
  title: string
  className?: string
  overlay?: React.ReactNode
}) {
  const photos = cars.map((car) => car.photoUrl).filter((value): value is string => Boolean(value)).slice(0, 3)

  return (
    <div className={cn("relative overflow-hidden rounded-[28px] border border-white/10 bg-black/70", className)}>
      {photos.length === 0 ? (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.08),_transparent_38%),linear-gradient(180deg,_rgba(18,19,24,0.96),_rgba(6,6,8,0.98))]" />
      ) : photos.length === 1 ? (
        <img src={photos[0]} alt={title} className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
      ) : (
        <div className="absolute inset-0 grid grid-cols-[1.3fr_0.7fr] grid-rows-2 gap-1.5 p-1.5">
          <div className="row-span-2 overflow-hidden rounded-[22px]">
            <img src={photos[0]} alt={title} className="h-full w-full object-cover" loading="lazy" />
          </div>
          <div className="overflow-hidden rounded-[18px]">
            <img src={photos[1]} alt={title} className="h-full w-full object-cover" loading="lazy" />
          </div>
          <div className="overflow-hidden rounded-[18px]">
            <img
              src={photos[2] ?? photos[1]}
              alt={title}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          </div>
        </div>
      )}

      <div className="absolute inset-0 bg-[linear-gradient(180deg,_rgba(5,5,7,0.08),_rgba(5,5,7,0.18)_42%,_rgba(5,5,7,0.88)_100%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(255,255,255,0.12),_transparent_42%)]" />
      {overlay ? <div className="absolute inset-0">{overlay}</div> : null}
    </div>
  )
}
