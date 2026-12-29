"use client"

import Link from "next/link"
import { type CSSProperties, type ComponentType, type ReactNode, useCallback, useEffect, useMemo, useState } from "react"
import { AlertTriangle, Check, ChevronDown, ListChecks, Settings, SmilePlus } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { StarRating } from "@/components/star-rating"
import { LocationPicker } from "@/components/location-picker"
import {
  DAILY_SUPPLEMENT_SLOTS,
  getSupplementAmount,
  getSupplementSlotTaken,
  getSupplementDisplayName,
  isSupplementTaken,
  type DailySupplementDefinition,
  type DailySupplementSlot,
  type SupplementData,
} from "@/lib/daily-settings"

export function Panel({
  title,
  settingsHref,
  children,
}: {
  title: string
  settingsHref?: string
  children: ReactNode
}) {
  return (
    <div className="space-y-3 rounded-xl border border-white/5 bg-black/70 p-3 sm:p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm font-medium text-foreground">{title}</div>
        {settingsHref ? (
          <Link
            href={settingsHref}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-black/60 text-muted-foreground transition hover:border-white/20 hover:text-foreground"
            aria-label={`${title} settings`}
          >
            <Settings className="h-3.5 w-3.5" />
          </Link>
        ) : null}
      </div>
      {children}
    </div>
  )
}

export function SelectButton({
  label,
  value,
  icon: Icon,
  onClick,
  preview = [],
  previewItems,
}: {
  label: string
  value: string
  icon: ComponentType<{ className?: string }>
  onClick: () => void
  preview?: string[]
  previewItems?: Array<{ label: string; tone?: string }>
}) {
  const resolvedPreview: Array<{ label: string; tone?: string }> =
    previewItems ?? preview.filter(Boolean).map((item) => ({ label: item }))
  const visiblePreview = resolvedPreview.filter((item) => item.label).slice(0, 3)
  const remaining = resolvedPreview.length - visiblePreview.length
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "w-full rounded-xl border border-white/5 bg-black/70 px-3 py-2.5 text-left",
        "flex items-center justify-between gap-4",
        "transition hover:border-white/10 hover:bg-black/80",
        "focus:outline-none focus:ring-2 focus:ring-[hsl(var(--magenta))] focus:ring-offset-2 focus:ring-offset-black"
      )}
    >
      <div className="flex items-center gap-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/5 text-muted-foreground">
          <Icon className="h-3.5 w-3.5" />
        </div>
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-sm text-foreground">{value}</p>
          {visiblePreview.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
              {visiblePreview.map((item) => (
                <span
                  key={item.label}
                  className={cn(
                    "rounded-full border px-2 py-0.5 leading-none",
                    item.tone ?? "border-white/10 bg-black/80 text-muted-foreground"
                  )}
                >
                  {item.label}
                </span>
              ))}
              {remaining > 0 && (
                <span className="rounded-full border border-white/10 bg-black/80 px-2 py-0.5">
                  +{remaining}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
      <ChevronDown className="h-4 w-4 text-muted-foreground" />
    </button>
  )
}

type SliderTick = { value: number; label: string; tone?: string }

export function SliderField({
  id,
  label,
  value,
  min,
  max,
  step,
  displayValue,
  onChange,
  track,
  fill,
  ticks,
}: {
  id: string
  label: string
  value: number
  min: number
  max: number
  step: number
  displayValue: string
  onChange: (value: number) => void
  track: string
  fill: string
  ticks: SliderTick[]
}) {
  const safeValue = Number.isFinite(value) ? value : min
  const percent = ((safeValue - min) / (max - min)) * 100
  const style = {
    ["--slider-percent" as const]: `${Math.min(100, Math.max(0, percent))}%`,
    ["--slider-track" as const]: track,
    ["--slider-fill" as const]: fill,
  } as CSSProperties

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label htmlFor={id} className="text-xs text-muted-foreground">
          {label}
        </Label>
        <span className="text-xs text-muted-foreground">{displayValue}</span>
      </div>
      <div className="slider-shell" style={style}>
        <div className="slider-track">
          <div className="slider-fill" />
        </div>
        <div className="slider-thumb" />
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={safeValue}
          onChange={(event) => onChange(Number(event.target.value))}
          className="slider-input"
        />
        <div className="slider-ticks">
          {ticks.map((tick) => {
            const tickPercent = ((tick.value - min) / (max - min)) * 100
            const alignClass =
              tick.value === min
                ? "translate-x-0 text-left"
                : tick.value === max
                  ? "-translate-x-full text-right"
                  : "-translate-x-1/2 text-center"
            return (
              <div
                key={tick.value}
                className={cn("slider-tick", alignClass)}
                style={{ left: `${tickPercent}%` }}
              >
                <div className="slider-dot" />
                <span className={cn("text-[10px] text-muted-foreground whitespace-nowrap", tick.tone)}>
                  {tick.label}
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

type MindFocusRow = {
  key: string
  label: string
  value: number | null
}

export function DailyMindFocusPanel({
  rows,
  onChange,
  formatScore,
  settingsHref,
}: {
  rows: MindFocusRow[]
  onChange: (rowKey: string, nextValue: number | null) => void
  formatScore: (value: number | null) => string
  settingsHref?: string
}) {
  return (
    <Panel title="Mind & focus" settingsHref={settingsHref}>
      <div className="space-y-3">
        {rows.map((row) => (
          <div key={row.key} className="flex items-center justify-between gap-3">
            <div className="text-sm text-foreground">{row.label}</div>
            <div className="flex items-center gap-3">
              <StarRating value={row.value} onChange={(next) => onChange(row.key, next)} size="sm" />
              <div className="w-10 text-right text-xs text-muted-foreground">{formatScore(row.value)}</div>
            </div>
          </div>
        ))}
      </div>
    </Panel>
  )
}

export function DailyMindReflectionPanel({
  value,
  preview,
  onOpen,
  settingsHref,
}: {
  value: string
  preview: string[]
  onOpen: () => void
  settingsHref?: string
}) {
  return (
    <Panel title="Mind" settingsHref={settingsHref}>
      <SelectButton label="Reflection" value={value} preview={preview} icon={SmilePlus} onClick={onOpen} />
    </Panel>
  )
}

export function DailyContextPanel({
  eventsValue,
  eventsPreviewItems,
  onOpenEvents,
  locationIds,
  onLocationChange,
  showHomeLocationWarning,
  settingsHref,
}: {
  eventsValue: string
  eventsPreviewItems: Array<{ label: string; tone?: string }>
  onOpenEvents: () => void
  locationIds: string[]
  onLocationChange: (ids: string[]) => void
  showHomeLocationWarning: boolean
  settingsHref?: string
}) {
  return (
    <Panel title="Context" settingsHref={settingsHref}>
      <div className="grid gap-3">
        <SelectButton
          label="Events, symptoms & travel"
          value={eventsValue}
          previewItems={eventsPreviewItems}
          icon={ListChecks}
          onClick={onOpenEvents}
        />
        <div className="space-y-2">
          <Label className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Locations</Label>
          <LocationPicker
            variant="daily"
            selectedIds={locationIds}
            onSelectionChange={onLocationChange}
            placeholder="Where were you today?"
            enablePoiDetails
          />
          {showHomeLocationWarning ? (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
              <span>No home location detected for this day yet. Add where you woke up to keep location context clean.</span>
            </div>
          ) : null}
        </div>
      </div>
    </Panel>
  )
}

const SLOT_SHORT_LABELS: Record<DailySupplementSlot, string> = {
  am: "AM",
  pm: "PM",
  as_needed: "PRN",
}

export function DailySupplementsPanel({
  definitions,
  logs,
  onChange,
  settingsHref,
}: {
  definitions: DailySupplementDefinition[]
  logs: Record<string, SupplementData>
  onChange: (next: Record<string, SupplementData>) => void
  settingsHref?: string
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [activeSlot, setActiveSlot] = useState<DailySupplementSlot>("am")
  const activeDefinitions = useMemo(
    () => definitions.filter((definition) => definition.active),
    [definitions]
  )

  const getTakenState = useCallback(
    (definition: DailySupplementDefinition, slot: DailySupplementSlot) =>
      definition.trackingMode === "scheduled"
        ? getSupplementSlotTaken(logs[definition.id], slot)
        : isSupplementTaken(logs[definition.id]),
    [logs]
  )

  const setLog = (definition: DailySupplementDefinition, nextLog: SupplementData | null) => {
    const next = { ...logs }
    if (!nextLog || !isSupplementTaken(nextLog)) {
      delete next[definition.id]
    } else {
      next[definition.id] = {
        ...nextLog,
        label: definition.name,
        unit: nextLog.unit ?? definition.unit ?? null,
      }
    }
    onChange(next)
  }

  const toggleSupplement = (definition: DailySupplementDefinition) => {
    const current = logs[definition.id]
    setLog(
      definition,
      isSupplementTaken(current)
        ? null
        : {
            taken: true,
            amount: definition.trackingMode === "dose" ? current?.amount ?? 1 : current?.amount,
            label: definition.name,
            unit: definition.unit ?? null,
          }
    )
  }

  const toggleScheduledSlot = (definition: DailySupplementDefinition, slot: DailySupplementSlot) => {
    const current = logs[definition.id]
    const nextSlots = {
      ...(current?.slots ?? {}),
      [slot]: !getSupplementSlotTaken(current, slot),
    }
    const nextLog: SupplementData = {
      ...(current ?? { taken: false }),
      taken: Object.values(nextSlots).some(Boolean),
      label: definition.name,
      unit: definition.unit ?? null,
      slots: nextSlots,
    }
    setLog(definition, nextLog)
  }

  const setDoseAmount = (definition: DailySupplementDefinition, rawValue: string) => {
    const parsed = rawValue.trim() ? Number(rawValue) : null
    const amount = typeof parsed === "number" && Number.isFinite(parsed) && parsed > 0 ? parsed : null
    const current = logs[definition.id]
    setLog(
      definition,
      amount === null
        ? null
        : {
            ...(current ?? { taken: false }),
            taken: true,
            amount,
            label: definition.name,
            unit: definition.unit ?? null,
          }
      )
  }

  const slotGroups = useMemo(
    () =>
      DAILY_SUPPLEMENT_SLOTS.map((slot) => {
        const definitionsForSlot = activeDefinitions
          .filter((definition) => {
            if (definition.trackingMode === "scheduled") return definition.defaultSlots.includes(slot)
            return (definition.defaultSlots[0] ?? "am") === slot
          })
          .sort((left, right) => {
            if (left.required !== right.required) return left.required ? -1 : 1
            return left.sortOrder - right.sortOrder || left.name.localeCompare(right.name)
          })

        const logged = definitionsForSlot.filter((definition) => getTakenState(definition, slot)).length
        const requiredTotal = definitionsForSlot.filter((definition) => definition.required).length
        const pendingRequired = definitionsForSlot.filter(
          (definition) => definition.required && !getTakenState(definition, slot)
        ).length

        return {
          slot,
          definitions: definitionsForSlot,
          total: definitionsForSlot.length,
          logged,
          requiredTotal,
          pendingRequired,
        }
      }).filter((group) => group.total > 0),
    [activeDefinitions, getTakenState]
  )

  useEffect(() => {
    if (!isOpen || slotGroups.length === 0) return
    if (slotGroups.some((group) => group.slot === activeSlot)) return
    const preferred =
      slotGroups.find((group) => group.pendingRequired > 0) ??
      slotGroups.find((group) => group.logged < group.total) ??
      slotGroups[0]
    setActiveSlot(preferred.slot)
  }, [activeSlot, isOpen, slotGroups])

  const activeGroup =
    slotGroups.find((group) => group.slot === activeSlot) ??
    slotGroups.find((group) => group.pendingRequired > 0) ??
    slotGroups[0] ??
    null

  const totalTasks = slotGroups.reduce((sum, group) => sum + group.total, 0)
  const loggedCount = slotGroups.reduce((sum, group) => sum + group.logged, 0)
  const requiredRemaining = slotGroups.reduce((sum, group) => sum + group.pendingRequired, 0)
  const summaryValue =
    totalTasks === 0
      ? "No supplements configured"
      : requiredRemaining > 0
        ? `${loggedCount}/${totalTasks} logged · ${requiredRemaining} required left`
        : `${loggedCount}/${totalTasks} logged`
  const previewItems = slotGroups.slice(0, 3).map((group) => ({
    label: `${SLOT_SHORT_LABELS[group.slot]} ${group.logged}/${group.total}`,
    tone:
      group.pendingRequired > 0
        ? "border-amber-400/25 bg-amber-500/10 text-amber-200"
        : "border-emerald-400/25 bg-emerald-500/10 text-emerald-200",
  }))

  return (
    <Panel title="Today's stack" settingsHref={settingsHref}>
      {activeDefinitions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 bg-black/60 px-3 py-4 text-sm text-muted-foreground">
          Add supplement definitions in Settings to build your stack.
        </div>
      ) : (
        <>
          <SelectButton
            label="Stack"
            value={summaryValue}
            previewItems={previewItems}
            icon={ListChecks}
            onClick={() => setIsOpen(true)}
          />
          {isOpen ? (
            <>
              <div className="fixed inset-0 z-40 bg-black/55 backdrop-blur-md" onClick={() => setIsOpen(false)} />
              <div className="fixed inset-0 z-50 bg-[#050505] shadow-2xl sm:inset-x-auto sm:left-1/2 sm:top-1/2 sm:h-[92vh] sm:max-h-[92vh] sm:w-[min(97vw,1040px)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:overflow-hidden sm:rounded-[1.75rem]">
                <div className="flex h-full flex-col">
                  <div className="sticky top-0 z-10 bg-[#050505]/96 px-3 pb-3 pt-[max(0.9rem,env(safe-area-inset-top))] backdrop-blur sm:px-5 sm:pt-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 text-lg font-semibold text-foreground">Today&apos;s stack</div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-2xl border-0 bg-white/[0.08] px-4 text-foreground hover:bg-white/[0.12]"
                        onClick={() => setIsOpen(false)}
                      >
                        Done
                      </Button>
                    </div>

                    {slotGroups.length > 0 ? (
                      <div className="mt-3 grid grid-cols-3 gap-2">
                        {slotGroups.map((group) => (
                          <button
                            key={group.slot}
                            type="button"
                            onClick={() => setActiveSlot(group.slot)}
                            className={cn(
                              "rounded-2xl px-3 py-3 text-left transition",
                              activeGroup?.slot === group.slot
                                ? "bg-white/[0.05] text-foreground ring-1 ring-[hsl(var(--magenta))]/70"
                                : "bg-white/[0.05] text-muted-foreground hover:bg-white/[0.08]"
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] uppercase tracking-[0.24em]">
                                {SLOT_SHORT_LABELS[group.slot]}
                              </span>
                              <span className="text-sm font-medium">
                                {group.logged}/{group.total}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <div className="overflow-y-auto px-2 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-1 sm:px-5 sm:pb-5 sm:pt-2">
                    {activeGroup ? (
                      <div className="rounded-[1.5rem] bg-white/[0.03] px-1 py-1 sm:px-2 sm:py-2">
                          {activeGroup.definitions.map((definition, index) => {
                            const current = logs[definition.id]
                            const amount = getSupplementAmount(current)
                            const taken = getTakenState(definition, activeGroup.slot)
                            const displayName = getSupplementDisplayName(definition.id, current, definitions)

                            return (
                              <div
                                key={`${definition.id}-${activeGroup.slot}`}
                                className={cn(
                                  "flex items-center gap-2 rounded-[1.25rem] px-2 py-2 sm:px-3",
                                  index > 0 && "mt-1",
                                  taken ? "bg-white/[0.08]" : "bg-transparent"
                                )}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                                    <div className="truncate text-[15px] font-medium text-foreground sm:text-base">{displayName}</div>
                                    {definition.required ? (
                                      <span className="rounded-full bg-emerald-500/14 px-2 py-0.5 text-[10px] uppercase tracking-[0.18em] text-emerald-200">
                                        Required
                                      </span>
                                    ) : null}
                                  </div>
                                </div>

                                <div className="flex flex-shrink-0 items-center gap-2">
                                  {definition.trackingMode === "dose" ? (
                                    <div className="flex h-10 items-center rounded-2xl bg-white/[0.08] pr-2">
                                      <Input
                                        type="number"
                                        min="0"
                                        step="0.5"
                                        inputMode="decimal"
                                        value={typeof amount === "number" ? String(amount) : ""}
                                        onChange={(event) => setDoseAmount(definition, event.target.value)}
                                        className="h-10 w-16 border-0 bg-transparent px-2 text-center text-sm focus-visible:ring-0 focus-visible:ring-offset-0 sm:w-20"
                                        placeholder={definition.unit ?? "Dose"}
                                      />
                                      {definition.unit ? (
                                        <span className="pr-1 text-xs uppercase tracking-[0.16em] text-muted-foreground">
                                          {definition.unit}
                                        </span>
                                      ) : null}
                                    </div>
                                  ) : null}

                                  <Button
                                    type="button"
                                    variant={taken ? "default" : "outline"}
                                    size="sm"
                                    className={cn(
                                      "h-10 rounded-2xl border-0 px-3 text-xs uppercase tracking-[0.18em] sm:px-4",
                                      taken
                                        ? "bg-[hsl(var(--magenta))] text-white hover:bg-[hsl(var(--magenta))]/90"
                                        : "bg-white/[0.08] text-foreground hover:bg-white/[0.12]"
                                    )}
                                    onClick={() =>
                                      definition.trackingMode === "scheduled"
                                        ? toggleScheduledSlot(definition, activeGroup.slot)
                                        : toggleSupplement(definition)
                                    }
                                  >
                                    {taken ? <Check className="mr-1.5 h-3.5 w-3.5" /> : null}
                                    {definition.trackingMode === "dose"
                                      ? taken
                                        ? "Clear"
                                        : "Log"
                                      : taken
                                        ? "Done"
                                        : definition.trackingMode === "scheduled"
                                          ? "Mark"
                                          : "Take"}
                                  </Button>
                                </div>
                              </div>
                            )
                          })}
                      </div>
                    ) : (
                      <div className="rounded-2xl bg-white/[0.03] px-4 py-6 text-center text-sm text-muted-foreground">
                        No supplements assigned to this stack yet.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </>
      )}
    </Panel>
  )
}

export function CollapsibleOuraPanel({
  panelId,
  isOpen,
  onToggle,
  settingsHref,
  summary,
  children,
}: {
  panelId: string
  isOpen: boolean
  onToggle: () => void
  settingsHref?: string
  summary: string
  children: ReactNode
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/60 px-4 py-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggle}
          className="flex flex-1 items-center justify-between gap-3 text-left"
          aria-expanded={isOpen}
          aria-controls={panelId}
        >
          <div>
            <p className="text-[11px] uppercase tracking-[0.3em] text-muted-foreground">Oura</p>
            <p className="text-xs text-muted-foreground">{summary}</p>
          </div>
          <ChevronDown
            className={cn(
              "h-4 w-4 text-muted-foreground transition-transform",
              isOpen && "rotate-180"
            )}
          />
        </button>
        {settingsHref ? (
          <Link
            href={settingsHref}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-black/60 text-muted-foreground transition hover:border-white/20 hover:text-foreground"
            aria-label="Oura settings"
          >
            <Settings className="h-3.5 w-3.5" />
          </Link>
        ) : null}
      </div>
      {isOpen ? <div id={panelId} className="mt-3 border-t border-white/10 pt-3">{children}</div> : null}
    </div>
  )
}
