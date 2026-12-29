"use client"

import { useMemo, useState } from "react"
import { Check, Search, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useConfig } from "@/components/config-provider"
import { iconMap } from "@/lib/config/icons"
import type { SymptomConfigItem } from "@/lib/config/types"
import { SelectorShell } from "@/components/selector-shell"

export type SymptomSeverity =
  | "low"
  | "medium"
  | "high"
  | "light"
  | "moderate"
  | "extreme"
  | "throw_up"
export type SymptomDrilldownType = "severity"

export interface SymptomWithSeverity {
  id: string
  severity?: SymptomSeverity
}

interface Symptom {
  id: string
  name: string
  icon: React.ComponentType<{ className?: string }>
  drilldownType?: SymptomDrilldownType
  severityOptions?: string[]
}

const DEFAULT_SEVERITY_OPTIONS: SymptomSeverity[] = ["low", "medium", "high"]

const getSeverityLabel = (value: SymptomSeverity) => {
  switch (value) {
    case "throw_up":
      return "Throw up"
    default:
      return value.charAt(0).toUpperCase() + value.slice(1)
  }
}

const getSeverityDotColor = (value: SymptomSeverity) => {
  if (value === "throw_up") return "bg-rose-700"
  if (value === "high" || value === "extreme") return "bg-red-500"
  if (value === "medium" || value === "moderate") return "bg-orange-500"
  return "bg-yellow-400"
}

const mapSymptomConfig = (symptom: SymptomConfigItem): Symptom => ({
  ...symptom,
  icon: iconMap[symptom.icon as keyof typeof iconMap] ?? iconMap.Activity,
})

interface SymptomsSelectorProps {
  selectedSymptoms: SymptomWithSeverity[]
  onSelectionChange: (selected: SymptomWithSeverity[]) => void
  onClose: () => void
  isOpen: boolean
}

export function SymptomsSelector({
  selectedSymptoms,
  onSelectionChange,
  onClose,
  isOpen,
}: SymptomsSelectorProps) {
  const { symptoms } = useConfig()
  const [searchTerm, setSearchTerm] = useState("")

  const allSymptoms = useMemo(() => symptoms.map(mapSymptomConfig), [symptoms])
  const symptomById = useMemo(() => {
    const map = new Map<string, Symptom>()
    allSymptoms.forEach((symptom) => map.set(symptom.id, symptom))
    return map
  }, [allSymptoms])

  const filteredSymptoms = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase()
    return allSymptoms
      .filter((symptom) =>
        normalizedSearch ? symptom.name.toLowerCase().includes(normalizedSearch) : true
      )
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [allSymptoms, searchTerm])

  const isSymptomSelected = (symptomId: string) =>
    selectedSymptoms.some((symptom) => symptom.id === symptomId)

  const getSymptomSeverity = (symptomId: string) =>
    selectedSymptoms.find((symptom) => symptom.id === symptomId)?.severity

  const toggleSymptom = (symptomId: string) => {
    if (isSymptomSelected(symptomId)) {
      onSelectionChange(selectedSymptoms.filter((item) => item.id !== symptomId))
      return
    }
    onSelectionChange([...selectedSymptoms, { id: symptomId }])
  }

  const setSymptomSeverity = (symptomId: string, severity: SymptomSeverity | null) => {
    const existingIndex = selectedSymptoms.findIndex((item) => item.id === symptomId)
    if (existingIndex < 0) return

    const next = [...selectedSymptoms]
    next[existingIndex] = severity
      ? { id: symptomId, severity }
      : { id: symptomId }
    onSelectionChange(next)
  }

  const removeSymptom = (symptomId: string) => {
    onSelectionChange(selectedSymptoms.filter((item) => item.id !== symptomId))
  }

  const search = (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={searchTerm}
        onChange={(event) => setSearchTerm(event.target.value)}
        placeholder="Search symptoms"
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
      title="Symptoms"
      search={search}
      footer={
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">{selectedSymptoms.length} selected</span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onSelectionChange([])}
              disabled={selectedSymptoms.length === 0}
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
          <div className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Selected symptoms</div>
          {selectedSymptoms.length === 0 ? (
            <div className="text-sm text-muted-foreground">None</div>
          ) : (
            <div className="space-y-2">
              {selectedSymptoms.map((selected) => {
                const symptom = symptomById.get(selected.id)
                if (!symptom) return null
                const Icon = symptom.icon
                const severity = selected.severity
                const severityOptions = (symptom.severityOptions?.length
                  ? symptom.severityOptions
                  : DEFAULT_SEVERITY_OPTIONS) as SymptomSeverity[]
                const supportsSeverity = symptom.drilldownType === "severity"

                return (
                  <div
                    key={selected.id}
                    className="flex flex-col gap-2 rounded-lg border border-white/10 bg-black/70 px-2.5 py-2 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-2">
                      <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white/5 text-muted-foreground">
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <div>
                        <p className="text-sm text-foreground">{symptom.name}</p>
                        {severity ? (
                          <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                            <span className={cn("h-2 w-2 rounded-full", getSeverityDotColor(severity))} />
                            {getSeverityLabel(severity)}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {supportsSeverity ? (
                        <Select
                          value={severity ?? "__none__"}
                          onValueChange={(value) =>
                            setSymptomSeverity(
                              selected.id,
                              value === "__none__" ? null : (value as SymptomSeverity)
                            )
                          }
                        >
                          <SelectTrigger className="h-8 w-[130px]">
                            <SelectValue placeholder="Severity" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__none__">No severity</SelectItem>
                            {severityOptions.map((option) => (
                              <SelectItem key={option} value={option}>
                                <span className="inline-flex items-center gap-2">
                                  <span className={cn("h-2.5 w-2.5 rounded-full", getSeverityDotColor(option))} />
                                  {getSeverityLabel(option)}
                                </span>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => removeSymptom(selected.id)}
                        className="rounded-full border border-white/15 p-1 text-muted-foreground hover:text-foreground"
                        aria-label="Remove symptom"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {filteredSymptoms.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/10 px-4 py-6 text-center text-sm text-muted-foreground">
            No symptoms match this search.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredSymptoms.map((symptom) => {
              const Icon = symptom.icon
              const isSelected = isSymptomSelected(symptom.id)
              const severity = getSymptomSeverity(symptom.id)

              return (
                <button
                  key={symptom.id}
                  type="button"
                  onClick={() => toggleSymptom(symptom.id)}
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
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground">{symptom.name}</p>
                        {severity ? (
                          <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                            <span className={cn("h-2 w-2 rounded-full", getSeverityDotColor(severity))} />
                            {getSeverityLabel(severity)}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    {isSelected ? <Check className="h-4 w-4 text-emerald-400" /> : null}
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
