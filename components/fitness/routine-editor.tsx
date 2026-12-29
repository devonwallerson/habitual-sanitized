"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react"
import { ArrowDown, ArrowUp, Check, CopyPlus, Download, MoreHorizontal, Plus, Save, Trash2, Upload, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SelectorSheet } from "@/components/ui/selector-sheet"
import { SectionCard } from "@/components/ui/section-card"
import { StickyActionBar } from "@/components/ui/sticky-action-bar"
import {
  activateFitnessRoutine,
  cloneFitnessRoutineToNewDraft,
  createFitnessDayExercise,
  createFitnessRoutineDay,
  deleteFitnessDayExercise,
  deleteFitnessRoutineDay,
  exportFitnessRoutineDefinition,
  getFitnessRoutineEditorBundle,
  importFitnessRoutineDefinition,
  reorderFitnessDayExercises,
  reorderFitnessRoutineDays,
  updateActiveRecoveryTypes,
  updateFitnessDayExercise,
  updateFitnessRoutineDay,
  type ActiveRecoveryVariant,
  type FitnessDayExerciseRow,
  type FitnessDayType,
  type FitnessMeasurementProfileRow,
  type FitnessRoutineDayRow,
  type FitnessRoutineEditorBundle,
} from "@/app/actions/fitness-routines"
import { cn } from "@/lib/utils"

const DAY_TYPE_OPTIONS: Array<{ value: FitnessDayType; label: string; tone: string }> = [
  { value: "training", label: "Training", tone: "border-violet-400/35 bg-violet-500/15 text-violet-200" },
  {
    value: "active_recovery",
    label: "Active recovery",
    tone: "border-emerald-400/35 bg-emerald-500/15 text-emerald-200",
  },
  { value: "full_rest", label: "Full rest", tone: "border-cyan-400/35 bg-cyan-500/15 text-cyan-200" },
  { value: "spa_recovery", label: "Spa recovery", tone: "border-amber-400/35 bg-amber-500/15 text-amber-200" },
  { value: "legacy_tag", label: "Legacy tag", tone: "border-white/20 bg-white/10 text-zinc-200" },
]

type DayDraft = {
  name: string
  dayKey: string
  dayType: FitnessDayType
  goal: string
  feel: string
  timeLabel: string
  isEnabled: boolean
}

type ExerciseDraft = {
  exerciseName: string
  exerciseKey: string
  measurementProfileId: string
  isOptional: boolean
  prescription: string
  notes: string
  baseLoadLbs: string
}

const EMPTY_DAY_DRAFT: DayDraft = {
  name: "",
  dayKey: "",
  dayType: "training",
  goal: "",
  feel: "",
  timeLabel: "",
  isEnabled: true,
}

const EMPTY_EXERCISE_DRAFT: ExerciseDraft = {
  exerciseName: "",
  exerciseKey: "",
  measurementProfileId: "",
  isOptional: false,
  prescription: "",
  notes: "",
  baseLoadLbs: "",
}

const toDayDraft = (day: FitnessRoutineDayRow): DayDraft => ({
  name: day.name,
  dayKey: day.day_key,
  dayType: day.day_type,
  goal: day.goal ?? "",
  feel: day.feel ?? "",
  timeLabel: day.time_label ?? "",
  isEnabled: day.is_enabled,
})

const toExerciseDraft = (exercise: FitnessDayExerciseRow): ExerciseDraft => ({
  exerciseName: exercise.exercise_name,
  exerciseKey: exercise.exercise_key,
  measurementProfileId: exercise.measurement_profile_id ?? "",
  isOptional: exercise.is_optional,
  prescription: exercise.prescription ?? "",
  notes: exercise.notes ?? "",
  baseLoadLbs: exercise.config?.baseLoadLbs != null ? String(exercise.config.baseLoadLbs) : "",
})

const dayDraftMatches = (draft: DayDraft, day: FitnessRoutineDayRow) =>
  draft.name.trim() === day.name &&
  draft.dayKey.trim() === day.day_key &&
  draft.dayType === day.day_type &&
  (draft.goal.trim() || "") === (day.goal ?? "") &&
  (draft.feel.trim() || "") === (day.feel ?? "") &&
  (draft.timeLabel.trim() || "") === (day.time_label ?? "") &&
  draft.isEnabled === day.is_enabled

const exerciseDraftMatches = (draft: ExerciseDraft, exercise: FitnessDayExerciseRow) => {
  const parsedBase = parseFloat(draft.baseLoadLbs)
  const draftBase = Number.isFinite(parsedBase) && parsedBase > 0 ? parsedBase : null
  const savedBase = (exercise.config?.baseLoadLbs as number | null | undefined) ?? null
  return (
    draft.exerciseName.trim() === exercise.exercise_name &&
    draft.exerciseKey.trim() === exercise.exercise_key &&
    (draft.measurementProfileId || null) === (exercise.measurement_profile_id ?? null) &&
    draft.isOptional === exercise.is_optional &&
    (draft.prescription.trim() || "") === (exercise.prescription ?? "") &&
    (draft.notes.trim() || "") === (exercise.notes ?? "") &&
    draftBase === savedBase
  )
}

const readRecoveryVariants = (bundle: FitnessRoutineEditorBundle | null): ActiveRecoveryVariant[] => {
  if (!bundle) return []
  const recoveryDay =
    bundle.days.find((entry) => entry.day.day_type === "active_recovery") ??
    bundle.days.find((entry) => entry.day.day_key === "active_recovery") ??
    null
  if (!recoveryDay) return []

  const recoveryExercise =
    recoveryDay.exercises.find((exercise) => exercise.exercise_key === "active_recovery") ??
    recoveryDay.exercises[0] ??
    null
  if (!recoveryExercise) return []

  const raw = Array.isArray(recoveryExercise.config?.variantOptions)
    ? recoveryExercise.config.variantOptions
    : []

  return raw
    .map((item) => {
      if (!item || typeof item !== "object") return null
      const row = item as { value?: unknown; label?: unknown; inputType?: unknown }
      const value = typeof row.value === "string" ? row.value : ""
      const label = typeof row.label === "string" ? row.label : ""
      if (!value || !label) return null
      return {
        value,
        label,
        inputType: row.inputType === "distance" ? "distance" : "duration",
      }
    })
    .filter((item): item is ActiveRecoveryVariant => Boolean(item))
}

const getDayTypeTone = (type: FitnessDayType) =>
  DAY_TYPE_OPTIONS.find((option) => option.value === type)?.tone ?? "border-white/20 bg-white/10 text-zinc-200"

export function RoutineEditor({ initialRoutineId }: { initialRoutineId?: string }) {
  const [bundle, setBundle] = useState<FitnessRoutineEditorBundle | null>(null)
  const [selectedRoutineId, setSelectedRoutineId] = useState<string | null>(initialRoutineId ?? null)
  const [selectedDayId, setSelectedDayId] = useState<string | null>(null)
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null)
  const [isAddDayOpen, setIsAddDayOpen] = useState(false)
  const [isAddExerciseOpen, setIsAddExerciseOpen] = useState(false)
  const [isDayEditorOpen, setIsDayEditorOpen] = useState(false)
  const [isExerciseEditorOpen, setIsExerciseEditorOpen] = useState(false)

  const [dayDraft, setDayDraft] = useState<DayDraft>(EMPTY_DAY_DRAFT)
  const [exerciseDraft, setExerciseDraft] = useState<ExerciseDraft>(EMPTY_EXERCISE_DRAFT)

  const [newDayName, setNewDayName] = useState("")
  const [newDayType, setNewDayType] = useState<FitnessDayType>("training")
  const [newExerciseDraft, setNewExerciseDraft] = useState<ExerciseDraft>(EMPTY_EXERCISE_DRAFT)

  const [recoveryVariants, setRecoveryVariants] = useState<ActiveRecoveryVariant[]>([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<{ success: boolean; message: string } | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [isOptionsOpen, setIsOptionsOpen] = useState(false)
  const importFileRef = useRef<HTMLInputElement | null>(null)

  const loadBundle = useCallback(async (routineId?: string | null) => {
    setLoading(true)
    try {
      const next = await getFitnessRoutineEditorBundle(routineId ?? undefined)
      setBundle(next)
      setError(null)
      if (next) {
        setSelectedRoutineId(next.routine.id)
      }
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : "Failed to load routine editor."
      setError(message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadBundle(selectedRoutineId)
  }, [loadBundle, selectedRoutineId])

  useEffect(() => {
    if (!bundle) {
      setSelectedDayId(null)
      return
    }
    if (!selectedDayId || !bundle.days.some((entry) => entry.day.id === selectedDayId)) {
      setSelectedDayId(bundle.days[0]?.day.id ?? null)
    }
  }, [bundle, selectedDayId])

  const selectedDayEntry = useMemo(
    () => bundle?.days.find((entry) => entry.day.id === selectedDayId) ?? null,
    [bundle, selectedDayId]
  )

  useEffect(() => {
    if (!selectedDayEntry) {
      setDayDraft(EMPTY_DAY_DRAFT)
      setSelectedExerciseId(null)
      setIsDayEditorOpen(false)
      setIsExerciseEditorOpen(false)
      return
    }
    setDayDraft(toDayDraft(selectedDayEntry.day))
    if (!selectedExerciseId || !selectedDayEntry.exercises.some((exercise) => exercise.id === selectedExerciseId)) {
      setSelectedExerciseId(selectedDayEntry.exercises[0]?.id ?? null)
    }
    setNewExerciseDraft(EMPTY_EXERCISE_DRAFT)
    setIsAddExerciseOpen(false)
  }, [selectedDayEntry, selectedExerciseId])

  const selectedExercise = useMemo(
    () => selectedDayEntry?.exercises.find((exercise) => exercise.id === selectedExerciseId) ?? null,
    [selectedDayEntry, selectedExerciseId]
  )

  useEffect(() => {
    if (!selectedExercise) {
      setExerciseDraft(EMPTY_EXERCISE_DRAFT)
      return
    }
    setExerciseDraft(toExerciseDraft(selectedExercise))
  }, [selectedExercise])

  useEffect(() => {
    setRecoveryVariants(readRecoveryVariants(bundle))
  }, [bundle])

  const measurementProfiles = useMemo(
    () => bundle?.measurementProfiles ?? ([] as FitnessMeasurementProfileRow[]),
    [bundle]
  )

  const availableRoutines = useMemo(() => bundle?.availableRoutines ?? [], [bundle])

  const activeVersion = useMemo(
    () => bundle?.versions.find((version) => version.status === "active") ?? null,
    [bundle]
  )

  const hasDayChanges = selectedDayEntry ? !dayDraftMatches(dayDraft, selectedDayEntry.day) : false
  const hasExerciseChanges = selectedExercise ? !exerciseDraftMatches(exerciseDraft, selectedExercise) : false

  const execute = async (key: string, callback: () => Promise<void>) => {
    setBusyKey(key)
    setStatus(null)
    try {
      await callback()
    } catch (actionError) {
      const message = actionError instanceof Error ? actionError.message : "Request failed."
      setStatus({ success: false, message })
    } finally {
      setBusyKey(null)
    }
  }

  const refresh = async () => {
    if (!bundle) return
    await loadBundle(bundle.routine.id)
  }

  const handleCreateDay = () => {
    if (!bundle) return
    void execute("create-day", async () => {
      const result = await createFitnessRoutineDay({
        routineId: bundle.routine.id,
        name: newDayName,
        dayType: newDayType,
      })
      await refresh()
      if (result.day?.id) {
        setSelectedDayId(result.day.id)
      }
      setNewDayName("")
      setIsAddDayOpen(false)
      setStatus({ success: true, message: "Day added." })
    })
  }

  const handleSaveDay = () => {
    if (!bundle || !selectedDayEntry) return
    void execute(`save-day-${selectedDayEntry.day.id}`, async () => {
      await updateFitnessRoutineDay({
        routineId: bundle.routine.id,
        dayId: selectedDayEntry.day.id,
        name: dayDraft.name,
        dayKey: dayDraft.dayKey,
        dayType: dayDraft.dayType,
        goal: dayDraft.goal,
        feel: dayDraft.feel,
        timeLabel: dayDraft.timeLabel,
        isEnabled: dayDraft.isEnabled,
      })
      await refresh()
      setIsDayEditorOpen(false)
      setStatus({ success: true, message: "Day saved." })
    })
  }

  const handleDeleteDay = () => {
    if (!bundle || !selectedDayEntry) return
    if (!window.confirm("Delete this day and its exercises?")) return

    void execute(`delete-day-${selectedDayEntry.day.id}`, async () => {
      await deleteFitnessRoutineDay({
        routineId: bundle.routine.id,
        dayId: selectedDayEntry.day.id,
      })
      await refresh()
      setIsDayEditorOpen(false)
      setStatus({ success: true, message: "Day deleted." })
    })
  }

  const moveDay = (dayId: string, direction: "up" | "down") => {
    if (!bundle) return
    const ordered = bundle.days.map((entry) => entry.day.id)
    const index = ordered.indexOf(dayId)
    if (index < 0) return
    const nextIndex = direction === "up" ? index - 1 : index + 1
    if (nextIndex < 0 || nextIndex >= ordered.length) return
    const nextOrdered = [...ordered]
    ;[nextOrdered[index], nextOrdered[nextIndex]] = [nextOrdered[nextIndex], nextOrdered[index]]

    void execute(`move-day-${dayId}`, async () => {
      await reorderFitnessRoutineDays({ routineId: bundle.routine.id, orderedDayIds: nextOrdered })
      await refresh()
    })
  }

  const handleCreateExercise = () => {
    if (!bundle || !selectedDayEntry) return
    void execute(`create-exercise-${selectedDayEntry.day.id}`, async () => {
      const result = await createFitnessDayExercise({
        routineId: bundle.routine.id,
        dayId: selectedDayEntry.day.id,
        exerciseName: newExerciseDraft.exerciseName,
        exerciseKey: newExerciseDraft.exerciseKey,
        measurementProfileId: newExerciseDraft.measurementProfileId || null,
        isOptional: newExerciseDraft.isOptional,
        prescription: newExerciseDraft.prescription,
        notes: newExerciseDraft.notes,
      })
      await refresh()
      if (result.exercise?.id) {
        setSelectedExerciseId(result.exercise.id)
        setIsExerciseEditorOpen(true)
      }
      setNewExerciseDraft(EMPTY_EXERCISE_DRAFT)
      setIsAddExerciseOpen(false)
      setStatus({ success: true, message: "Exercise added." })
    })
  }

  const handleSaveExercise = () => {
    if (!bundle || !selectedExercise) return
    void execute(`save-exercise-${selectedExercise.id}`, async () => {
      const parsedBase = parseFloat(exerciseDraft.baseLoadLbs)
      const baseLoadLbs = Number.isFinite(parsedBase) && parsedBase > 0 ? parsedBase : null
      await updateFitnessDayExercise({
        routineId: bundle.routine.id,
        exerciseId: selectedExercise.id,
        exerciseName: exerciseDraft.exerciseName,
        exerciseKey: exerciseDraft.exerciseKey,
        measurementProfileId: exerciseDraft.measurementProfileId || null,
        isOptional: exerciseDraft.isOptional,
        prescription: exerciseDraft.prescription,
        notes: exerciseDraft.notes,
        config: { ...selectedExercise.config, baseLoadLbs },
      })
      await refresh()
      setIsExerciseEditorOpen(false)
      setStatus({ success: true, message: "Exercise saved." })
    })
  }

  const handleDeleteExercise = () => {
    if (!bundle || !selectedExercise) return
    if (!window.confirm("Delete this exercise?")) return

    void execute(`delete-exercise-${selectedExercise.id}`, async () => {
      await deleteFitnessDayExercise({
        routineId: bundle.routine.id,
        exerciseId: selectedExercise.id,
      })
      await refresh()
      setIsExerciseEditorOpen(false)
      setStatus({ success: true, message: "Exercise deleted." })
    })
  }

  const moveExercise = (exerciseId: string, direction: "up" | "down") => {
    if (!bundle || !selectedDayEntry) return
    const ordered = selectedDayEntry.exercises.map((exercise) => exercise.id)
    const index = ordered.indexOf(exerciseId)
    if (index < 0) return
    const nextIndex = direction === "up" ? index - 1 : index + 1
    if (nextIndex < 0 || nextIndex >= ordered.length) return
    const nextOrdered = [...ordered]
    ;[nextOrdered[index], nextOrdered[nextIndex]] = [nextOrdered[nextIndex], nextOrdered[index]]

    void execute(`move-exercise-${exerciseId}`, async () => {
      await reorderFitnessDayExercises({
        routineId: bundle.routine.id,
        dayId: selectedDayEntry.day.id,
        orderedExerciseIds: nextOrdered,
      })
      await refresh()
    })
  }

  const handlePublish = () => {
    if (!bundle) return
    void execute("publish", async () => {
      await activateFitnessRoutine(bundle.routine.id)
      await refresh()
      setStatus({ success: true, message: "Draft published and activated." })
    })
  }

  const handleCloneDraft = () => {
    if (!bundle) return
    void execute("clone", async () => {
      await cloneFitnessRoutineToNewDraft(bundle.routine.id)
      await refresh()
      setStatus({ success: true, message: "New draft created." })
    })
  }

  const handleSaveRecoveryTypes = () => {
    if (!bundle) return
    void execute("save-recovery-types", async () => {
      await updateActiveRecoveryTypes({ routineId: bundle.routine.id, variants: recoveryVariants })
      await refresh()
      setStatus({ success: true, message: "Recovery types saved." })
    })
  }

  const handleExportJson = () => {
    if (!bundle) return
    void execute("export-json", async () => {
      const payload = await exportFitnessRoutineDefinition(bundle.routine.id)
      const fileNameSafeRoutine = bundle.routine.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "routine"
      const fileName = `${fileNameSafeRoutine}-v${bundle.editableVersion.version_number}.json`
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = fileName
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      setStatus({ success: true, message: "Routine JSON exported." })
    })
  }

  const handleImportClick = () => {
    if (!bundle) return
    importFileRef.current?.click()
  }

  const handleImportFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file || !bundle) return
    event.target.value = ""

    const confirmed = window.confirm(
      "Import will replace all days/exercises in the current draft version. Continue?"
    )
    if (!confirmed) return

    const text = await file.text()
    let payload: unknown
    try {
      payload = JSON.parse(text)
    } catch {
      setStatus({ success: false, message: "Invalid JSON file." })
      return
    }

    void execute("import-json", async () => {
      const result = await importFitnessRoutineDefinition({
        routineId: bundle.routine.id,
        payload,
      })
      await refresh()
      setStatus({
        success: true,
        message: `Imported ${result.importedDays} days and ${result.importedExercises} exercises.`,
      })
    })
  }

  if (loading && !bundle) {
    return (
      <SectionCard>
        <div className="text-sm text-muted-foreground">Loading routine editor...</div>
      </SectionCard>
    )
  }

  if (!bundle) {
    return (
      <SectionCard>
        <div className="space-y-2">
          <div className="text-sm text-muted-foreground">No routine available to edit.</div>
          {error ? <div className="text-sm text-destructive">{error}</div> : null}
        </div>
      </SectionCard>
    )
  }

  return (
    <div className="space-y-4 pb-24">
      {/* Routine selector + version info + options */}
      <SectionCard>
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <Select value={selectedRoutineId ?? bundle.routine.id} onValueChange={(value) => setSelectedRoutineId(value)}>
              <SelectTrigger className="border-white/15 bg-black">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {availableRoutines
                  .filter((routine) => !routine.isRetired)
                  .map((routine) => (
                    <SelectItem key={routine.id} value={routine.id}>
                      {routine.name}
                      {routine.isActive ? " (Active)" : ""}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setIsOptionsOpen((prev) => !prev)}
            className="h-9 w-9 shrink-0"
          >
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </div>
        <div className="text-[11px] text-muted-foreground pl-0.5">
          draft v{bundle.editableVersion.version_number} · {activeVersion ? `active v${activeVersion.version_number}` : "no active version"}
        </div>
        {isOptionsOpen ? (
          <div className="rounded-xl border border-white/10 bg-black/50 p-3 space-y-2">
            <input
              ref={importFileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleImportFileChange}
            />
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" className="gap-1" onClick={handleExportJson} disabled={busyKey === "export-json"}>
                <Download className="h-3.5 w-3.5" />
                {busyKey === "export-json" ? "Exporting..." : "Export JSON"}
              </Button>
              <Button type="button" variant="outline" size="sm" className="gap-1" onClick={handleImportClick} disabled={busyKey === "import-json"}>
                <Upload className="h-3.5 w-3.5" />
                {busyKey === "import-json" ? "Importing..." : "Import JSON"}
              </Button>
              <Button type="button" variant="outline" size="sm" className="gap-1" onClick={handleCloneDraft} disabled={busyKey === "clone"}>
                <CopyPlus className="h-3.5 w-3.5" />
                {busyKey === "clone" ? "Cloning..." : "New draft"}
              </Button>
            </div>
          </div>
        ) : null}
        {status ? (
          <div className={cn("text-xs", status.success ? "text-emerald-400" : "text-destructive")}>
            {status.message}
          </div>
        ) : null}
      </SectionCard>

      {/* Days */}
      <SectionCard title="Days">
        <div className="space-y-1.5">
          {bundle.days.map((entry, index) => {
            const isSelected = selectedDayId === entry.day.id
            return (
              <button
                key={entry.day.id}
                type="button"
                onClick={() => setSelectedDayId(entry.day.id)}
                className={cn(
                  "w-full rounded-xl border px-3 py-2.5 text-left transition",
                  isSelected
                    ? "border-white/25 bg-white/[0.06]"
                    : "border-white/8 bg-black/40 hover:bg-white/[0.03] active:bg-white/[0.05]"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{entry.day.name}</div>
                    {entry.day.goal ? (
                      <div className="text-[11px] text-muted-foreground truncate">{entry.day.goal}</div>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className={cn("rounded-full border px-2 py-0.5 text-[10px]", getDayTypeTone(entry.day.day_type))}>
                      {DAY_TYPE_OPTIONS.find((o) => o.value === entry.day.day_type)?.label ?? entry.day.day_type}
                    </span>
                    <span className="text-[11px] text-muted-foreground/60 tabular-nums w-5 text-right">
                      {entry.exercises.length}
                    </span>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6"
                      onClick={(e) => { e.stopPropagation(); moveDay(entry.day.id, "up") }}
                      disabled={index === 0 || busyKey === `move-day-${entry.day.id}`}
                    >
                      <ArrowUp className="h-3 w-3" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6"
                      onClick={(e) => { e.stopPropagation(); moveDay(entry.day.id, "down") }}
                      disabled={index === bundle.days.length - 1 || busyKey === `move-day-${entry.day.id}`}
                    >
                      <ArrowDown className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              </button>
            )
          })}
        </div>
        <button
          type="button"
          onClick={() => setIsAddDayOpen((prev) => !prev)}
          className="flex w-full items-center gap-2 rounded-xl border border-dashed border-white/15 px-3 py-2 text-left text-sm text-muted-foreground hover:border-white/25 hover:text-foreground transition"
        >
          <Plus className="h-3.5 w-3.5 shrink-0" />
          Add day
        </button>
        {isAddDayOpen ? (
          <div className="rounded-xl border border-white/10 bg-black/50 p-3 space-y-2">
            <Input
              value={newDayName}
              onChange={(e) => setNewDayName(e.target.value)}
              placeholder="Day name"
              autoFocus
            />
            <Select value={newDayType} onValueChange={(value) => setNewDayType(value as FitnessDayType)}>
              <SelectTrigger className="border-white/15 bg-black">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DAY_TYPE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setIsAddDayOpen(false)}>
                Cancel
              </Button>
              <Button type="button" size="sm" className="gap-1" onClick={handleCreateDay} disabled={!newDayName.trim() || busyKey === "create-day"}>
                <Plus className="h-3.5 w-3.5" />
                {busyKey === "create-day" ? "Adding..." : "Add"}
              </Button>
            </div>
          </div>
        ) : null}
      </SectionCard>

      {/* Selected day exercises */}
      {selectedDayEntry ? (
        <SectionCard>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className={cn("rounded-full border px-2 py-0.5 text-[10px] shrink-0", getDayTypeTone(selectedDayEntry.day.day_type))}>
                {DAY_TYPE_OPTIONS.find((o) => o.value === selectedDayEntry.day.day_type)?.label}
              </span>
              <span className="text-sm font-semibold truncate">{selectedDayEntry.day.name}</span>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={() => setIsDayEditorOpen(true)} className="shrink-0">
              Edit
            </Button>
          </div>
          {selectedDayEntry.exercises.length > 0 ? (
            <div className="space-y-1.5">
              {selectedDayEntry.exercises.map((exercise, index) => {
                const profileName =
                  measurementProfiles.find((p) => p.id === exercise.measurement_profile_id)?.name ?? null
                const isSelected = selectedExerciseId === exercise.id
                return (
                  <button
                    key={exercise.id}
                    type="button"
                    onClick={() => { setSelectedExerciseId(exercise.id); setIsExerciseEditorOpen(true) }}
                    className={cn(
                      "w-full rounded-xl border px-3 py-2.5 text-left transition",
                      isSelected
                        ? "border-white/25 bg-white/[0.06]"
                        : "border-white/8 bg-black/40 hover:bg-white/[0.03] active:bg-white/[0.05]"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium truncate">{exercise.exercise_name}</span>
                          {exercise.is_optional ? (
                            <span className="shrink-0 text-[10px] text-muted-foreground/60">optional</span>
                          ) : null}
                        </div>
                        {profileName ? (
                          <div className="text-[11px] text-muted-foreground/70 truncate">{profileName}</div>
                        ) : null}
                        {exercise.prescription ? (
                          <div className="text-[11px] text-muted-foreground/50 truncate">{exercise.prescription}</div>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6"
                          onClick={(e) => { e.stopPropagation(); moveExercise(exercise.id, "up") }}
                          disabled={index === 0 || busyKey === `move-exercise-${exercise.id}`}
                        >
                          <ArrowUp className="h-3 w-3" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6"
                          onClick={(e) => { e.stopPropagation(); moveExercise(exercise.id, "down") }}
                          disabled={index === selectedDayEntry.exercises.length - 1 || busyKey === `move-exercise-${exercise.id}`}
                        >
                          <ArrowDown className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="text-sm text-muted-foreground/60 py-1">No exercises yet.</div>
          )}
          <button
            type="button"
            onClick={() => setIsAddExerciseOpen((prev) => !prev)}
            className="flex w-full items-center gap-2 rounded-xl border border-dashed border-white/15 px-3 py-2 text-left text-sm text-muted-foreground hover:border-white/25 hover:text-foreground transition"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            Add exercise
          </button>
          {isAddExerciseOpen ? (
            <div className="rounded-xl border border-white/10 bg-black/50 p-3 space-y-2">
              <Input
                value={newExerciseDraft.exerciseName}
                onChange={(e) => setNewExerciseDraft((prev) => ({ ...prev, exerciseName: e.target.value }))}
                placeholder="Exercise name"
                autoFocus
              />
              <Select
                value={newExerciseDraft.measurementProfileId || "none"}
                onValueChange={(value) =>
                  setNewExerciseDraft((prev) => ({ ...prev, measurementProfileId: value === "none" ? "" : value }))
                }
              >
                <SelectTrigger className="border-white/15 bg-black">
                  <SelectValue placeholder="Measurement profile" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No profile</SelectItem>
                  {measurementProfiles.map((profile) => (
                    <SelectItem key={profile.id} value={profile.id}>
                      {profile.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <label className="inline-flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={newExerciseDraft.isOptional}
                  onChange={(e) => setNewExerciseDraft((prev) => ({ ...prev, isOptional: e.target.checked }))}
                />
                Optional
              </label>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setIsAddExerciseOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="gap-1"
                  onClick={handleCreateExercise}
                  disabled={!newExerciseDraft.exerciseName.trim() || busyKey === `create-exercise-${selectedDayEntry.day.id}`}
                >
                  <Plus className="h-3.5 w-3.5" />
                  {busyKey === `create-exercise-${selectedDayEntry.day.id}` ? "Adding..." : "Add"}
                </Button>
              </div>
            </div>
          ) : null}
        </SectionCard>
      ) : null}

      {/* Day editor sheet */}
      <SelectorSheet
        isOpen={isDayEditorOpen && Boolean(selectedDayEntry)}
        onClose={() => setIsDayEditorOpen(false)}
        title={selectedDayEntry ? `Edit: ${selectedDayEntry.day.name}` : "Edit day"}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteDay}
              disabled={!selectedDayEntry || busyKey?.startsWith("delete-day-")}
              className="gap-1"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </Button>
            <Button
              type="button"
              onClick={handleSaveDay}
              disabled={!selectedDayEntry || !hasDayChanges || busyKey?.startsWith("save-day-")}
              className="gap-1"
            >
              <Save className="h-4 w-4" />
              {busyKey?.startsWith("save-day-") ? "Saving..." : "Save"}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <Input
              value={dayDraft.name}
              onChange={(e) => setDayDraft((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="Day name"
            />
            <Select
              value={dayDraft.dayType}
              onValueChange={(value) => setDayDraft((prev) => ({ ...prev, dayType: value as FitnessDayType }))}
            >
              <SelectTrigger className="border-white/15 bg-black">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DAY_TYPE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              value={dayDraft.goal}
              onChange={(e) => setDayDraft((prev) => ({ ...prev, goal: e.target.value }))}
              placeholder="Goal (e.g. Push, Legs)"
            />
            <Input
              value={dayDraft.feel}
              onChange={(e) => setDayDraft((prev) => ({ ...prev, feel: e.target.value }))}
              placeholder="Feel label"
            />
            <Input
              value={dayDraft.timeLabel}
              onChange={(e) => setDayDraft((prev) => ({ ...prev, timeLabel: e.target.value }))}
              placeholder="Time label (e.g. ~75 min)"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={dayDraft.isEnabled}
              onChange={(e) => setDayDraft((prev) => ({ ...prev, isEnabled: e.target.checked }))}
            />
            Day enabled
          </label>
        </div>
      </SelectorSheet>

      {/* Exercise editor sheet */}
      <SelectorSheet
        isOpen={isExerciseEditorOpen && Boolean(selectedExercise)}
        onClose={() => setIsExerciseEditorOpen(false)}
        title={selectedExercise ? `Edit: ${selectedExercise.exercise_name}` : "Edit exercise"}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteExercise}
              disabled={!selectedExercise || busyKey?.startsWith("delete-exercise-")}
              className="gap-1"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </Button>
            <Button
              type="button"
              onClick={handleSaveExercise}
              disabled={!selectedExercise || !hasExerciseChanges || busyKey?.startsWith("save-exercise-")}
              className="gap-1"
            >
              <Save className="h-4 w-4" />
              {busyKey?.startsWith("save-exercise-") ? "Saving..." : "Save"}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <Input
              value={exerciseDraft.exerciseName}
              onChange={(e) => setExerciseDraft((prev) => ({ ...prev, exerciseName: e.target.value }))}
              placeholder="Exercise name"
            />
            <Select
              value={exerciseDraft.measurementProfileId || "none"}
              onValueChange={(value) =>
                setExerciseDraft((prev) => ({ ...prev, measurementProfileId: value === "none" ? "" : value }))
              }
            >
              <SelectTrigger className="border-white/15 bg-black">
                <SelectValue placeholder="Measurement profile" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No profile</SelectItem>
                {measurementProfiles.map((profile) => (
                  <SelectItem key={profile.id} value={profile.id}>
                    {profile.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              value={exerciseDraft.prescription}
              onChange={(e) => setExerciseDraft((prev) => ({ ...prev, prescription: e.target.value }))}
              placeholder="Prescription (e.g. 4×8)"
            />
            <Input
              value={exerciseDraft.notes}
              onChange={(e) => setExerciseDraft((prev) => ({ ...prev, notes: e.target.value }))}
              placeholder="Notes"
            />
            <Input
              type="number"
              inputMode="decimal"
              value={exerciseDraft.baseLoadLbs}
              onChange={(e) => setExerciseDraft((prev) => ({ ...prev, baseLoadLbs: e.target.value }))}
              placeholder="Base load (lbs) — plate-loaded machines"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={exerciseDraft.isOptional}
              onChange={(e) => setExerciseDraft((prev) => ({ ...prev, isOptional: e.target.checked }))}
            />
            Optional
          </label>
        </div>
      </SelectorSheet>

      {/* Active Recovery Types */}
      <SectionCard title="Recovery Activities">
        <div className="space-y-2">
          {recoveryVariants.map((variant, index) => (
            <div key={`${variant.value}-${index}`} className="flex items-center gap-2">
              <Input
                value={variant.label}
                onChange={(e) => {
                  const label = e.target.value
                  const value = label.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || ""
                  setRecoveryVariants((prev) =>
                    prev.map((row, i) => i === index ? { ...row, label, value } : row)
                  )
                }}
                placeholder="Activity name"
                className="flex-1"
              />
              <div className="flex shrink-0 overflow-hidden rounded-lg border border-white/15">
                <button
                  type="button"
                  onClick={() => setRecoveryVariants((prev) => prev.map((r, i) => i === index ? { ...r, inputType: "duration" } : r))}
                  className={cn(
                    "px-2.5 py-1.5 text-[11px] transition",
                    variant.inputType === "duration" ? "bg-white/15 text-foreground" : "text-muted-foreground hover:bg-white/5"
                  )}
                >
                  Time
                </button>
                <button
                  type="button"
                  onClick={() => setRecoveryVariants((prev) => prev.map((r, i) => i === index ? { ...r, inputType: "distance" } : r))}
                  className={cn(
                    "px-2.5 py-1.5 text-[11px] transition",
                    variant.inputType === "distance" ? "bg-white/15 text-foreground" : "text-muted-foreground hover:bg-white/5"
                  )}
                >
                  Dist
                </button>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
                onClick={() => setRecoveryVariants((prev) => prev.filter((_, i) => i !== index))}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
          {recoveryVariants.length === 0 ? (
            <div className="text-sm text-muted-foreground/60 py-1">No recovery activities defined.</div>
          ) : null}
        </div>
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setRecoveryVariants((prev) => [...prev, { value: "", label: "", inputType: "duration" }])}
            className="flex items-center gap-2 rounded-xl border border-dashed border-white/15 px-3 py-2 text-left text-sm text-muted-foreground hover:border-white/25 hover:text-foreground transition flex-1"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            Add activity
          </button>
          <Button
            type="button"
            size="sm"
            onClick={handleSaveRecoveryTypes}
            disabled={busyKey === "save-recovery-types"}
          >
            {busyKey === "save-recovery-types" ? "Saving..." : "Save"}
          </Button>
        </div>
      </SectionCard>

      <StickyActionBar>
        <div className="flex items-center justify-between gap-2">
          {status ? (
            <span className={cn("text-xs", status.success ? "text-emerald-400" : "text-destructive")}>
              {status.message}
            </span>
          ) : <span />}
          <Button type="button" onClick={handlePublish} disabled={busyKey === "publish"} className="gap-1">
            <Check className="h-4 w-4" />
            {busyKey === "publish" ? "Publishing..." : "Publish + Activate"}
          </Button>
        </div>
      </StickyActionBar>
    </div>
  )
}
