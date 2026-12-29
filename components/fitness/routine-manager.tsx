"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useState } from "react"
import { ChevronDown, Plus, Wrench } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  activateFitnessRoutine,
  createFitnessRoutine,
  listFitnessRoutines,
  retireFitnessRoutine,
  updateFitnessRoutine,
  type FitnessRoutineListItem,
} from "@/app/actions/fitness-routines"
import { cn } from "@/lib/utils"

type DraftRoutine = {
  name: string
  description: string
}

export function RoutineManager() {
  const [routines, setRoutines] = useState<FitnessRoutineListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<{ success: boolean; message: string } | null>(null)
  const [busyRoutineId, setBusyRoutineId] = useState<string | null>(null)
  const [isManagerOpen, setIsManagerOpen] = useState(false)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingRoutineId, setEditingRoutineId] = useState<string | null>(null)
  const [newRoutineName, setNewRoutineName] = useState("")
  const [newRoutineDescription, setNewRoutineDescription] = useState("")
  const [draftByRoutineId, setDraftByRoutineId] = useState<Record<string, DraftRoutine>>({})

  const loadRoutines = useCallback(async () => {
    setLoading(true)
    try {
      const rows = await listFitnessRoutines()
      setRoutines(rows)
      setDraftByRoutineId((previous) => {
        const next: Record<string, DraftRoutine> = {}
        rows.forEach((routine) => {
          const current = previous[routine.id]
          next[routine.id] = current ?? {
            name: routine.name,
            description: routine.description ?? "",
          }
        })
        return next
      })
      setError(null)
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : "Failed to load routines."
      setError(message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadRoutines()
  }, [loadRoutines])

  const activeRoutine = useMemo(
    () => routines.find((routine) => routine.isActive && !routine.isRetired) ?? null,
    [routines]
  )

  const handleCreateRoutine = async () => {
    const name = newRoutineName.trim()
    if (!name) {
      setStatus({ success: false, message: "Routine name is required." })
      return
    }
    setStatus(null)
    try {
      await createFitnessRoutine({
        name,
        description: newRoutineDescription.trim() || null,
      })
      setNewRoutineName("")
      setNewRoutineDescription("")
      setIsCreateOpen(false)
      await loadRoutines()
      setStatus({ success: true, message: "Routine created." })
    } catch (createError) {
      const message = createError instanceof Error ? createError.message : "Failed to create routine."
      setStatus({ success: false, message })
    }
  }

  const handleSaveRoutine = async (routineId: string) => {
    const draft = draftByRoutineId[routineId]
    if (!draft) return
    setBusyRoutineId(routineId)
    setStatus(null)
    try {
      await updateFitnessRoutine({
        routineId,
        name: draft.name,
        description: draft.description || null,
      })
      await loadRoutines()
      setEditingRoutineId(null)
      setStatus({ success: true, message: "Routine updated." })
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : "Failed to update routine."
      setStatus({ success: false, message })
    } finally {
      setBusyRoutineId(null)
    }
  }

  const handleActivateRoutine = async (routineId: string) => {
    setBusyRoutineId(routineId)
    setStatus(null)
    try {
      await activateFitnessRoutine(routineId)
      await loadRoutines()
      setStatus({ success: true, message: "Routine activated." })
    } catch (activateError) {
      const message = activateError instanceof Error ? activateError.message : "Failed to activate routine."
      setStatus({ success: false, message })
    } finally {
      setBusyRoutineId(null)
    }
  }

  const handleRetireRoutine = async (routineId: string) => {
    const confirmed = window.confirm("Retire this routine? Existing logs remain intact.")
    if (!confirmed) return
    setBusyRoutineId(routineId)
    setStatus(null)
    try {
      await retireFitnessRoutine(routineId)
      await loadRoutines()
      setStatus({ success: true, message: "Routine retired." })
    } catch (retireError) {
      const message = retireError instanceof Error ? retireError.message : "Failed to retire routine."
      setStatus({ success: false, message })
    } finally {
      setBusyRoutineId(null)
    }
  }

  return (
    <div className="rounded-lg border border-border/60 bg-muted/15 p-3 sm:p-4 space-y-3">
      <button
        type="button"
        onClick={() => setIsManagerOpen((current) => !current)}
        className="w-full flex items-center justify-between gap-3 text-left"
      >
        <div className="min-w-0">
          <div className="text-sm font-semibold">Routine manager</div>
          <p className="text-xs text-muted-foreground">
            {activeRoutine
              ? `Active: ${activeRoutine.name}${activeRoutine.activeVersionNumber ? ` · v${activeRoutine.activeVersionNumber}` : ""}`
              : "No active routine"}
          </p>
          <p className="text-[11px] text-muted-foreground/80 mt-1">
            Create, edit, then activate. Only one routine is active at a time.
          </p>
        </div>
        <ChevronDown className={cn("h-4 w-4 transition-transform", isManagerOpen && "rotate-180")} />
      </button>

      {isManagerOpen ? (
        <div className="space-y-3 border-t border-white/10 pt-3">
          <div className="rounded-md border border-white/10 bg-black/40 px-3 py-2 text-[11px] text-muted-foreground">
            Tip: create a routine once, keep it as draft while editing, then press <span className="text-foreground">Activate</span>.
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild type="button" size="sm" variant="secondary" className="gap-1">
              <Link href={activeRoutine ? `/workouts/routines?routine=${activeRoutine.id}` : "/workouts/routines"}>
                <Wrench className="h-4 w-4" />
                Open routine builder
              </Link>
            </Button>
            <Button type="button" size="sm" variant="outline" className="gap-1" onClick={() => setIsCreateOpen((current) => !current)}>
              <Plus className="h-4 w-4" />
              {isCreateOpen ? "Hide create form" : "Create routine"}
            </Button>
          </div>

          {isCreateOpen ? (
            <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <Input
                placeholder="New routine name"
                value={newRoutineName}
                onChange={(event) => setNewRoutineName(event.target.value)}
              />
              <Input
                placeholder="Description (optional)"
                value={newRoutineDescription}
                onChange={(event) => setNewRoutineDescription(event.target.value)}
              />
              <Button type="button" onClick={() => void handleCreateRoutine()}>
                Save new
              </Button>
            </div>
          ) : null}

          {loading ? <div className="text-sm text-muted-foreground">Loading routines...</div> : null}
          {error ? <div className="text-sm text-destructive">{error}</div> : null}

          {!loading && !error ? (
            <div className="space-y-2">
              {routines.length === 0 ? (
                <div className="text-sm text-muted-foreground">No routines yet.</div>
              ) : (
                routines.map((routine) => {
                  const draft = draftByRoutineId[routine.id] ?? {
                    name: routine.name,
                    description: routine.description ?? "",
                  }
                  const isBusy = busyRoutineId === routine.id
                  const isEditing = editingRoutineId === routine.id
                  return (
                    <div
                      key={routine.id}
                      className={cn(
                        "rounded-lg border border-border/60 bg-muted/10 p-3 space-y-2",
                        routine.isActive && "border-[hsl(var(--magenta))]/60"
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        {routine.isActive ? (
                          <span className="rounded-full border border-[hsl(var(--magenta))]/40 px-2 py-0.5 text-[10px] uppercase tracking-wide text-[hsl(var(--magenta))]">
                            Active
                          </span>
                        ) : null}
                        {routine.isRetired ? (
                          <span className="rounded-full border border-border/60 px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                            Retired
                          </span>
                        ) : null}
                        <span className="text-xs text-muted-foreground">
                          {routine.totalVersions} versions
                          {routine.activeVersionNumber ? ` · v${routine.activeVersionNumber} active` : ""}
                        </span>
                      </div>

                      {isEditing ? (
                        <div className="grid gap-2 sm:grid-cols-2">
                          <Input
                            value={draft.name}
                            onChange={(event) =>
                              setDraftByRoutineId((prev) => ({
                                ...prev,
                                [routine.id]: { ...draft, name: event.target.value },
                              }))
                            }
                            disabled={routine.isRetired}
                          />
                          <Input
                            value={draft.description}
                            onChange={(event) =>
                              setDraftByRoutineId((prev) => ({
                                ...prev,
                                [routine.id]: { ...draft, description: event.target.value },
                              }))
                            }
                            placeholder="Description"
                            disabled={routine.isRetired}
                          />
                        </div>
                      ) : (
                        <div className="text-sm">
                          <div className="font-medium">{routine.name}</div>
                          <div className="text-xs text-muted-foreground">{routine.description || "No description"}</div>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        {isEditing ? (
                          <>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => void handleSaveRoutine(routine.id)}
                              disabled={routine.isRetired || isBusy}
                            >
                              {isBusy ? "Saving..." : "Save"}
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => setEditingRoutineId(null)} disabled={isBusy}>
                              Cancel
                            </Button>
                          </>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-1"
                            onClick={() => setEditingRoutineId(routine.id)}
                            disabled={routine.isRetired || isBusy}
                          >
                            <Wrench className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                        )}

                        {!routine.isRetired && !routine.isActive ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void handleActivateRoutine(routine.id)}
                            disabled={isBusy}
                          >
                            {isBusy ? "Activating..." : "Activate"}
                          </Button>
                        ) : null}
                        {!routine.isRetired ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleRetireRoutine(routine.id)}
                            disabled={isBusy}
                          >
                            {isBusy ? "Retiring..." : "Retire"}
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          ) : null}

          {status ? (
            <div className={cn("text-xs", status.success ? "text-emerald-400" : "text-destructive")}>
              {status.message}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
