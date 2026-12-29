"use client"

import { useMemo } from "react"
import { Sparkles } from "lucide-react"
import { useAppSettings } from "@/components/app-settings-provider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { normalizeCarsAiSettings } from "@/lib/ai-settings"
import { type CarAiDraftInput, type CarAiSuggestionResult } from "@/lib/car-ai"
import { cn } from "@/lib/utils"

type CarAiAssistantProps = {
  draft: CarAiDraftInput
  result: CarAiSuggestionResult | null
  visibleSuggestionCount: number
  isRunning: boolean
  error: string | null
  runNote: string
  onRunNoteChange: (value: string) => void
  onRun: () => void
  onAcceptAll: () => void
  onDismissAll: () => void
  className?: string
}

const CONFIDENCE_TONE = {
  high: "border-emerald-400/20 bg-emerald-500/10 text-emerald-100",
  medium: "border-amber-400/20 bg-amber-500/10 text-amber-100",
  low: "border-orange-400/20 bg-orange-500/10 text-orange-100",
} as const

const ASSISTANT_PANEL_CLASS = "rounded-[16px] border border-white/6 bg-[#0c0e10] p-4"
const ASSISTANT_CONTROL_CLASS = "border-white/8 bg-[#050607] text-white/72"
const ASSISTANT_INPUT_CLASS = "h-10 rounded-[12px] border-white/8 bg-[#050607] text-sm text-white placeholder:text-white/24"

export default function CarAiAssistant({
  draft,
  result,
  visibleSuggestionCount,
  isRunning,
  error,
  runNote,
  onRunNoteChange,
  onRun,
  onAcceptAll,
  onDismissAll,
  className,
}: CarAiAssistantProps) {
  const { settings } = useAppSettings()
  const aiSettings = useMemo(() => normalizeCarsAiSettings(settings.cars), [settings.cars])

  const hasRequiredFields = Boolean(draft.brandName.trim() && draft.model.trim() && draft.modelYearStart)
  const canRun = aiSettings.ai_enabled && hasRequiredFields
  const statusLabel = result ? (visibleSuggestionCount > 0 ? `${visibleSuggestionCount} suggestion${visibleSuggestionCount === 1 ? "" : "s"} ready` : "AI in sync") : "Specs + scores"
  const helperText = !aiSettings.ai_enabled
    ? "Enable Cars AI in settings."
    : !hasRequiredFields
      ? "Year, brand, and model required."
      : error
        ? error
        : null

  return (
    <div className={cn(ASSISTANT_PANEL_CLASS, className)}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-full border border-[hsl(var(--magenta))]/40 bg-white/5 px-2.5 py-1 text-[10px] uppercase tracking-[0.24em] text-[hsl(var(--magenta))]">
              Cars AI
            </div>
            {result ? (
              <div className={cn("rounded-full border px-2.5 py-1 text-[10px] uppercase tracking-[0.22em]", CONFIDENCE_TONE[result.confidence])}>
                {result.confidence}
              </div>
            ) : null}
            <div className="text-sm text-muted-foreground">{statusLabel}</div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {visibleSuggestionCount > 0 ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onDismissAll}
                  className={cn("rounded-full border text-white/58 hover:text-white", ASSISTANT_CONTROL_CLASS)}
                >
                  Dismiss
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onAcceptAll}
                  className="rounded-full bg-[hsl(var(--magenta))] text-black hover:bg-[hsl(var(--magenta))]/90"
                >
                  Apply all
                </Button>
              </>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onRun}
              disabled={!canRun || isRunning}
              className={cn(
                "rounded-full border px-3",
                !canRun || isRunning
                  ? cn("border text-white/30", ASSISTANT_CONTROL_CLASS)
                  : "border-[hsl(var(--magenta))] bg-[#050607] text-[hsl(var(--magenta))] hover:bg-[#0a0c0e]"
              )}
            >
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              {isRunning ? "Running" : result ? "Re-run" : "Run AI"}
            </Button>
          </div>
        </div>

        <Input
          value={runNote}
          onChange={(event) => onRunNoteChange(event.target.value)}
          placeholder="Focus note (optional)"
          className={ASSISTANT_INPUT_CLASS}
        />

        {helperText ? <div className={cn("text-xs", error ? "text-rose-200" : "text-muted-foreground")}>{helperText}</div> : null}
      </div>
    </div>
  )
}
