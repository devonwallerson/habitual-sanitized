"use client"

import { useMemo, useState } from "react"
import { Sparkles, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { SelectorShell } from "@/components/selector-shell"
import type { DailyMindDescriptor } from "@/lib/daily-settings"
import { DAILY_MIND_TONE_OPTIONS, type DailyMindState } from "@/lib/daily-reflection"
import { cn } from "@/lib/utils"

interface MindReflectionSelectorProps {
  value: DailyMindState
  descriptors: DailyMindDescriptor[]
  onChange: (next: DailyMindState) => void
  isOpen: boolean
  onClose: () => void
}

const normalizeWord = (value: string) => value.trim().toLowerCase()

export function MindReflectionSelector({
  value,
  descriptors,
  onChange,
  isOpen,
  onClose,
}: MindReflectionSelectorProps) {
  const [customDescriptor, setCustomDescriptor] = useState("")

  const descriptorOptions = useMemo(
    () =>
      descriptors
        .filter((descriptor) => descriptor.active)
        .sort((left, right) => left.sortOrder - right.sortOrder || left.label.localeCompare(right.label)),
    [descriptors]
  )

  const selectedSet = useMemo(
    () => new Set(value.descriptors.map((item) => normalizeWord(item))),
    [value.descriptors]
  )

  const setHeadlineWord = (headlineWord: string) => {
    onChange({ ...value, headlineWord })
  }

  const setToneScore = (toneScore: number) => {
    onChange({
      ...value,
      toneScore: value.toneScore === toneScore ? null : toneScore,
    })
  }

  const toggleDescriptor = (label: string) => {
    const normalized = normalizeWord(label)
    const nextDescriptors = selectedSet.has(normalized)
      ? value.descriptors.filter((item) => normalizeWord(item) !== normalized)
      : [...value.descriptors, label.trim()]
    onChange({ ...value, descriptors: nextDescriptors })
  }

  const removeDescriptor = (label: string) => {
    const normalized = normalizeWord(label)
    onChange({
      ...value,
      descriptors: value.descriptors.filter((item) => normalizeWord(item) !== normalized),
    })
  }

  const addCustomDescriptor = () => {
    const trimmed = customDescriptor.trim()
    if (!trimmed || selectedSet.has(normalizeWord(trimmed))) return
    onChange({
      ...value,
      descriptors: [...value.descriptors, trimmed],
    })
    setCustomDescriptor("")
  }

  const clearAll = () => {
    onChange({
      headlineWord: "",
      descriptors: [],
      toneScore: null,
      note: "",
    })
  }

  return (
    <SelectorShell
      isOpen={isOpen}
      onClose={onClose}
      title="Mind"
      variant="immersive"
      headerActions={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={clearAll}
            disabled={!value.headlineWord && value.descriptors.length === 0 && value.toneScore === null && !value.note}
            className="rounded-2xl border-0 bg-white/[0.05] px-4 text-muted-foreground hover:bg-white/[0.08] hover:text-foreground disabled:bg-white/[0.03] disabled:text-muted-foreground/60"
          >
            Clear
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="rounded-2xl border-0 bg-white/[0.08] px-4 text-foreground hover:bg-white/[0.12]"
          >
            Done
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="rounded-[1.5rem] bg-white/[0.03] px-3 py-3 sm:px-4 sm:py-4">
          <div className="text-[11px] uppercase tracking-[0.24em] text-muted-foreground">Headline</div>
          <Input
            value={value.headlineWord}
            onChange={(event) => setHeadlineWord(event.target.value)}
            placeholder="How did the day feel in one word?"
            className="mt-3 h-11 rounded-2xl border-0 bg-white/[0.05] px-3 text-base focus-visible:ring-[hsl(var(--magenta))] focus-visible:ring-offset-0"
          />
        </div>

        <div className="rounded-[1.5rem] bg-white/[0.03] px-3 py-3 sm:px-4 sm:py-4">
          <div className="text-[11px] uppercase tracking-[0.24em] text-muted-foreground">Tone</div>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
            {DAILY_MIND_TONE_OPTIONS.map((option) => {
              const active = value.toneScore === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setToneScore(option.value)}
                  className={cn(
                    "rounded-2xl px-3 py-3 text-left transition",
                    active
                      ? "bg-white/[0.05] text-foreground ring-1 ring-[hsl(var(--magenta))]/70"
                      : "bg-white/[0.05] text-muted-foreground hover:bg-white/[0.08]"
                  )}
                >
                  <div className={cn("text-lg font-semibold", active ? "text-foreground" : "text-muted-foreground")}>
                    {option.value}
                  </div>
                  <div className={cn("text-[11px] uppercase tracking-[0.2em]", active ? "text-foreground" : "text-muted-foreground")}>
                    {option.label}
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        <div className="rounded-[1.5rem] bg-white/[0.03] px-3 py-3 sm:px-4 sm:py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="text-[11px] uppercase tracking-[0.24em] text-muted-foreground">Descriptors</div>
            <div className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              {value.descriptors.length}
            </div>
          </div>

          {value.descriptors.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {value.descriptors.map((descriptor) => (
                <button
                  key={descriptor}
                  type="button"
                  onClick={() => removeDescriptor(descriptor)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1.5 text-xs text-foreground ring-1 ring-[hsl(var(--magenta))]/40"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{descriptor}</span>
                  <X className="h-3 w-3 text-muted-foreground" />
                </button>
              ))}
            </div>
          ) : null}

          <div className="mt-3 flex items-center gap-2 rounded-[1.25rem] bg-white/[0.05] p-1.5">
            <Input
              value={customDescriptor}
              onChange={(event) => setCustomDescriptor(event.target.value)}
              placeholder="Add your own word"
              className="h-9 border-0 bg-transparent px-3 text-sm focus-visible:ring-0 focus-visible:ring-offset-0"
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault()
                  addCustomDescriptor()
                }
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 rounded-[1rem] border-0 bg-white/[0.08] px-3 text-foreground hover:bg-white/[0.12]"
              onClick={addCustomDescriptor}
            >
              Add
            </Button>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {descriptorOptions.map((descriptor) => {
              const active = selectedSet.has(normalizeWord(descriptor.label))
              return (
                <button
                  key={descriptor.id}
                  type="button"
                  onClick={() => toggleDescriptor(descriptor.label)}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-xs transition",
                    active
                      ? "bg-white/[0.08] text-foreground ring-1 ring-[hsl(var(--magenta))]/60"
                      : "bg-white/[0.05] text-muted-foreground hover:bg-white/[0.08]"
                  )}
                >
                  {descriptor.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="rounded-[1.5rem] bg-white/[0.03] px-3 py-3 sm:px-4 sm:py-4">
          <div className="text-[11px] uppercase tracking-[0.24em] text-muted-foreground">Note</div>
          <Textarea
            value={value.note}
            onChange={(event) => onChange({ ...value, note: event.target.value })}
            placeholder="Optional note about what shaped the day."
            className="mt-3 min-h-[120px] rounded-[1.25rem] border-0 bg-white/[0.05] px-3 py-3 focus-visible:ring-[hsl(var(--magenta))] focus-visible:ring-offset-0"
          />
        </div>
      </div>
    </SelectorShell>
  )
}
