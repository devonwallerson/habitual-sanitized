"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { Archive, ChevronLeft, Download } from "lucide-react"
import { zipSync, strToU8 } from "fflate"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import { formatDateForDB } from "@/lib/calendar-utils"
import { EXPORT_DATASETS, EXPORT_DATASET_BY_KEY, type ExportDatasetKey } from "@/lib/exports"
import { getExportData, type ExportDatasetSelection } from "@/app/actions/exports"
import { APP_BRAND } from "@/lib/brand"

type SelectionState = Record<ExportDatasetKey, ExportDatasetSelection>

const buildDefaultSelections = (): SelectionState => {
  return EXPORT_DATASETS.reduce((acc, dataset) => {
    acc[dataset.key] = {
      selected: false,
      fields: [],
    }
    return acc
  }, {} as SelectionState)
}

const buildCsv = (rows: Record<string, unknown>[], fields: string[]) => {
  const escapeValue = (value: unknown) => {
    if (value === null || value === undefined) return ""
    const raw = typeof value === "object" ? JSON.stringify(value) : String(value)
    const escaped = raw.replace(/"/g, '""')
    if (/[",\n\r]/.test(escaped)) return `"${escaped}"`
    return escaped
  }
  const header = fields.join(",")
  const lines = rows.map((row) => fields.map((field) => escapeValue(row[field])).join(","))
  return [header, ...lines].join("\n")
}

const buildOutputFields = (key: ExportDatasetKey, selection: ExportDatasetSelection, includeFriendlyNames: boolean) => {
  const dataset = EXPORT_DATASET_BY_KEY[key]
  const allowed = new Set(selection.fields)
  const baseFields = dataset.fields.map((field) => field.key).filter((field) => allowed.has(field))
  const friendly = includeFriendlyNames ? (dataset.friendlyFields ?? []).map((field) => field.key) : []
  return baseFields.concat(friendly)
}

export default function ExportsPage() {
  const today = useMemo(() => formatDateForDB(new Date()), [])
  const defaultStart = useMemo(() => {
    const date = new Date()
    date.setDate(date.getDate() - 30)
    return formatDateForDB(date)
  }, [])

  const [startDate, setStartDate] = useState(defaultStart)
  const [endDate, setEndDate] = useState(today)
  const [includeMissingWeedPurchaseDate, setIncludeMissingWeedPurchaseDate] = useState(false)
  const [includeFriendlyNames, setIncludeFriendlyNames] = useState(true)
  const [selections, setSelections] = useState<SelectionState>(() => buildDefaultSelections())
  const [status, setStatus] = useState<string | null>(null)
  const [isExporting, setIsExporting] = useState(false)

  const selectedDatasets = EXPORT_DATASETS.filter((dataset) => selections[dataset.key]?.selected)
  const missingFields = selectedDatasets.filter((dataset) => selections[dataset.key].fields.length === 0)
  const canExport = selectedDatasets.length > 0 && missingFields.length === 0 && startDate && endDate

  const toggleDataset = (key: ExportDatasetKey, selected: boolean) => {
    setSelections((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        fields:
          selected && prev[key].fields.length === 0
            ? EXPORT_DATASET_BY_KEY[key].fields.map((field) => field.key)
            : prev[key].fields,
        selected,
      },
    }))
  }

  const toggleField = (key: ExportDatasetKey, field: string, checked: boolean) => {
    setSelections((prev) => {
      const current = prev[key]
      const fields = checked
        ? Array.from(new Set([...current.fields, field]))
        : current.fields.filter((entry) => entry !== field)
      return {
        ...prev,
        [key]: { ...current, fields },
      }
    })
  }

  const setAllFields = (key: ExportDatasetKey, selectAll: boolean) => {
    setSelections((prev) => {
      const dataset = EXPORT_DATASET_BY_KEY[key]
      return {
        ...prev,
        [key]: {
          ...prev[key],
          fields: selectAll ? dataset.fields.map((field) => field.key) : [],
        },
      }
    })
  }

  const handleExport = async () => {
    if (!canExport) return
    setIsExporting(true)
    setStatus(null)
    try {
      const payload = {
        startDate,
        endDate,
        includeMissingWeedPurchaseDate,
        includeFriendlyNames,
        datasets: selections,
      }
      const { datasets } = await getExportData(payload)

      const files: Record<string, Uint8Array> = {}
      EXPORT_DATASETS.forEach((dataset) => {
        if (!selections[dataset.key]?.selected) return
        const fields = buildOutputFields(dataset.key, selections[dataset.key], includeFriendlyNames)
        const rows = datasets[dataset.key] ?? []
        const csv = buildCsv(rows, fields)
        files[`${dataset.key}.csv`] = strToU8(csv)
      })

      if (Object.keys(files).length === 0) {
        throw new Error("No datasets were selected.")
      }

      const zipData = zipSync(files, { level: 6 })
      const blobData = new Uint8Array(zipData)
      const blob = new Blob([blobData], { type: "application/zip" })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = `${APP_BRAND.exportFilePrefix}-export-${startDate}-to-${endDate}.zip`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      setStatus("Export ready. Download should begin automatically.")
    } catch (error) {
      const message = error instanceof Error ? error.message : "Export failed."
      setStatus(message)
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <main className="min-h-[100svh] overscroll-none bg-[#050505]">
      <div className="container mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-[calc(env(safe-area-inset-bottom)+2.5rem)] space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Button
            variant="ghost"
            size="icon"
            asChild
            className="group h-10 w-10 rounded-full border border-[hsl(var(--magenta))] bg-black/80 text-[hsl(var(--magenta))] shadow-[0_0_10px_rgba(192,38,211,0.3)] hover:bg-black/90"
          >
            <Link href="/">
              <ChevronLeft className="h-5 w-5 drop-shadow-[0_0_6px_hsl(var(--magenta))] transition-transform duration-200 group-hover:-translate-x-0.5" />
            </Link>
          </Button>
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{APP_BRAND.name}</div>
            <h1 className="text-xl sm:text-2xl font-semibold">Exports</h1>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Archive className="h-4 w-4 text-[hsl(var(--magenta))]" />
            ZIP CSV
          </div>
        </div>

        {status && (
          <div className="rounded-xl border border-white/10 bg-black/70 px-4 py-3 text-sm text-muted-foreground">
            {status}
          </div>
        )}

        <Card className="border border-white/10 bg-black/60">
          <CardContent className="p-4 sm:p-6 space-y-4">
            <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Export range</div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Start date</Label>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(event) => setStartDate(event.target.value)}
                  className="h-9 bg-black/80 border-white/10"
                />
              </div>
              <div className="space-y-2">
                <Label>End date</Label>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(event) => setEndDate(event.target.value)}
                  className="h-9 bg-black/80 border-white/10"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex items-center gap-3 text-sm text-muted-foreground">
                <Checkbox
                  checked={includeMissingWeedPurchaseDate}
                  onCheckedChange={(value) => setIncludeMissingWeedPurchaseDate(Boolean(value))}
                />
                Include weed items without a purchase date
              </label>
              <label className="flex items-center gap-3 text-sm text-muted-foreground">
                <Checkbox
                  checked={includeFriendlyNames}
                  onCheckedChange={(value) => setIncludeFriendlyNames(Boolean(value))}
                />
                Include friendly name columns
              </label>
            </div>
            <div className="text-xs text-muted-foreground">
              Reference tables only export rows referenced by your selected core data.
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          {(["core", "reference"] as const).map((group) => (
            <div key={group} className="space-y-4">
              <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">
                {group === "core" ? "Core data" : "Reference data"}
              </div>
              {EXPORT_DATASETS.filter((dataset) => dataset.group === group).map((dataset) => {
                const selection = selections[dataset.key]
                const selectedCount = selection.fields.length
                return (
                  <Card key={dataset.key} className="border border-white/10 bg-black/60">
                    <CardContent className="p-4 sm:p-6 space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <label className="flex items-start gap-3 text-sm text-foreground">
                          <Checkbox
                            checked={selection.selected}
                            onCheckedChange={(value) => toggleDataset(dataset.key, Boolean(value))}
                          />
                          <span className="space-y-1">
                            <span className="block text-base font-semibold">{dataset.label}</span>
                            <span className="block text-xs text-muted-foreground">{dataset.description}</span>
                            <span className="block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                              {dataset.key}
                            </span>
                          </span>
                        </label>
                        <span className="text-xs text-muted-foreground">{selectedCount} fields</span>
                      </div>

                      {selection.selected && (
                        <>
                          <div className="flex items-center justify-between gap-3">
                            <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Fields</div>
                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="border border-white/10 bg-black/70"
                                onClick={() => setAllFields(dataset.key, true)}
                              >
                                All
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="border border-white/10 bg-black/70"
                                onClick={() => setAllFields(dataset.key, false)}
                              >
                                Clear
                              </Button>
                            </div>
                          </div>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {dataset.fields.map((field) => {
                              const checked = selection.fields.includes(field.key)
                              return (
                                <label
                                  key={field.key}
                                  className={cn(
                                    "flex items-start gap-3 rounded-lg border border-white/10 px-3 py-2 text-sm",
                                    checked ? "bg-white/5" : "bg-transparent"
                                  )}
                                >
                                  <Checkbox
                                    checked={checked}
                                    onCheckedChange={(value) => toggleField(dataset.key, field.key, Boolean(value))}
                                  />
                                  <span className="space-y-1">
                                    <span className="block text-foreground">{field.label}</span>
                                    <span className="block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                                      {field.key}
                                    </span>
                                  </span>
                                </label>
                              )
                            })}
                          </div>
                          {includeFriendlyNames && (dataset.friendlyFields?.length ?? 0) > 0 && (
                            <div className="text-xs text-muted-foreground">
                              Adds: {dataset.friendlyFields?.map((field) => field.label).join(", ")}
                            </div>
                          )}
                        </>
                      )}
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-3">
          {!canExport && missingFields.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-black/70 px-4 py-3 text-xs text-muted-foreground">
              Select at least one field for: {missingFields.map((dataset) => dataset.label).join(", ")}.
            </div>
          )}
          <Button className="w-full gap-2" onClick={handleExport} disabled={!canExport || isExporting}>
            <Download className="h-4 w-4" />
            {isExporting ? "Exporting..." : "Download ZIP"}
          </Button>
        </div>
      </div>
    </main>
  )
}
