"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useAppSettings } from "@/components/app-settings-provider"
import {
  AI_REFERENCE_MODE_OPTIONS,
  normalizeCarsAiModelName,
  normalizeCarsAiSettings,
  normalizePlacesAiSettings,
  type AiReferenceMode,
} from "@/lib/ai-settings"
import type { AppKey } from "@/lib/app-settings"

type AiDomainSettingsCardProps = {
  appKey: Extract<AppKey, "places" | "cars">
  title: string
  description: string
}

type DraftState = {
  aiEnabled: boolean
  model: string
  basePrompt: string
  preferenceBrief: string
  referenceMode: AiReferenceMode
}

const FIELD_CLASS = "border-white/15 bg-black text-white placeholder:text-white/30"

const EMPTY_STATUS = { success: false, message: "" }

export default function AiDomainSettingsCard({ appKey, title, description }: AiDomainSettingsCardProps) {
  const { settings, updateSettings, resetSettings } = useAppSettings()
  const normalized = useMemo(
    () => (appKey === "places" ? normalizePlacesAiSettings(settings.places) : normalizeCarsAiSettings(settings.cars)),
    [appKey, settings.cars, settings.places]
  )
  const [draft, setDraft] = useState<DraftState>({
    aiEnabled: normalized.ai_enabled,
    model: normalized.ai_model,
    basePrompt: normalized.ai_base_prompt,
    preferenceBrief: normalized.ai_preference_brief,
    referenceMode: normalized.ai_reference_mode,
  })
  const [isSaving, setIsSaving] = useState(false)
  const [status, setStatus] = useState(EMPTY_STATUS)

  useEffect(() => {
    setDraft({
      aiEnabled: normalized.ai_enabled,
      model: normalized.ai_model,
      basePrompt: normalized.ai_base_prompt,
      preferenceBrief: normalized.ai_preference_brief,
      referenceMode: normalized.ai_reference_mode,
    })
  }, [normalized])

  const isDirty =
    draft.aiEnabled !== normalized.ai_enabled ||
    draft.model !== normalized.ai_model ||
    draft.basePrompt !== normalized.ai_base_prompt ||
    draft.preferenceBrief !== normalized.ai_preference_brief ||
    draft.referenceMode !== normalized.ai_reference_mode

  const handleSave = async () => {
    setIsSaving(true)
    setStatus(EMPTY_STATUS)
    try {
      await updateSettings(appKey, {
        ai_enabled: draft.aiEnabled,
        ai_model:
          appKey === "cars"
            ? normalizeCarsAiModelName(draft.model)
            : draft.model.trim() || normalized.ai_model,
        ai_base_prompt: draft.basePrompt.trim() || normalized.ai_base_prompt,
        ai_preference_brief: draft.preferenceBrief,
        ai_reference_mode: draft.referenceMode,
      })
      setStatus({ success: true, message: `${title} saved.` })
    } catch (error) {
      const message = error instanceof Error ? error.message : `Failed to save ${title}.`
      setStatus({ success: false, message })
    } finally {
      setIsSaving(false)
    }
  }

  const handleReset = async () => {
    setIsSaving(true)
    setStatus(EMPTY_STATUS)
    try {
      await resetSettings(appKey)
      setStatus({ success: true, message: `${title} reset.` })
    } catch (error) {
      const message = error instanceof Error ? error.message : `Failed to reset ${title}.`
      setStatus({ success: false, message })
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-black/40 px-4 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="text-sm font-medium text-white">{title}</div>
          <p className="max-w-3xl text-sm leading-6 text-white/58">{description}</p>
        </div>
        <div className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-[11px] uppercase tracking-[0.22em] text-white/48">
          {draft.aiEnabled ? "Enabled" : "Disabled"}
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[220px_220px_minmax(0,1fr)]">
        <div className="space-y-2">
          <Label>Assistant status</Label>
          <Button
            type="button"
            variant="outline"
            className="w-full justify-start border-white/15 bg-black text-white"
            onClick={() => setDraft((current) => ({ ...current, aiEnabled: !current.aiEnabled }))}
          >
            {draft.aiEnabled ? "Disable AI helper" : "Enable AI helper"}
          </Button>
        </div>
        <div className="space-y-2">
          <Label>Model</Label>
          <Input
            value={draft.model}
            onChange={(event) => setDraft((current) => ({ ...current, model: event.target.value }))}
            placeholder={appKey === "cars" ? "gpt-5-mini" : "gpt-5"}
            className={FIELD_CLASS}
          />
        </div>
        <div className="space-y-2">
          <Label>Reference mode</Label>
          <Select
            value={draft.referenceMode}
            onValueChange={(value) => setDraft((current) => ({ ...current, referenceMode: value as AiReferenceMode }))}
          >
            <SelectTrigger className={FIELD_CLASS}>
              <SelectValue placeholder="Select mode" />
            </SelectTrigger>
            <SelectContent>
              {AI_REFERENCE_MODE_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <Label>Preference brief</Label>
          <Textarea
            value={draft.preferenceBrief}
            onChange={(event) => setDraft((current) => ({ ...current, preferenceBrief: event.target.value }))}
            placeholder="Explain Personal taste in a compact, editorial way."
            className="min-h-[140px] border-white/15 bg-black text-white placeholder:text-white/30"
          />
        </div>
        <div className="space-y-2">
          <Label>Base prompt</Label>
          <Textarea
            value={draft.basePrompt}
            onChange={(event) => setDraft((current) => ({ ...current, basePrompt: event.target.value }))}
            placeholder="System prompt"
            className="min-h-[220px] border-white/15 bg-black text-white placeholder:text-white/30"
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-white/46">
          {appKey === "places" ? "Used by the small Places scoring helper." : "Used by the Cars AI review flow."}{" "}
          <Link href={appKey === "places" ? "/places" : "/cars"} className="text-[hsl(var(--magenta))]">
            Open {appKey}
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" onClick={() => void handleReset()} disabled={isSaving}>
            Reset
          </Button>
          <Button type="button" onClick={() => void handleSave()} disabled={isSaving || !isDirty}>
            {isSaving ? "Saving..." : "Save"}
          </Button>
        </div>
      </div>

      {status.message ? (
        <div className={`mt-3 text-xs ${status.success ? "text-emerald-400" : "text-destructive"}`}>{status.message}</div>
      ) : null}
    </div>
  )
}
