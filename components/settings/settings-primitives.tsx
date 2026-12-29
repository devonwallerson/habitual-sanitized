"use client"

import type { ComponentType, ReactNode } from "react"
import { ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"

export function SettingsGroup({
  title,
  children,
  className,
}: {
  title?: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn("space-y-2", className)}>
      {title ? (
        <div className="px-1 text-[11px] uppercase tracking-[0.24em] text-zinc-500">{title}</div>
      ) : null}
      <div className="overflow-hidden rounded-2xl border border-white/12 bg-[#020202] shadow-[0_10px_30px_rgba(0,0,0,0.45)]">
        {children}
      </div>
    </div>
  )
}

export function SettingsRow({
  icon: Icon,
  title,
  description,
  onClick,
  trailing,
  isLast = false,
}: {
  icon?: ComponentType<{ className?: string }>
  title: string
  description?: string
  onClick?: () => void
  trailing?: ReactNode
  isLast?: boolean
}) {
  const row = (
    <div
      className={cn(
        "flex items-center justify-between gap-3 px-4 py-3.5",
        !isLast && "border-b border-white/8"
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        {Icon ? (
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-black text-zinc-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
            <Icon className="h-4 w-4" />
          </span>
        ) : null}
        <div className="min-w-0">
          <div className="truncate text-sm text-zinc-100">{title}</div>
          {description ? <div className="truncate text-xs text-zinc-500">{description}</div> : null}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2 text-xs text-zinc-500">
        {trailing}
        {onClick ? <ChevronRight className="h-4 w-4 text-zinc-600" /> : null}
      </div>
    </div>
  )

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="block w-full text-left transition hover:bg-white/[0.03] active:bg-white/[0.05]"
      >
        {row}
      </button>
    )
  }

  return row
}

export function SettingsToggleRow({
  title,
  description,
  enabled,
  disabled,
  onToggle,
  isLast = false,
}: {
  title: string
  description?: string
  enabled: boolean
  disabled?: boolean
  onToggle: () => void
  isLast?: boolean
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 px-4 py-3.5",
        !isLast && "border-b border-white/8"
      )}
    >
      <div className="min-w-0">
        <div className="text-sm text-zinc-100">{title}</div>
        {description ? <div className="text-xs text-zinc-500">{description}</div> : null}
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={onToggle}
        className={cn(
          "relative inline-flex h-7 w-12 items-center rounded-full border px-1 transition",
          enabled
            ? "border-emerald-400/60 bg-emerald-500/30"
            : "border-white/15 bg-black",
          disabled && "cursor-not-allowed opacity-60"
        )}
      >
        <span
          className={cn(
            "inline-block h-5 w-5 rounded-full bg-zinc-100 shadow-[0_2px_6px_rgba(0,0,0,0.6)] transition-transform",
            enabled ? "translate-x-5" : "translate-x-0"
          )}
        />
      </button>
    </div>
  )
}
