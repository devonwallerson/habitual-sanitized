"use client"

import { useMemo, useState } from "react"
import { Check, Smile, Meh, Frown, Search } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useConfig } from "@/components/config-provider"
import { SelectorShell } from "@/components/selector-shell"

export interface Mood {
  id: string
  name: string
  category: "happy" | "neutral" | "bad"
}

const MOOD_CATEGORIES = [
  { id: "happy", label: "Happy Emotions", color: "bg-green-500/20 text-green-700 dark:text-green-400" },
  { id: "neutral", label: "Neutral Emotions", color: "bg-yellow-500/20 text-yellow-700 dark:text-yellow-400" },
  { id: "bad", label: "Bad Emotions", color: "bg-red-500/20 text-red-700 dark:text-red-400" },
] as const

interface MoodSelectorProps {
  selectedMoods: string[]
  onSelectionChange: (selected: string[]) => void
  onClose: () => void
  isOpen: boolean
}

export function MoodSelector({ selectedMoods, onSelectionChange, onClose, isOpen }: MoodSelectorProps) {
  const { moods } = useConfig()
  const [activeCategory, setActiveCategory] = useState<string>("happy")
  const [searchTerm, setSearchTerm] = useState("")

  const filteredMoods = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase()
    return moods
      .filter((mood) => mood.category === activeCategory)
      .filter((mood) => (normalizedSearch ? mood.name.toLowerCase().includes(normalizedSearch) : true))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [activeCategory, moods, searchTerm])

  const toggleMood = (moodId: string) => {
    if (selectedMoods.includes(moodId)) {
      onSelectionChange(selectedMoods.filter(id => id !== moodId))
    } else {
      onSelectionChange([...selectedMoods, moodId])
    }
  }

  const toolbar = (
    <div className="flex gap-2">
      {MOOD_CATEGORIES.map((category) => (
        <button
          key={category.id}
          onClick={() => setActiveCategory(category.id)}
          className={cn(
            "px-3 py-1.5 rounded-full text-sm font-medium transition-all duration-200 whitespace-nowrap",
            activeCategory === category.id
              ? `${category.color} border border-current`
              : "bg-black/60 text-muted-foreground hover:bg-black/70"
          )}
        >
          {category.label}
        </button>
      ))}
    </div>
  )

  const search = (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        placeholder="Search moods"
        className="pl-9 pr-8"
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
      title="Mood"
      subtitle="Select mood tags for today."
      toolbar={toolbar}
      search={search}
      footer={
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">{selectedMoods.length} selected</span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onSelectionChange([])}
              disabled={selectedMoods.length === 0}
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
      {filteredMoods.length === 0 ? (
        <div className="rounded-lg border border-dashed border-white/10 px-4 py-6 text-center text-sm text-muted-foreground">
          No moods match this search.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredMoods.map((mood) => {
            const isSelected = selectedMoods.includes(mood.id)
            const categoryTone =
              mood.category === "happy"
                ? "bg-emerald-500"
                : mood.category === "neutral"
                  ? "bg-amber-400"
                  : "bg-rose-500"
            const Icon = mood.category === "happy" ? Smile : mood.category === "neutral" ? Meh : Frown

            const rowClass = isSelected
              ? "border-primary/60 bg-primary/10 hover:border-primary/60 hover:bg-primary/10"
              : "border-white/10 bg-black/70 hover:border-white/20 hover:bg-black/80"

            return (
              <button
                key={mood.id}
                onClick={() => toggleMood(mood.id)}
                className={cn(
                  "w-full rounded-xl border px-4 py-3 text-left",
                  "flex items-center justify-between gap-4",
                  "transition",
                  rowClass
                )}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/5 text-muted-foreground">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-foreground">{mood.name}</p>
                    <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                      <span className={cn("h-2 w-2 rounded-full", categoryTone)} />
                      {MOOD_CATEGORIES.find((cat) => cat.id === mood.category)?.label ?? mood.category}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  {isSelected ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <Check className="h-3.5 w-3.5" />
                      Selected
                    </span>
                  ) : (
                    <span>Add</span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
      )}
    </SelectorShell>
  )
}
