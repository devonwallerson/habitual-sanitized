"use client"

import { useMemo, useState } from "react"
import { Check, Search, Sparkles, Star, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { SelectorShell } from "@/components/selector-shell"
import { useConfig } from "@/components/config-provider"
import { cn } from "@/lib/utils"

type MoodCategory = "happy" | "neutral" | "bad"

const MOOD_CATEGORIES: Array<{ id: MoodCategory; label: string; tone: string }> = [
  { id: "happy", label: "Positive", tone: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40" },
  { id: "neutral", label: "Neutral", tone: "bg-amber-500/20 text-amber-300 border-amber-500/40" },
  { id: "bad", label: "Negative", tone: "bg-rose-500/20 text-rose-300 border-rose-500/40" },
]

export interface MoodCaptureValue {
  primaryMoodTag: string | null
  moodModifiers: string[]
  moodIntensity: number | null
}

interface MoodCaptureSelectorProps {
  value: MoodCaptureValue
  onChange: (next: MoodCaptureValue) => void
  isOpen: boolean
  onClose: () => void
}

export function MoodCaptureSelector({ value, onChange, isOpen, onClose }: MoodCaptureSelectorProps) {
  const { moods } = useConfig()
  const [activeCategory, setActiveCategory] = useState<MoodCategory>("happy")
  const [searchTerm, setSearchTerm] = useState("")

  const moodNameById = useMemo(() => {
    const map = new Map<string, string>()
    moods.forEach((mood) => map.set(mood.id, mood.name))
    return map
  }, [moods])

  const selectedMoodIds = useMemo(() => {
    const ids = new Set<string>()
    if (value.primaryMoodTag) ids.add(value.primaryMoodTag)
    value.moodModifiers.forEach((moodId) => ids.add(moodId))
    return Array.from(ids)
  }, [value.moodModifiers, value.primaryMoodTag])

  const filteredMoods = useMemo(() => {
    const query = searchTerm.trim().toLowerCase()
    return moods
      .filter((mood) => mood.category === activeCategory)
      .filter((mood) => (query ? mood.name.toLowerCase().includes(query) : true))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [activeCategory, moods, searchTerm])

  const setPrimary = (moodId: string | null) => {
    if (!moodId) {
      const currentPrimary = value.primaryMoodTag
      const nextModifiers = [...value.moodModifiers]
      if (currentPrimary && !nextModifiers.includes(currentPrimary)) {
        nextModifiers.push(currentPrimary)
      }
      onChange({
        ...value,
        primaryMoodTag: null,
        moodModifiers: nextModifiers,
      })
      return
    }

    onChange({
      ...value,
      primaryMoodTag: moodId,
      moodModifiers: value.moodModifiers.filter((item) => item !== moodId),
    })
  }

  const removeMood = (moodId: string) => {
    onChange({
      ...value,
      primaryMoodTag: value.primaryMoodTag === moodId ? null : value.primaryMoodTag,
      moodModifiers: value.moodModifiers.filter((item) => item !== moodId),
    })
  }

  const toggleMoodSelection = (moodId: string) => {
    if (value.primaryMoodTag === moodId) {
      onChange({
        ...value,
        primaryMoodTag: null,
      })
      return
    }
    if (value.moodModifiers.includes(moodId)) {
      onChange({
        ...value,
        moodModifiers: value.moodModifiers.filter((item) => item !== moodId),
      })
      return
    }
    onChange({
      ...value,
      moodModifiers: [...value.moodModifiers, moodId],
    })
  }

  const setIntensity = (intensity: number) => {
    onChange({
      ...value,
      moodIntensity: value.moodIntensity === intensity ? null : intensity,
    })
  }

  const search = (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={searchTerm}
        onChange={(event) => setSearchTerm(event.target.value)}
        placeholder="Search emotions"
        className="h-9 pl-9 pr-8 text-sm"
      />
      {searchTerm ? (
        <button
          type="button"
          onClick={() => setSearchTerm("")}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:text-foreground"
          aria-label="Clear search"
        >
          <span className="text-xs">×</span>
        </button>
      ) : null}
    </div>
  )

  return (
    <SelectorShell
      isOpen={isOpen}
      onClose={onClose}
      title="Emotions"
      toolbar={
        <div className="flex gap-2">
          {MOOD_CATEGORIES.map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => setActiveCategory(category.id)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs uppercase tracking-[0.2em] transition",
                activeCategory === category.id
                  ? category.tone
                  : "border-white/10 bg-black/60 text-muted-foreground hover:border-white/20"
              )}
            >
              {category.label}
            </button>
          ))}
        </div>
      }
      search={search}
      footer={
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm text-muted-foreground">{selectedMoodIds.length} selected</div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                onChange({
                  primaryMoodTag: null,
                  moodModifiers: [],
                  moodIntensity: null,
                })
              }
              disabled={!value.primaryMoodTag && value.moodModifiers.length === 0 && value.moodIntensity === null}
            >
              Clear
            </Button>
            <Button onClick={onClose} size="sm">
              Done
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="sticky top-0 z-20 -mx-4 space-y-2 border-b border-white/10 bg-black/95 px-4 pb-2 pt-2 backdrop-blur sm:-mx-6 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Primary emotion</div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              {selectedMoodIds.length} selected
            </div>
          </div>
          {value.primaryMoodTag ? (
            <button
              type="button"
              onClick={() => setPrimary(null)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[hsl(var(--magenta))/0.5] bg-[hsl(var(--magenta))/0.15] px-2.5 py-1 text-xs text-foreground"
            >
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[hsl(var(--magenta))/0.3] text-[10px] font-semibold">
                1
              </span>
              <span>{moodNameById.get(value.primaryMoodTag) ?? value.primaryMoodTag}</span>
              <X className="h-3 w-3 text-muted-foreground" />
            </button>
          ) : null}

          <div className="space-y-1.5">
            <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Selected</div>
            {selectedMoodIds.length === 0 ? (
              <div className="text-xs text-muted-foreground">None</div>
            ) : (
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {selectedMoodIds.map((moodId) => {
                  const isPrimary = value.primaryMoodTag === moodId
                  const name = moodNameById.get(moodId) ?? moodId
                  return (
                    <div
                      key={moodId}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs",
                        isPrimary
                          ? "border-[hsl(var(--magenta))/0.5] bg-[hsl(var(--magenta))/0.15] text-foreground"
                          : "border-white/15 bg-black/70 text-foreground"
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setPrimary(moodId)}
                        className="inline-flex items-center gap-1"
                      >
                        {isPrimary ? (
                          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[hsl(var(--magenta))/0.3] text-[10px] font-semibold">
                            1
                          </span>
                        ) : (
                          <Star className="h-3 w-3 text-muted-foreground" />
                        )}
                        <span>{name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeMood(moodId)}
                        className="rounded-full p-0.5 text-muted-foreground hover:text-foreground"
                        aria-label="Remove emotion"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-black/60 p-2.5">
          <div className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Intensity</div>
          <div className="mt-2 flex items-center gap-2">
            {[1, 2, 3, 4, 5].map((valuePoint) => {
              const selected = value.moodIntensity === valuePoint
              return (
                <button
                  key={valuePoint}
                  type="button"
                  onClick={() => setIntensity(valuePoint)}
                  className={cn(
                    "h-9 w-9 rounded-full border text-sm font-semibold transition",
                    selected
                      ? "border-[hsl(var(--magenta))] bg-[hsl(var(--magenta))/0.2] text-foreground"
                      : "border-white/10 bg-black/60 text-muted-foreground hover:border-white/20"
                  )}
                >
                  {valuePoint}
                </button>
              )
            })}
          </div>
        </div>

        {filteredMoods.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/10 px-4 py-6 text-center text-sm text-muted-foreground">
            No emotions match this search.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredMoods.map((mood) => {
              const isSelected = selectedMoodIds.includes(mood.id)
              const isPrimary = value.primaryMoodTag === mood.id
              return (
                <button
                  key={mood.id}
                  type="button"
                  onClick={() => toggleMoodSelection(mood.id)}
                  className={cn(
                    "w-full rounded-xl border px-3 py-2.5 text-left transition",
                    isSelected
                      ? "border-primary/50 bg-primary/10"
                      : "border-white/10 bg-black/70"
                  )}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/5 text-muted-foreground">
                        <Sparkles className="h-3.5 w-3.5" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground">{mood.name}</p>
                        <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                          {mood.category}
                        </p>
                      </div>
                    </div>
                    {isPrimary ? (
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[hsl(var(--magenta))/0.2] text-xs font-semibold text-foreground">
                        1
                      </span>
                    ) : isSelected ? (
                      <Check className="h-4 w-4 text-emerald-400" />
                    ) : null}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </SelectorShell>
  )
}
