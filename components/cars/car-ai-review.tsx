"use client"

import { useEffect, useMemo, useState } from "react"
import { Check, Sparkles, X } from "lucide-react"
import { useAppSettings } from "@/components/app-settings-provider"
import { StarRating } from "@/components/star-rating"
import { normalizeCarsAiSettings } from "@/lib/ai-settings"
import { AiBlurb } from "@/components/ui/ai-blurb"
import { SelectorSheet } from "@/components/ui/selector-sheet"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  CAR_AI_FACT_FIELDS,
  CAR_AI_SCORE_FIELDS,
  type CarAiConfidence,
  type CarAiCurrentValues,
  type CarAiDraftInput,
  type CarAiFieldKey,
  type CarAiSuggestionResult,
} from "@/lib/car-ai"
import { cn } from "@/lib/utils"

type ReviewRow = {
  key: CarAiFieldKey
  label: string
  currentValue: CarAiCurrentValues[CarAiFieldKey]
  suggestedValue: CarAiCurrentValues[CarAiFieldKey]
  confidence: CarAiConfidence | null
}

type CarAiReviewProps = {
  mode: "desktop" | "sheet"
  isOpen?: boolean
  onClose?: () => void
  draft: CarAiDraftInput
  current: CarAiCurrentValues
  result: CarAiSuggestionResult | null
  isRunning: boolean
  error: string | null
  runNote: string
  onRunNoteChange: (value: string) => void
  onRun: () => void
  onApplyPatch: (patch: Partial<CarAiCurrentValues>) => void
}

const PANEL_CLASS = "rounded-[24px] border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.05),rgba(255,255,255,0.02))] backdrop-blur-sm"
const ROW_BUTTON_CLASS =
  "inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-black/40 text-white/68 transition hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-2 focus-visible:ring-offset-black"

const CONFIDENCE_TONE: Record<CarAiConfidence, string> = {
  high: "border-emerald-400/25 bg-emerald-500/12 text-emerald-200",
  medium: "border-amber-400/25 bg-amber-500/12 text-amber-100",
  low: "border-orange-400/25 bg-orange-500/12 text-orange-100",
}

const isEmptyValue = (value: unknown) => value == null || value === ""

const valuesEqual = (left: unknown, right: unknown) => {
  if (left == null && right == null) return true
  return left === right
}

const formatValue = (value: unknown, fallback = "Empty") => {
  if (value == null || value === "") return fallback
  if (typeof value === "boolean") return value ? "Yes" : "No"
  if (typeof value === "number") return Number.isInteger(value) ? String(value) : value.toFixed(1)
  return String(value)
}

function ConfidenceBadge({ confidence }: { confidence: CarAiConfidence }) {
  return (
    <div className={cn("rounded-full border px-2.5 py-1 text-[10px] uppercase tracking-[0.22em]", CONFIDENCE_TONE[confidence])}>
      {confidence}
    </div>
  )
}

function ReviewSection({
  title,
  rows,
  onAcceptRow,
  onRejectRow,
  onAcceptAll,
}: {
  title: string
  rows: ReviewRow[]
  onAcceptRow: (row: ReviewRow) => void
  onRejectRow: (row: ReviewRow) => void
  onAcceptAll?: () => void
}) {
  if (rows.length === 0) return null

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[11px] font-medium uppercase tracking-[0.24em] text-white/58">{title}</h3>
        {onAcceptAll ? (
          <button type="button" onClick={onAcceptAll} className="text-[11px] uppercase tracking-[0.22em] text-sky-200 transition hover:text-white">
            Accept all
          </button>
        ) : null}
      </div>
      <div className="space-y-2">
        {rows.map((row) => (
          <div key={row.key} className="rounded-[18px] border border-white/8 bg-black/30 p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-medium text-white">{row.label}</div>
                <div className="mt-1 grid grid-cols-2 gap-3 text-xs text-white/48">
                  <div className="min-w-0">
                    <div className="uppercase tracking-[0.18em] text-white/34">Current</div>
                    <div className="mt-1 truncate text-white/74">{formatValue(row.currentValue)}</div>
                  </div>
                  <div className="min-w-0">
                    <div className="uppercase tracking-[0.18em] text-white/34">AI</div>
                    <div className="mt-1 truncate text-white">{formatValue(row.suggestedValue)}</div>
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {row.confidence ? <ConfidenceBadge confidence={row.confidence} /> : null}
                <button type="button" className={ROW_BUTTON_CLASS} onClick={() => onAcceptRow(row)} aria-label={`Accept ${row.label}`}>
                  <Check className="h-3.5 w-3.5" />
                </button>
                <button type="button" className={ROW_BUTTON_CLASS} onClick={() => onRejectRow(row)} aria-label={`Reject ${row.label}`}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function ScoresSection({
  rows,
  onAcceptRow,
  onRejectRow,
  onAcceptAll,
}: {
  rows: ReviewRow[]
  onAcceptRow: (row: ReviewRow) => void
  onRejectRow: (row: ReviewRow) => void
  onAcceptAll: () => void
}) {
  if (rows.length === 0) return null

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[11px] font-medium uppercase tracking-[0.24em] text-white/58">Scores</h3>
        <button type="button" onClick={onAcceptAll} className="text-[11px] uppercase tracking-[0.22em] text-sky-200 transition hover:text-white">
          Accept all
        </button>
      </div>
      <div className="space-y-2">
        {rows.map((row) => (
          <div key={row.key} className="rounded-[18px] border border-white/8 bg-black/30 p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-medium text-white">{row.label}</div>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <div className="space-y-1">
                    <div className="text-[10px] uppercase tracking-[0.18em] text-white/34">Current</div>
                    <StarRating value={typeof row.currentValue === "number" ? row.currentValue : null} readOnly size="xs" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-[10px] uppercase tracking-[0.18em] text-white/34">AI</div>
                    <StarRating value={typeof row.suggestedValue === "number" ? row.suggestedValue : null} readOnly size="xs" tone="emerald" />
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {row.confidence ? <ConfidenceBadge confidence={row.confidence} /> : null}
                <button type="button" className={ROW_BUTTON_CLASS} onClick={() => onAcceptRow(row)} aria-label={`Accept ${row.label}`}>
                  <Check className="h-3.5 w-3.5" />
                </button>
                <button type="button" className={ROW_BUTTON_CLASS} onClick={() => onRejectRow(row)} aria-label={`Reject ${row.label}`}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function CarAiReviewContent({
  draft,
  current,
  result,
  isRunning,
  error,
  runNote,
  onRunNoteChange,
  onRun,
  onApplyPatch,
}: Omit<CarAiReviewProps, "mode" | "isOpen" | "onClose">) {
  const { settings } = useAppSettings()
  const aiSettings = useMemo(() => normalizeCarsAiSettings(settings.cars), [settings.cars])
  const [dismissedKeys, setDismissedKeys] = useState<CarAiFieldKey[]>([])

  useEffect(() => {
    setDismissedKeys([])
  }, [result])

  const hasRequiredFields = Boolean(draft.brandName.trim() && draft.model.trim() && draft.modelYearStart)
  const canRun = aiSettings.ai_enabled && hasRequiredFields

  const factRows = useMemo(() => {
    return CAR_AI_FACT_FIELDS.map((field) => {
      const currentValue = current[field.key]
      const suggestedValue = result?.facts[field.key] ?? null
      return {
        key: field.key,
        label: field.label,
        currentValue,
        suggestedValue,
        confidence: result?.fieldConfidences[field.key] ?? null,
      } satisfies ReviewRow
    }).filter((row) => row.suggestedValue !== null)
  }, [current, result])

  const scoreRows = useMemo(() => {
    return CAR_AI_SCORE_FIELDS.map((field) => {
      const currentValue = current[field.key]
      const suggestedValue = result?.scores[field.key] ?? null
      return {
        key: field.key,
        label: field.label,
        currentValue,
        suggestedValue,
        confidence: result?.fieldConfidences[field.key] ?? null,
      } satisfies ReviewRow
    }).filter((row) => row.suggestedValue !== null && !valuesEqual(row.currentValue, row.suggestedValue) && !dismissedKeys.includes(row.key))
  }, [current, dismissedKeys, result])

  const missingRows = useMemo(
    () => factRows.filter((row) => isEmptyValue(row.currentValue) && !dismissedKeys.includes(row.key)),
    [dismissedKeys, factRows]
  )
  const changedRows = useMemo(
    () =>
      factRows.filter(
        (row) => !isEmptyValue(row.currentValue) && !valuesEqual(row.currentValue, row.suggestedValue) && !dismissedKeys.includes(row.key)
      ),
    [dismissedKeys, factRows]
  )
  const matchRows = useMemo(
    () => factRows.filter((row) => !isEmptyValue(row.currentValue) && valuesEqual(row.currentValue, row.suggestedValue)),
    [factRows]
  )

  const acceptRow = (row: ReviewRow) => {
    onApplyPatch({ [row.key]: row.suggestedValue } as Partial<CarAiCurrentValues>)
    setDismissedKeys((currentKeys) => (currentKeys.includes(row.key) ? currentKeys : [...currentKeys, row.key]))
  }

  const rejectRow = (row: ReviewRow) => {
    setDismissedKeys((currentKeys) => (currentKeys.includes(row.key) ? currentKeys : [...currentKeys, row.key]))
  }

  const acceptRows = (rows: ReviewRow[]) => {
    if (rows.length === 0) return
    onApplyPatch(
      Object.fromEntries(rows.map((row) => [row.key, row.suggestedValue])) as Partial<CarAiCurrentValues>
    )
    setDismissedKeys((currentKeys) => [...new Set([...currentKeys, ...rows.map((row) => row.key)])])
  }

  const rejectAllVisible = () => {
    const visibleKeys = [...missingRows, ...changedRows, ...scoreRows].map((row) => row.key)
    setDismissedKeys((currentKeys) => [...new Set([...currentKeys, ...visibleKeys])])
  }

  const helperText = !aiSettings.ai_enabled
    ? "Enable Cars AI in settings."
    : !hasRequiredFields
      ? "Year, brand, and model required."
    : error
      ? error
      : null

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[10px] uppercase tracking-[0.22em] text-white/52">
              {draft.modelYearStart ?? "Year"}
            </div>
            <div className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[10px] uppercase tracking-[0.22em] text-white/52">
              {draft.brandName || "Brand"}
            </div>
            <div className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[10px] uppercase tracking-[0.22em] text-white/52">
              {draft.model || "Model"}
            </div>
            {draft.trim ? (
              <div className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[10px] uppercase tracking-[0.22em] text-white/52">
                {draft.trim}
              </div>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            {result ? <ConfidenceBadge confidence={result.confidence} /> : null}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onRun}
              disabled={!canRun || isRunning}
              className={cn(
                "rounded-full border px-3 text-[10px] uppercase tracking-[0.24em]",
                !canRun || isRunning ? "border-white/10 bg-black/25 text-white/34" : "border-white/12 bg-white/[0.05] text-white"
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
          placeholder="Optional focus note"
          className="h-10 rounded-xl border-white/10 bg-black/35 text-sm text-white placeholder:text-white/28"
        />
        {helperText ? <div className={cn("text-xs", error ? "text-rose-200" : "text-white/40")}>{helperText}</div> : null}
      </div>

      {result?.blurb ? <AiBlurb blurb={result.blurb} /> : null}

      {!result ? (
        <div className="rounded-[18px] border border-dashed border-white/10 bg-black/20 px-4 py-6 text-sm text-white/38">
          Run AI to review specs and scores.
        </div>
      ) : (
        <>
          <ReviewSection title="Missing fields" rows={missingRows} onAcceptRow={acceptRow} onRejectRow={rejectRow} onAcceptAll={() => acceptRows(missingRows)} />
          <ReviewSection title="Suggested changes" rows={changedRows} onAcceptRow={acceptRow} onRejectRow={rejectRow} onAcceptAll={() => acceptRows(changedRows)} />
          <ScoresSection rows={scoreRows} onAcceptRow={acceptRow} onRejectRow={rejectRow} onAcceptAll={() => acceptRows(scoreRows)} />
          {matchRows.length > 0 ? (
            <details className="rounded-[18px] border border-white/8 bg-black/20 p-3">
              <summary className="cursor-pointer text-[11px] uppercase tracking-[0.22em] text-white/46">
                Matches ({matchRows.length})
              </summary>
              <div className="mt-3 space-y-2">
                {matchRows.map((row) => (
                  <div key={row.key} className="flex items-center justify-between gap-3 rounded-[14px] border border-white/6 bg-black/20 px-3 py-2">
                    <div className="text-sm text-white/76">{row.label}</div>
                    <div className="text-xs text-white/44">{formatValue(row.suggestedValue)}</div>
                  </div>
                ))}
              </div>
            </details>
          ) : null}
          {(missingRows.length > 0 || changedRows.length > 0 || scoreRows.length > 0) ? (
            <div className="flex justify-end">
              <button type="button" onClick={rejectAllVisible} className="text-[11px] uppercase tracking-[0.22em] text-white/46 transition hover:text-white">
                Reject all
              </button>
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}

export default function CarAiReview(props: CarAiReviewProps) {
  const content = (
    <CarAiReviewContent
      draft={props.draft}
      current={props.current}
      result={props.result}
      isRunning={props.isRunning}
      error={props.error}
      runNote={props.runNote}
      onRunNoteChange={props.onRunNoteChange}
      onRun={props.onRun}
      onApplyPatch={props.onApplyPatch}
    />
  )

  if (props.mode === "sheet") {
    return (
      <SelectorSheet isOpen={Boolean(props.isOpen)} onClose={props.onClose ?? (() => undefined)} title="Cars AI" footer={null}>
        {content}
      </SelectorSheet>
    )
  }

  return (
    <div className={cn(PANEL_CLASS, "p-4")}>
      {content}
    </div>
  )
}
