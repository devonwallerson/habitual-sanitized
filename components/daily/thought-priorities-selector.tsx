"use client"

import { useMemo, useState } from "react"
import { Brain, Check, Search, Star, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { SelectorShell } from "@/components/selector-shell"
import { useConfig } from "@/components/config-provider"
import { cn } from "@/lib/utils"

interface ThoughtPrioritiesSelectorProps {
  selectedThoughts: string[]
  thoughtPriorities: string[]
  onThoughtsChange: (next: string[]) => void
  onPrioritiesChange: (next: string[]) => void
  isOpen: boolean
  onClose: () => void
}

export function ThoughtPrioritiesSelector({
  selectedThoughts,
  thoughtPriorities,
  onThoughtsChange,
  onPrioritiesChange,
  isOpen,
  onClose,
}: ThoughtPrioritiesSelectorProps) {
  const { thoughts } = useConfig()
  const [searchTerm, setSearchTerm] = useState("")

  const filteredThoughts = useMemo(() => {
    const query = searchTerm.trim().toLowerCase()
    return thoughts
      .filter((thought) => (query ? thought.toLowerCase().includes(query) : true))
      .sort((a, b) => a.localeCompare(b))
  }, [searchTerm, thoughts])

  const toggleThought = (thought: string) => {
    if (selectedThoughts.includes(thought)) {
      onThoughtsChange(selectedThoughts.filter((item) => item !== thought))
      if (thoughtPriorities.includes(thought)) {
        onPrioritiesChange(thoughtPriorities.filter((item) => item !== thought))
      }
      return
    }
    onThoughtsChange([...selectedThoughts, thought])
  }

  const togglePriority = (thought: string) => {
    if (thoughtPriorities.includes(thought)) {
      onPrioritiesChange(thoughtPriorities.filter((item) => item !== thought))
      return
    }
    if (!selectedThoughts.includes(thought)) {
      onThoughtsChange([...selectedThoughts, thought])
    }
    if (thoughtPriorities.length >= 3) return
    onPrioritiesChange([...thoughtPriorities, thought])
  }

  const search = (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={searchTerm}
        onChange={(event) => setSearchTerm(event.target.value)}
        placeholder="Search thoughts"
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
      title="Thoughts"
      search={search}
      footer={
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm text-muted-foreground">
            {selectedThoughts.length} selected · {thoughtPriorities.length}/3 priorities
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                onThoughtsChange([])
                onPrioritiesChange([])
              }}
              disabled={selectedThoughts.length === 0 && thoughtPriorities.length === 0}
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
            <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Top priorities</div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              {thoughtPriorities.length}/3
            </div>
          </div>
          {thoughtPriorities.length === 0 ? (
            <div className="text-xs text-muted-foreground">None</div>
          ) : (
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {thoughtPriorities.map((thought, index) => (
                <button
                  key={thought}
                  type="button"
                  onClick={() => togglePriority(thought)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[hsl(var(--magenta))/0.5] bg-[hsl(var(--magenta))/0.15] px-2.5 py-1 text-xs text-foreground"
                >
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[hsl(var(--magenta))/0.3] text-[10px] font-semibold">
                    {index + 1}
                  </span>
                  <span>{thought}</span>
                  <X className="h-3 w-3 text-muted-foreground" />
                </button>
              ))}
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Selected</div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                {selectedThoughts.length}
              </div>
            </div>
            {selectedThoughts.length === 0 ? (
              <div className="text-xs text-muted-foreground">None yet.</div>
            ) : (
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {selectedThoughts.map((thought) => {
                  const priorityIndex = thoughtPriorities.indexOf(thought)
                  const isPriority = priorityIndex >= 0
                  const canPin = isPriority || thoughtPriorities.length < 3
                  return (
                    <button
                      key={thought}
                      type="button"
                      onClick={() => togglePriority(thought)}
                      disabled={!canPin}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition",
                        isPriority
                          ? "border-[hsl(var(--magenta))/0.5] bg-[hsl(var(--magenta))/0.15] text-foreground"
                          : "border-white/15 bg-black/70 text-foreground hover:border-white/25",
                        !canPin && "opacity-50 cursor-not-allowed"
                      )}
                    >
                      {isPriority ? (
                        <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[hsl(var(--magenta))/0.3] text-[10px] font-semibold">
                          {priorityIndex + 1}
                        </span>
                      ) : (
                        <Star className="h-3 w-3 text-muted-foreground" />
                      )}
                      <span>{thought}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {filteredThoughts.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/10 px-4 py-6 text-center text-sm text-muted-foreground">
            No thoughts match this search.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredThoughts.map((thought) => {
              const isSelected = selectedThoughts.includes(thought)
              const priorityIndex = thoughtPriorities.indexOf(thought)
              const isPriority = priorityIndex >= 0
              return (
                <button
                  key={thought}
                  type="button"
                  onClick={() => toggleThought(thought)}
                  className={cn(
                    "w-full rounded-xl border px-3 py-2.5 text-left transition",
                    isSelected || isPriority
                      ? "border-primary/50 bg-primary/10"
                      : "border-white/10 bg-black/70"
                  )}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/5 text-muted-foreground">
                        <Brain className="h-3.5 w-3.5" />
                      </div>
                      <p className="text-sm font-medium text-foreground">{thought}</p>
                    </div>
                    {isPriority ? (
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[hsl(var(--magenta))/0.2] text-xs font-semibold text-foreground">
                        {priorityIndex + 1}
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
