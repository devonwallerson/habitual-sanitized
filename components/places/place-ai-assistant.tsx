"use client"

import { useMemo, useState } from "react"
import { Sparkles } from "lucide-react"
import { generatePlaceAiSuggestions } from "@/app/actions/places-ai"
import { useAppSettings } from "@/components/app-settings-provider"
import { normalizePlacesAiSettings } from "@/lib/ai-settings"
import { type PlaceAiDraftInput, type PlaceAiSuggestionResult } from "@/lib/place-ai"
import { PLACE_PARENT_RULES } from "@/lib/places"
import { cn } from "@/lib/utils"

type PlaceAiAssistantProps = {
  draft: PlaceAiDraftInput
  result: PlaceAiSuggestionResult | null
  onResultChange: (result: PlaceAiSuggestionResult) => void
  className?: string
}

const CONFIDENCE_TONE = {
  high: "border-emerald-400/25 bg-emerald-500/12 text-emerald-200",
  medium: "border-amber-400/25 bg-amber-500/12 text-amber-100",
  low: "border-orange-400/25 bg-orange-500/12 text-orange-100",
} as const

export default function PlaceAiAssistant({ draft, result, onResultChange, className }: PlaceAiAssistantProps) {
  const { settings } = useAppSettings()
  const aiSettings = useMemo(() => normalizePlacesAiSettings(settings.places), [settings.places])
  const [error, setError] = useState<string | null>(null)
  const [isRunning, setIsRunning] = useState(false)

  const requiresParent = PLACE_PARENT_RULES[draft.placeType].length > 0
  const canRun = Boolean(draft.name.trim()) && (!requiresParent || draft.parentId !== null)

  const handleRun = async () => {
    if (!aiSettings.ai_enabled || !canRun) return
    setError(null)
    setIsRunning(true)
    try {
      const next = await generatePlaceAiSuggestions({ draft })
      onResultChange(next)
    } catch (runError) {
      const message = runError instanceof Error ? runError.message : "Failed to run Places AI."
      setError(message)
    } finally {
      setIsRunning(false)
    }
  }

  const helperText = !aiSettings.ai_enabled
    ? "Enable Places AI in settings."
    : !draft.name.trim()
      ? "Add a place name first."
      : !canRun
        ? "Set the parent place first."
        : error
          ? error
          : null

  return (
    <div className={cn("flex w-full flex-wrap items-center justify-start gap-2 sm:w-auto sm:justify-end", className)}>
      {result ? (
        <div
          className={cn(
            "rounded-full border px-2.5 py-1 text-[10px] uppercase tracking-[0.22em]",
            CONFIDENCE_TONE[result.confidence]
          )}
        >
          {result.confidence}
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => void handleRun()}
        disabled={!aiSettings.ai_enabled || !canRun || isRunning}
        className={cn(
          "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[10px] font-medium uppercase tracking-[0.24em] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-black",
          !aiSettings.ai_enabled || !canRun || isRunning
            ? "border-white/10 bg-black/25 text-white/35"
            : "border-white/14 bg-white/[0.06] text-white/78 hover:bg-white/[0.1]"
        )}
      >
        <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
        {isRunning ? "Running" : "AI"}
      </button>
      {helperText ? (
        <div
          className={cn("basis-full text-left text-[11px] text-white/42 sm:text-right", error ? "text-rose-200" : undefined)}
          aria-live={error ? "polite" : undefined}
        >
          {helperText}
        </div>
      ) : null}
    </div>
  )
}
