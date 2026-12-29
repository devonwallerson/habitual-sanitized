"use client"

import { useMemo, useState } from "react"
import { Check, X } from "lucide-react"
import PlaceAiAssistant from "@/components/places/place-ai-assistant"
import { StarRating } from "@/components/star-rating"
import { AiBlurb } from "@/components/ui/ai-blurb"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  PLACE_AI_SCORE_FIELDS,
  type PlaceAiCurrentValues,
  type PlaceAiDraftInput,
  type PlaceAiScoreKey,
  type PlaceAiSuggestionResult,
} from "@/lib/place-ai"
import { cn } from "@/lib/utils"

export const LIVABILITY_GRADES = ["A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "F"] as const

type ReviewKey = PlaceAiScoreKey | "livabilityGrade"

type PlaceScoreEditorProps = {
  draft: PlaceAiDraftInput
  values: PlaceAiCurrentValues
  onChange: (patch: Partial<PlaceAiCurrentValues>) => void
  livabilityLabel?: string
  className?: string
  gridClassName?: string
}

const SUGGESTION_BUTTON_CLASS =
  "inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/35 text-white/62 transition hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-black"

const SCORE_CARD_CLASS = "flex min-h-[176px] min-w-0 flex-col overflow-hidden rounded-[20px] border border-white/10 bg-white/[0.03] p-3"

const hasVisibleLivabilitySuggestion = (
  result: PlaceAiSuggestionResult | null,
  values: PlaceAiCurrentValues,
  dismissedKeys: ReviewKey[]
) => Boolean(result?.livabilityGrade && result.livabilityGrade !== values.livabilityGrade && !dismissedKeys.includes("livabilityGrade"))

const hasVisibleScoreSuggestion = (
  key: PlaceAiScoreKey,
  result: PlaceAiSuggestionResult | null,
  values: PlaceAiCurrentValues,
  dismissedKeys: ReviewKey[]
) => {
  const suggested = result?.scores[key] ?? null
  return suggested !== null && suggested !== values[key] && !dismissedKeys.includes(key)
}

export default function PlaceScoreEditor({
  draft,
  values,
  onChange,
  livabilityLabel = "Livability",
  className,
  gridClassName,
}: PlaceScoreEditorProps) {
  const [result, setResult] = useState<PlaceAiSuggestionResult | null>(null)
  const [dismissedKeys, setDismissedKeys] = useState<ReviewKey[]>([])

  const visibleCount = useMemo(() => {
    const livabilityCount = hasVisibleLivabilitySuggestion(result, values, dismissedKeys) ? 1 : 0
    const scoreCount = PLACE_AI_SCORE_FIELDS.filter((field) => hasVisibleScoreSuggestion(field.key, result, values, dismissedKeys)).length
    return livabilityCount + scoreCount
  }, [dismissedKeys, result, values])

  const dismiss = (key: ReviewKey) => {
    setDismissedKeys((current) => (current.includes(key) ? current : [...current, key]))
  }

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="min-h-[1.25rem] text-xs text-white/44">
          {result ? (visibleCount > 0 ? `${visibleCount} AI suggestion${visibleCount === 1 ? "" : "s"}` : "AI in sync") : null}
        </div>
        <PlaceAiAssistant
          draft={draft}
          result={result}
          onResultChange={(next) => {
            setResult(next)
            setDismissedKeys([])
          }}
        />
      </div>

      {result?.blurb ? <AiBlurb blurb={result.blurb} /> : null}

      <div className={cn("grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3", gridClassName)}>
        <div className={SCORE_CARD_CLASS}>
          <div className="text-[10px] uppercase tracking-[0.24em] text-white/40">{livabilityLabel}</div>
          <div className="mt-4">
            <Select value={values.livabilityGrade ?? "none"} onValueChange={(value) => onChange({ livabilityGrade: value === "none" ? null : value })}>
              <SelectTrigger className="h-11 rounded-[16px] border-white/10 bg-black/35 text-white">
                <SelectValue placeholder={`No ${livabilityLabel.toLowerCase()} grade`} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                {LIVABILITY_GRADES.map((grade) => (
                  <SelectItem key={grade} value={grade}>
                    {grade}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {hasVisibleLivabilitySuggestion(result, values, dismissedKeys) ? (
            <div className="mt-auto rounded-[16px] border border-emerald-400/15 bg-emerald-500/[0.06] p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="rounded-full border border-emerald-400/20 bg-emerald-500/10 px-2.5 py-1 text-[9px] uppercase tracking-[0.22em] text-emerald-200">
                  AI {result?.livabilityGrade}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className={SUGGESTION_BUTTON_CLASS}
                    aria-label={`Accept ${livabilityLabel.toLowerCase()} suggestion`}
                    onClick={() => {
                      onChange({ livabilityGrade: result?.livabilityGrade ?? null })
                      dismiss("livabilityGrade")
                    }}
                  >
                    <Check aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    className={SUGGESTION_BUTTON_CLASS}
                    aria-label={`Dismiss ${livabilityLabel.toLowerCase()} suggestion`}
                    onClick={() => dismiss("livabilityGrade")}
                  >
                    <X aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {PLACE_AI_SCORE_FIELDS.map((field) => {
          const showSuggestion = hasVisibleScoreSuggestion(field.key, result, values, dismissedKeys)
          const suggestedValue = result?.scores[field.key] ?? null

          return (
            <div key={field.key} className={SCORE_CARD_CLASS}>
              <div className="text-[10px] uppercase tracking-[0.24em] text-white/40">{field.label}</div>
              <div className="mt-4 min-w-0">
                <StarRating value={values[field.key]} onChange={(next) => onChange({ [field.key]: next } as Partial<PlaceAiCurrentValues>)} />
              </div>
              {showSuggestion ? (
                <div className="mt-auto rounded-[16px] border border-emerald-400/15 bg-emerald-500/[0.06] p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="rounded-full border border-emerald-400/20 bg-emerald-500/10 px-2.5 py-1 text-[9px] uppercase tracking-[0.22em] text-emerald-200">
                      AI
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className={SUGGESTION_BUTTON_CLASS}
                        aria-label={`Accept ${field.label.toLowerCase()} suggestion`}
                        onClick={() => {
                          onChange({ [field.key]: suggestedValue } as Partial<PlaceAiCurrentValues>)
                          dismiss(field.key)
                        }}
                      >
                        <Check aria-hidden="true" className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        className={SUGGESTION_BUTTON_CLASS}
                        aria-label={`Dismiss ${field.label.toLowerCase()} suggestion`}
                        onClick={() => dismiss(field.key)}
                      >
                        <X aria-hidden="true" className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-2 min-w-0 overflow-hidden">
                    <StarRating value={suggestedValue} readOnly size="xs" tone="emerald" />
                  </div>
                </div>
              ) : null}
            </div>
          )
        })}
      </div>
    </div>
  )
}
