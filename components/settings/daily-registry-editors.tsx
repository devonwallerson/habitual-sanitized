"use client"

import { useEffect, useMemo, useState } from "react"
import { ArrowDown, ArrowUp, Plus, RotateCcw, Save } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  DAILY_SUPPLEMENT_SLOTS,
  DAILY_SUPPLEMENT_TRACKING_MODES,
  DAILY_SYMPTOM_CATEGORIES,
  type DailyContextTagDefinition,
  type DailyMindDescriptor,
  type DailySupplementDefinition,
  type DailySupplementSlot,
  type DailySupplementTrackingMode,
  type DailySymptomCategory,
  type DailySymptomDefinition,
  normalizeSupplementDefinitionId,
} from "@/lib/daily-settings"
import { cn } from "@/lib/utils"

type SaveState = { success: boolean; message: string } | null

const moveItem = <T,>(items: T[], index: number, direction: "up" | "down") => {
  const targetIndex = direction === "up" ? index - 1 : index + 1
  if (targetIndex < 0 || targetIndex >= items.length) return items
  const next = [...items]
  const [moved] = next.splice(index, 1)
  next.splice(targetIndex, 0, moved)
  return next
}

const withSortOrder = <T extends { sortOrder: number }>(items: T[]) =>
  items.map((item, index) => ({ ...item, sortOrder: index }))

function EditorShell({
  title,
  description,
  dirty,
  isSaving,
  status,
  onReset,
  onSave,
  children,
}: {
  title: string
  description: string
  dirty: boolean
  isSaving: boolean
  status: SaveState
  onReset: () => void
  onSave: () => void
  children: React.ReactNode
}) {
  return (
    <div className="space-y-2 px-3 py-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="text-sm font-medium text-zinc-100">{title}</div>
          <div className="text-[11px] leading-5 text-zinc-500">{description}</div>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" className="border-white/15 bg-black/70" onClick={onReset} disabled={!dirty || isSaving}>
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            Reset
          </Button>
          <Button type="button" size="sm" onClick={onSave} disabled={!dirty || isSaving}>
            <Save className="mr-1.5 h-3.5 w-3.5" />
            {isSaving ? "Saving..." : "Save"}
          </Button>
        </div>
      </div>
      {children}
      {status ? (
        <div className={cn("text-xs", status.success ? "text-emerald-300" : "text-rose-300")}>{status.message}</div>
      ) : null}
    </div>
  )
}

export function SupplementDefinitionsEditor({
  value,
  onSave,
}: {
  value: DailySupplementDefinition[]
  onSave: (next: DailySupplementDefinition[]) => Promise<void>
}) {
  const [draft, setDraft] = useState<DailySupplementDefinition[]>(value)
  const [newName, setNewName] = useState("")
  const [status, setStatus] = useState<SaveState>(null)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    setDraft(value)
  }, [value])

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(value), [draft, value])

  const updateDefinition = (id: string, patch: Partial<DailySupplementDefinition>) => {
    setDraft((current) =>
      withSortOrder(
        current.map((item) => (item.id === id ? { ...item, ...patch } : item))
      )
    )
  }

  const toggleSlot = (id: string, slot: DailySupplementSlot) => {
    setDraft((current) =>
      withSortOrder(
        current.map((item) => {
          if (item.id !== id) return item
          const currentSlots = new Set(item.defaultSlots)
          if (currentSlots.has(slot)) {
            currentSlots.delete(slot)
          } else {
            currentSlots.add(slot)
          }
          const nextSlots = DAILY_SUPPLEMENT_SLOTS.filter((entry) => currentSlots.has(entry))
          return {
            ...item,
            defaultSlots: nextSlots.length > 0 ? nextSlots : [slot],
          }
        })
      )
    )
  }

  const addDefinition = () => {
    const trimmed = newName.trim()
    if (!trimmed) return
    const id = normalizeSupplementDefinitionId(trimmed)
    if (!id || draft.some((item) => item.id === id)) {
      setStatus({ success: false, message: "Supplement name already exists." })
      return
    }
    setDraft((current) =>
      withSortOrder([
        ...current,
        {
          id,
          name: trimmed,
          trackingMode: "toggle",
          defaultSlots: ["am"],
          unit: null,
          active: true,
          required: false,
          sortOrder: current.length,
          aliases: [],
        },
      ])
    )
    setNewName("")
    setStatus(null)
  }

  const handleSave = async () => {
    setIsSaving(true)
    setStatus(null)
    try {
      await onSave(withSortOrder(draft))
      setStatus({ success: true, message: "Supplement stack updated." })
    } catch (error) {
      setStatus({
        success: false,
        message: error instanceof Error ? error.message : "Failed to save supplements.",
      })
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <EditorShell
      title="Supplement registry"
      description="Create your stack, choose how each supplement is logged, and control its default slot."
      dirty={dirty}
      isSaving={isSaving}
      status={status}
      onReset={() => {
        setDraft(value)
        setStatus(null)
      }}
      onSave={handleSave}
    >
      <div className="space-y-2">
        {draft.map((definition, index) => (
          <div key={definition.id} className="rounded-xl border border-white/10 bg-black/70 p-2.5">
            <div className="grid gap-2 lg:grid-cols-[minmax(0,1.25fr)_190px_110px_auto]">
              <div className="flex items-center gap-2">
                <span className="shrink-0 text-[10px] uppercase tracking-[0.24em] text-zinc-500">Name</span>
                <Input
                  className="h-8"
                  value={definition.name}
                  onChange={(event) => updateDefinition(definition.id, { name: event.target.value })}
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="shrink-0 text-[10px] uppercase tracking-[0.24em] text-zinc-500">Mode</span>
                <Select
                  value={definition.trackingMode}
                  onValueChange={(next) =>
                    updateDefinition(definition.id, {
                      trackingMode: next as DailySupplementTrackingMode,
                      defaultSlots:
                        next === "scheduled"
                          ? definition.defaultSlots.includes("pm")
                            ? definition.defaultSlots
                            : ["am", "pm"]
                          : definition.defaultSlots.length > 0
                            ? definition.defaultSlots
                            : ["am"],
                    })
                  }
                >
                  <SelectTrigger className="h-8 border-white/10 bg-black/70">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DAILY_SUPPLEMENT_TRACKING_MODES.map((mode) => (
                      <SelectItem key={mode} value={mode}>
                        {mode}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2">
                <span className="shrink-0 text-[10px] uppercase tracking-[0.24em] text-zinc-500">Unit</span>
                <Input
                  className="h-8"
                  value={definition.unit ?? ""}
                  onChange={(event) => updateDefinition(definition.id, { unit: event.target.value || null })}
                  placeholder={definition.trackingMode === "dose" ? "g" : "Optional"}
                />
              </div>
              <div className="flex items-end gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 border-white/15 bg-black/70"
                  onClick={() => setDraft((current) => withSortOrder(moveItem(current, index, "up")))}
                  disabled={index === 0}
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 border-white/15 bg-black/70"
                  onClick={() => setDraft((current) => withSortOrder(moveItem(current, index, "down")))}
                  disabled={index === draft.length - 1}
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-1.5">
                <span className="text-[10px] uppercase tracking-[0.24em] text-zinc-500">Slots</span>
                {DAILY_SUPPLEMENT_SLOTS.map((slot) => {
                  const selected = definition.defaultSlots.includes(slot)
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => toggleSlot(definition.id, slot)}
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-[0.18em] transition",
                        selected
                          ? "border-[hsl(var(--magenta))]/60 bg-[hsl(var(--magenta))]/15 text-zinc-100"
                          : "border-white/10 bg-black/70 text-zinc-500 hover:border-white/20"
                      )}
                    >
                      {slot === "as_needed" ? "As needed" : slot.toUpperCase()}
                    </button>
                  )
                })}
              </div>
              <button
                type="button"
                onClick={() => updateDefinition(definition.id, { required: !definition.required })}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-[0.18em] transition",
                  definition.required
                    ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-200"
                    : "border-white/10 bg-black/70 text-zinc-500 hover:border-white/20"
                )}
              >
                {definition.required ? "Required" : "Optional"}
              </button>
              <button
                type="button"
                onClick={() => updateDefinition(definition.id, { active: !definition.active })}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-[0.18em] transition",
                  definition.active
                    ? "border-sky-400/35 bg-sky-500/10 text-sky-200"
                    : "border-white/10 bg-black/70 text-zinc-500 hover:border-white/20"
                )}
              >
                {definition.active ? "Shown" : "Archived"}
              </button>
            </div>
          </div>
        ))}

        <div className="rounded-xl border border-dashed border-white/10 bg-black/60 p-2.5">
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <Input
              className="h-8"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="Add supplement"
            />
            <Button type="button" variant="outline" size="sm" className="border-white/15 bg-black/70" onClick={addDefinition}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Add
            </Button>
          </div>
        </div>
      </div>
    </EditorShell>
  )
}

type SimpleRegistryItem = DailyMindDescriptor | DailyContextTagDefinition

export function SimpleDefinitionEditor({
  title,
  description,
  addLabel,
  value,
  onSave,
}: {
  title: string
  description: string
  addLabel: string
  value: SimpleRegistryItem[]
  onSave: (next: SimpleRegistryItem[]) => Promise<void>
}) {
  const [draft, setDraft] = useState<SimpleRegistryItem[]>(value)
  const [newLabel, setNewLabel] = useState("")
  const [status, setStatus] = useState<SaveState>(null)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    setDraft(value)
  }, [value])

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(value), [draft, value])

  const updateItem = (id: string, patch: Partial<SimpleRegistryItem>) => {
    setDraft((current) => withSortOrder(current.map((item) => (item.id === id ? { ...item, ...patch } : item))))
  }

  const addItem = () => {
    const trimmed = newLabel.trim()
    if (!trimmed) return
    const id = normalizeSupplementDefinitionId(trimmed)
    if (!id || draft.some((item) => item.id === id)) {
      setStatus({ success: false, message: `${addLabel} already exists.` })
      return
    }
    setDraft((current) =>
      withSortOrder([
        ...current,
        { id, label: trimmed, active: true, sortOrder: current.length } as SimpleRegistryItem,
      ])
    )
    setNewLabel("")
    setStatus(null)
  }

  const handleSave = async () => {
    setIsSaving(true)
    setStatus(null)
    try {
      await onSave(withSortOrder(draft))
      setStatus({ success: true, message: `${title} updated.` })
    } catch (error) {
      setStatus({
        success: false,
        message: error instanceof Error ? error.message : `Failed to save ${title.toLowerCase()}.`,
      })
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <EditorShell
      title={title}
      description={description}
      dirty={dirty}
      isSaving={isSaving}
      status={status}
      onReset={() => {
        setDraft(value)
        setStatus(null)
      }}
      onSave={handleSave}
    >
      <div className="space-y-2">
        {draft.map((item, index) => (
          <div key={item.id} className="flex flex-col gap-2 rounded-xl border border-white/10 bg-black/70 p-2.5 sm:flex-row sm:items-center">
            <Input className="h-8" value={item.label} onChange={(event) => updateItem(item.id, { label: event.target.value })} />
            <div className="flex items-center gap-2 sm:ml-auto">
              <button
                type="button"
                onClick={() => updateItem(item.id, { active: !item.active })}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-[0.18em]",
                  item.active
                    ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-200"
                    : "border-white/10 bg-black/70 text-zinc-500"
                )}
              >
                {item.active ? "Active" : "Archived"}
              </button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8 border-white/15 bg-black/70"
                onClick={() => setDraft((current) => withSortOrder(moveItem(current, index, "up")))}
                disabled={index === 0}
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8 border-white/15 bg-black/70"
                onClick={() => setDraft((current) => withSortOrder(moveItem(current, index, "down")))}
                disabled={index === draft.length - 1}
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        ))}

        <div className="rounded-xl border border-dashed border-white/10 bg-black/60 p-2.5">
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <Input className="h-8" value={newLabel} onChange={(event) => setNewLabel(event.target.value)} placeholder={addLabel} />
            <Button type="button" variant="outline" size="sm" className="border-white/15 bg-black/70" onClick={addItem}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Add
            </Button>
          </div>
        </div>
      </div>
    </EditorShell>
  )
}

export function SymptomDefinitionsEditor({
  value,
  onSave,
}: {
  value: DailySymptomDefinition[]
  onSave: (next: DailySymptomDefinition[]) => Promise<void>
}) {
  const [draft, setDraft] = useState<DailySymptomDefinition[]>(value)
  const [newLabel, setNewLabel] = useState("")
  const [newCategory, setNewCategory] = useState<DailySymptomCategory>("general")
  const [status, setStatus] = useState<SaveState>(null)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    setDraft(value)
  }, [value])

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(value), [draft, value])

  const updateItem = (id: string, patch: Partial<DailySymptomDefinition>) => {
    setDraft((current) => withSortOrder(current.map((item) => (item.id === id ? { ...item, ...patch } : item))))
  }

  const addItem = () => {
    const trimmed = newLabel.trim()
    if (!trimmed) return
    const id = normalizeSupplementDefinitionId(trimmed)
    if (!id || draft.some((item) => item.id === id)) {
      setStatus({ success: false, message: "Symptom already exists." })
      return
    }
    setDraft((current) =>
      withSortOrder([
        ...current,
        { id, label: trimmed, category: newCategory, active: true, sortOrder: current.length },
      ])
    )
    setNewLabel("")
    setStatus(null)
  }

  const handleSave = async () => {
    setIsSaving(true)
    setStatus(null)
    try {
      await onSave(withSortOrder(draft))
      setStatus({ success: true, message: "Symptom registry updated." })
    } catch (error) {
      setStatus({
        success: false,
        message: error instanceof Error ? error.message : "Failed to save symptoms.",
      })
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <EditorShell
      title="Body-state symptom registry"
      description="Expand symptom coverage now, then the richer Daily body-state editor can plug into the same list."
      dirty={dirty}
      isSaving={isSaving}
      status={status}
      onReset={() => {
        setDraft(value)
        setStatus(null)
      }}
      onSave={handleSave}
    >
      <div className="space-y-2">
        {draft.map((item, index) => (
          <div key={item.id} className="grid gap-2 rounded-xl border border-white/10 bg-black/70 p-2.5 lg:grid-cols-[minmax(0,1fr)_160px_auto]">
            <Input className="h-8" value={item.label} onChange={(event) => updateItem(item.id, { label: event.target.value })} />
            <Select value={item.category} onValueChange={(next) => updateItem(item.id, { category: next as DailySymptomCategory })}>
              <SelectTrigger className="h-8 border-white/10 bg-black/70">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DAILY_SYMPTOM_CATEGORIES.map((category) => (
                  <SelectItem key={category} value={category}>
                    {category.replace(/_/g, " ")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => updateItem(item.id, { active: !item.active })}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-[0.18em]",
                  item.active
                    ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-200"
                    : "border-white/10 bg-black/70 text-zinc-500"
                )}
              >
                {item.active ? "Active" : "Archived"}
              </button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8 border-white/15 bg-black/70"
                onClick={() => setDraft((current) => withSortOrder(moveItem(current, index, "up")))}
                disabled={index === 0}
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8 border-white/15 bg-black/70"
                onClick={() => setDraft((current) => withSortOrder(moveItem(current, index, "down")))}
                disabled={index === draft.length - 1}
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        ))}

        <div className="rounded-xl border border-dashed border-white/10 bg-black/60 p-2.5">
          <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_160px_auto]">
            <Input className="h-8" value={newLabel} onChange={(event) => setNewLabel(event.target.value)} placeholder="Add symptom" />
            <Select value={newCategory} onValueChange={(next) => setNewCategory(next as DailySymptomCategory)}>
              <SelectTrigger className="h-8 border-white/10 bg-black/70">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DAILY_SYMPTOM_CATEGORIES.map((category) => (
                  <SelectItem key={category} value={category}>
                    {category.replace(/_/g, " ")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button type="button" variant="outline" size="sm" className="border-white/15 bg-black/70" onClick={addItem}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Add
            </Button>
          </div>
        </div>
      </div>
    </EditorShell>
  )
}
