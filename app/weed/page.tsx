"use client"

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { Filter, Plus, Search, Tag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PageHeader } from "@/components/ui/page-header"
import { buildScopedSettingsHref, withReturnTo } from "@/lib/navigation"
import { cn } from "@/lib/utils"
import { useWeedData } from "@/lib/use-weed-data"
import { APP_BRAND } from "@/lib/brand"
import {
  buildWeedProductLabel,
  getWeedMethodLabel,
  getWeedMethodGroup,
  getWeedMethodGroupForProductType,
  getWeedMethodGroupsForProductTypes,
  getWeedMethodRatingEntries,
  getWeedMethodStyle,
  getProductTypeStyle,
  getStashDurationDays,
  getStrainNameStyle,
  getStrainTypeStyle,
  getWeedPersonalAverage,
  getWeedPersonalTone,
  getWeedEnjoymentGrade,
  getWeedEnjoymentTone,
  getWeedEnjoymentValue,
  hasWeedRatings,
  normalizeWeedMethod,
  WEED_METHOD_GROUPS,
  WEED_PRODUCT_TYPES,
  WEED_STRAIN_TYPES,
  WEED_USAGE_METHODS,
  type WeedPersonalMethod,
  type WeedMethodGroup,
  type WeedProductType,
  type WeedStrainType,
  type WeedUsageMethod,
} from "@/lib/weed"

const SORT_OPTIONS = [
  { id: "personal", label: "Personal score" },
  { id: "enjoyment", label: "Enjoyment" },
  { id: "value", label: "Value" },
  { id: "recent", label: "Most recent" },
] as const

type SortKey = (typeof SORT_OPTIONS)[number]["id"]

const STRAIN_TYPE_LABELS = new Map(WEED_STRAIN_TYPES.map((option) => [option.value, option.label]))

function WeedHomePageContent() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { items, strains, brands, isLoading, error } = useWeedData()
  const [searchTerm, setSearchTerm] = useState("")
  const [activeProductTypes, setActiveProductTypes] = useState<WeedProductType[]>([])
  const [activeStrainTypes, setActiveStrainTypes] = useState<WeedStrainType[]>([])
  const [sortKey, setSortKey] = useState<SortKey>("personal")
  const [personalSelections, setPersonalSelections] = useState<Partial<Record<WeedMethodGroup, WeedPersonalMethod>>>({})
  const [filtersOpen, setFiltersOpen] = useState(false)
  const settingsHref = buildScopedSettingsHref(withReturnTo(pathname, searchParams), "apps", undefined, {
    fromApp: true,
  })
  const hasLoadedSelections = useRef(false)
  const activeMethodGroups = useMemo(
    () => getWeedMethodGroupsForProductTypes(activeProductTypes),
    [activeProductTypes]
  )
  const showPersonalView = activeMethodGroups.length > 0

  const ratedMethods = useMemo(() => {
    const set = new Set<WeedUsageMethod>()
    items.forEach((item) => {
      Object.entries(item.methodRatings ?? {}).forEach(([method, ratings]) => {
        if (!hasWeedRatings(ratings)) return
        set.add(normalizeWeedMethod(method as WeedUsageMethod))
      })
    })
    return set
  }, [items])

  const getDefaultMethodForGroup = useCallback((group: WeedMethodGroup) => {
    if (group === "flower") {
      if (ratedMethods.has("dry_herb_vape")) return "dry_herb_vape"
      const rated = WEED_METHOD_GROUPS[group].methods.find((method) => ratedMethods.has(method))
      return rated ?? "computed"
    }
    return WEED_METHOD_GROUPS[group].methods[0]
  }, [ratedMethods])

  const activePersonalMethods = useMemo(() => {
    if (!showPersonalView) {
      return WEED_USAGE_METHODS.map((method) => method.value)
    }
    const methods = new Set<WeedUsageMethod>()
    activeMethodGroups.forEach((group) => {
      const selection = personalSelections[group] ?? getDefaultMethodForGroup(group)
      if (selection === "computed") {
        WEED_METHOD_GROUPS[group].methods.forEach((method) => methods.add(method))
        return
      }
      methods.add(normalizeWeedMethod(selection as WeedUsageMethod))
    })
    return Array.from(methods)
  }, [activeMethodGroups, personalSelections, getDefaultMethodForGroup, showPersonalView])

  const personalMethodLabel = useMemo(() => {
    if (!showPersonalView) return "Computed"
    const labels = activeMethodGroups.map((group) => {
      const selection = personalSelections[group] ?? getDefaultMethodForGroup(group)
      if (selection === "computed") return WEED_METHOD_GROUPS[group].computedLabel ?? "Computed"
      return getWeedMethodLabel(selection)
    })
    return labels.join(" + ")
  }, [activeMethodGroups, personalSelections, getDefaultMethodForGroup, showPersonalView])

  const scoreLensOptions = useMemo(() => {
    if (!showPersonalView) return []
    const options: { group: WeedMethodGroup; method: WeedPersonalMethod; label: string; style: string }[] = []
    activeMethodGroups.forEach((group) => {
      const config = WEED_METHOD_GROUPS[group]
      if (config.computedLabel) {
        options.push({
          group,
          method: "computed",
          label: config.computedLabel ?? "Computed",
          style: "border-white/15 bg-white/5 text-muted-foreground",
        })
      }
      config.methods.forEach((method) => {
        options.push({
          group,
          method,
          label: getWeedMethodLabel(method),
          style: getWeedMethodStyle(method),
        })
      })
    })
    return options
  }, [activeMethodGroups, showPersonalView])

  useEffect(() => {
    if (typeof window === "undefined") return
    const stored = window.localStorage.getItem("weedPersonalSelections")
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as Record<string, WeedPersonalMethod>
        const next: Partial<Record<WeedMethodGroup, WeedPersonalMethod>> = {}
        Object.entries(parsed).forEach(([group, method]) => {
          if (!(group in WEED_METHOD_GROUPS)) return
          if (method === "computed") {
            next[group as WeedMethodGroup] = "computed"
            return
          }
          const normalized = normalizeWeedMethod(method as WeedUsageMethod)
          if (WEED_METHOD_GROUPS[group as WeedMethodGroup].methods.includes(normalized)) {
            next[group as WeedMethodGroup] = normalized
          }
        })
        setPersonalSelections(next)
      } catch {
        // ignore invalid storage
      }
      hasLoadedSelections.current = true
      return
    }
    const legacy = window.localStorage.getItem("weedPersonalMethod")
    if (legacy && legacy !== "overall") {
      const normalized = normalizeWeedMethod(legacy as WeedUsageMethod)
      const group = getWeedMethodGroup(normalized)
      if (WEED_METHOD_GROUPS[group].methods.includes(normalized)) {
        setPersonalSelections({ [group]: normalized })
      }
    }
    if (legacy) window.localStorage.removeItem("weedPersonalMethod")
    hasLoadedSelections.current = true
  }, [])

  useEffect(() => {
    if (!hasLoadedSelections.current || !showPersonalView) return
    setPersonalSelections((prev) => {
      let changed = false
      const next = { ...prev }
      activeMethodGroups.forEach((group) => {
        const current = next[group]
        const normalized =
          current && current !== "computed" ? normalizeWeedMethod(current as WeedUsageMethod) : current
        const hasComputed = Boolean(WEED_METHOD_GROUPS[group].computedLabel)
        const isValid =
          normalized === "computed"
            ? hasComputed
            : normalized && WEED_METHOD_GROUPS[group].methods.includes(normalized)
        if (!isValid) {
          next[group] = getDefaultMethodForGroup(group)
          changed = true
          return
        }
        if (normalized !== current) {
          next[group] = normalized as WeedPersonalMethod
          changed = true
        }
      })
      return changed ? next : prev
    })
  }, [activeMethodGroups, getDefaultMethodForGroup, showPersonalView])

  useEffect(() => {
    if (typeof window === "undefined" || !hasLoadedSelections.current) return
    window.localStorage.setItem("weedPersonalSelections", JSON.stringify(personalSelections))
  }, [personalSelections])

  const brandMap = useMemo(() => new Map(brands.map((brand) => [brand.id, brand])), [brands])

  const itemsByStrain = useMemo(() => {
    const map = new Map<string, typeof items>()
    items.forEach((item) => {
      const existing = map.get(item.strainId) ?? []
      existing.push(item)
      map.set(item.strainId, existing)
    })
    return map
  }, [items])

  const getItemMethodRatings = useCallback(
    (item: (typeof items)[number]) => {
      const itemGroup = getWeedMethodGroupForProductType(item.productType)
      const ratings: ReturnType<typeof getWeedMethodRatingEntries> = []
      activePersonalMethods.forEach((method) => {
        if (getWeedMethodGroup(method) !== itemGroup) return
        getWeedMethodRatingEntries(item.methodRatings, method).forEach((entry) => ratings.push(entry))
      })
      return ratings
    },
    [activePersonalMethods]
  )

  const strainCards = useMemo(() => {
    return strains.map((strain) => {
      const strainItems = (itemsByStrain.get(strain.id) ?? []).slice()
      strainItems.sort((a, b) => (b.purchaseDate ?? "").localeCompare(a.purchaseDate ?? ""))
      const primaryItem = strainItems[0] ?? null

      const personalValues = strainItems
        .flatMap((item) =>
          getItemMethodRatings(item).map((ratings) => getWeedPersonalAverage(ratings))
        )
        .filter((value): value is number => typeof value === "number")
      const personalAvg = personalValues.length > 0 ? personalValues.reduce((sum, value) => sum + value, 0) / personalValues.length : null
      const personalScore = personalAvg === null ? null : Number(((personalAvg / 5) * 10).toFixed(1))

      const enjoymentValues = strainItems
        .map((item) => getWeedEnjoymentValue(item.enjoymentGrade))
        .filter((value): value is number => typeof value === "number")
      const enjoymentAvg = enjoymentValues.length > 0 ? enjoymentValues.reduce((sum, value) => sum + value, 0) / enjoymentValues.length : null
      const enjoymentGrade = getWeedEnjoymentGrade(enjoymentAvg)

      const valueValues = strainItems
        .flatMap((item) =>
          getItemMethodRatings(item)
            .map((ratings) => ratings.value)
            .filter((value): value is number => typeof value === "number")
        )
      const valueAvg = valueValues.length > 0 ? valueValues.reduce((sum, value) => sum + value, 0) / valueValues.length : null

      const latestPurchase = strainItems[0]?.purchaseDate ?? null
      const productTypes = Array.from(new Set(strainItems.map((item) => item.productType)))
      const brand = strain.brandId ? brandMap.get(strain.brandId) ?? null : null
      const photoUrl = primaryItem?.photoUrl ?? brand?.photoUrl ?? null
      const latestLabel = primaryItem
        ? buildWeedProductLabel({
            brandName: brand?.name ?? null,
            strainName: strain.name,
            productType: primaryItem.productType,
            amountGrams: primaryItem.amountGrams,
            edibleMgEach: primaryItem.edibleMgEach,
            edibleCount: primaryItem.edibleCount,
            extractionType: primaryItem.extractionType,
            thcPercent: primaryItem.thcPercent,
          })
        : ""

      return {
        strain,
        brand,
        primaryItem,
        productTypes,
        personalAvg,
        personalScore,
        hasPersonalRating: personalValues.length > 0,
        enjoymentAvg,
        enjoymentGrade,
        valueAvg,
        latestPurchase,
        latestLabel,
        photoUrl,
      }
    })
  }, [strains, itemsByStrain, brandMap, getItemMethodRatings])

  const filteredStrains = useMemo(() => {
    const needle = searchTerm.trim().toLowerCase()
    return strainCards.filter((entry) => {
      if (activeStrainTypes.length > 0 && !activeStrainTypes.includes(entry.strain.strainType)) return false
      if (activeProductTypes.length > 0) {
        if (!entry.productTypes.some((type) => activeProductTypes.includes(type))) return false
      }

      if (!needle) return true
      const haystack = [
        entry.strain.name,
        entry.brand?.name,
        entry.primaryItem?.productName,
        entry.strain.notes,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
      return haystack.includes(needle)
    })
  }, [strainCards, searchTerm, activeStrainTypes, activeProductTypes])

  const sortedStrains = useMemo(() => {
    const sorted = [...filteredStrains]
    sorted.sort((a, b) => {
      if (sortKey === "recent") {
        return (b.latestPurchase ?? "").localeCompare(a.latestPurchase ?? "")
      }
      const aValue =
        sortKey === "personal"
          ? a.personalScore ?? -1
          : sortKey === "enjoyment"
            ? a.enjoymentAvg ?? -1
            : a.valueAvg ?? -1
      const bValue =
        sortKey === "personal"
          ? b.personalScore ?? -1
          : sortKey === "enjoyment"
            ? b.enjoymentAvg ?? -1
            : b.valueAvg ?? -1
      return bValue - aValue
    })
    return sorted
  }, [filteredStrains, sortKey])

  const stashItems = useMemo(() => {
    const active = items.filter((item) => {
      const tracked = item.trackStash ?? Boolean(item.purchaseDate || item.endDate)
      return tracked && !item.endDate
    })
    return active.sort((a, b) => (b.purchaseDate ?? "").localeCompare(a.purchaseDate ?? ""))
  }, [items])

  const toggleProductType = (type: WeedProductType) => {
    setActiveProductTypes((prev) => (prev.includes(type) ? prev.filter((item) => item !== type) : [...prev, type]))
  }

  const toggleStrainType = (type: WeedStrainType) => {
    setActiveStrainTypes((prev) => (prev.includes(type) ? prev.filter((item) => item !== type) : [...prev, type]))
  }

  return (
    <main className="min-h-[100svh] overscroll-none bg-[#050505]">
      <div className="container mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-[calc(env(safe-area-inset-bottom)+2.5rem)] space-y-6">
        <PageHeader
          title="Weed Encyclopedia"
          subtitle={APP_BRAND.name}
          backHref="/"
          settingsHref={settingsHref}
          rightAction={
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" asChild className="gap-2 border border-white/10 bg-black/70">
                <Link href="/weed/tags">
                  <Tag className="h-4 w-4 text-[hsl(var(--magenta))]" />
                  <span className="hidden sm:inline">Tags</span>
                </Link>
              </Button>
              <Button variant="ghost" size="sm" asChild className="gap-2 border border-white/10 bg-black/70">
                <Link href="/weed/new">
                  <Plus className="h-4 w-4 text-[hsl(var(--magenta))]" />
                  <span className="hidden sm:inline">Add entry</span>
                </Link>
              </Button>
            </div>
          }
        />

        <Card className="border border-white/10 bg-black/80 shadow-[0_18px_36px_rgba(0,0,0,0.35)]">
          <CardContent className="p-3 sm:p-6 space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 sm:max-w-[420px]">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={searchTerm}
                      onChange={(event) => setSearchTerm(event.target.value)}
                      placeholder="Search strain, brand, notes..."
                      className="h-10 pl-9 bg-black/90 border-white/15 text-sm"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setFiltersOpen((prev) => !prev)}
                    className={cn(
                      "h-10 w-10 border border-white/10 bg-black/80 text-[hsl(var(--magenta))] sm:hidden",
                      filtersOpen && "border-[hsl(var(--magenta))] bg-white/5"
                    )}
                    aria-expanded={filtersOpen}
                    aria-label={filtersOpen ? "Hide filters" : "Show filters"}
                  >
                    <Filter className="h-4 w-4" />
                  </Button>
                </div>
                <div className={cn("grid gap-2 sm:grid-cols-[180px]", filtersOpen ? "grid" : "hidden", "sm:grid")}>
                  <Select value={sortKey} onValueChange={(value) => setSortKey(value as SortKey)}>
                    <SelectTrigger className="h-9 w-full bg-black/90 border-white/15">
                      <SelectValue placeholder="Sort by" />
                    </SelectTrigger>
                    <SelectContent>
                      {SORT_OPTIONS.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Filter className="h-4 w-4 text-[hsl(var(--magenta))]" />
                {isLoading ? "Loading..." : `${sortedStrains.length} strains`}
              </div>
            </div>

            <div className={cn("space-y-3", filtersOpen ? "block" : "hidden", "sm:block")}>
              <div className="space-y-3">
                <div className="text-[11px] uppercase tracking-[0.3em] text-muted-foreground">Product type</div>
                <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
                  {WEED_PRODUCT_TYPES.map((type) => {
                    const isActive = activeProductTypes.includes(type.value)
                    return (
                      <button
                        key={type.value}
                        type="button"
                        onClick={() => toggleProductType(type.value)}
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-medium transition-all whitespace-nowrap",
                          getProductTypeStyle(type.value),
                          isActive
                            ? "brightness-125 saturate-150 ring-2 ring-white/35 shadow-[0_0_20px_rgba(255,255,255,0.22)]"
                            : "opacity-35 saturate-50 hover:opacity-70 hover:saturate-90"
                        )}
                      >
                        {type.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {showPersonalView && (
                <div className="space-y-3">
                  <div className="text-[11px] uppercase tracking-[0.3em] text-muted-foreground">Score lens</div>
                  <div className="flex flex-nowrap items-stretch gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
                    {scoreLensOptions.map((option) => {
                      const selection = personalSelections[option.group] ?? getDefaultMethodForGroup(option.group)
                      const isActive = selection === option.method
                      return (
                        <button
                          key={`${option.group}-${option.method}`}
                          type="button"
                          onClick={() =>
                            setPersonalSelections((prev) => ({ ...prev, [option.group]: option.method }))
                          }
                          className={cn(
                            "rounded-xl border px-3 py-1 text-left transition-all whitespace-nowrap",
                            option.style,
                            isActive
                              ? "ring-2 ring-white/40 shadow-[0_0_16px_rgba(255,255,255,0.18)]"
                              : "opacity-70 hover:opacity-100"
                          )}
                        >
                          <div className="text-xs font-semibold">{option.label}</div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <div className="text-[11px] uppercase tracking-[0.3em] text-muted-foreground">Strain type</div>
                <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
                  {WEED_STRAIN_TYPES.map((type) => {
                    const isActive = activeStrainTypes.includes(type.value)
                    return (
                      <button
                        key={type.value}
                        type="button"
                        onClick={() => toggleStrainType(type.value)}
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-medium transition-all whitespace-nowrap",
                          getStrainTypeStyle(type.value),
                          isActive
                            ? "brightness-125 saturate-150 ring-2 ring-white/35 shadow-[0_0_20px_rgba(255,255,255,0.22)]"
                            : "opacity-35 saturate-50 hover:opacity-70 hover:saturate-90"
                        )}
                      >
                        {type.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Encyclopedia</div>
                <h2 className="text-lg font-semibold">Ranked strains</h2>
              </div>
              <div className="text-xs text-muted-foreground">
                Sorted by {SORT_OPTIONS.find((option) => option.id === sortKey)?.label ?? "Personal score"}
                {sortKey === "personal" ? ` · ${personalMethodLabel}` : ""}
              </div>
            </div>

            {isLoading && sortedStrains.length === 0 ? (
              <Card className="border border-white/10 bg-black/60">
                <CardContent className="p-6 text-sm text-muted-foreground">
                  Loading strains...
                </CardContent>
              </Card>
            ) : sortedStrains.length === 0 ? (
              <Card className="border border-white/10 bg-black/60">
                <CardContent className="p-6 text-sm text-muted-foreground">
                  No strains yet. Add your first entry to start building the encyclopedia.
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4">
                {sortedStrains.map((entry) => {
                  const strainLabel = STRAIN_TYPE_LABELS.get(entry.strain.strainType) ?? entry.strain.strainType
                  const personalTone = getWeedPersonalTone(entry.personalAvg)
                  const enjoymentTone = getWeedEnjoymentTone(entry.enjoymentGrade)
                  const entryHref = entry.primaryItem
                    ? `/weed/${entry.primaryItem.id}`
                    : `/weed/new?strainId=${entry.strain.id}`
                  return (
                    <Card key={entry.strain.id} className="border border-white/10 bg-black/60">
                      <CardContent className="p-4 sm:p-5">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                          <div className="flex items-start gap-3">
                            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black/70">
                              {entry.photoUrl ? (
                                <img
                                  src={entry.photoUrl}
                                  alt={`${entry.brand?.name ?? "Weed"} ${entry.strain.name}`}
                                  className="h-full w-full object-cover"
                                  loading="lazy"
                                />
                              ) : (
                                <div
                                  className={cn(
                                    "h-full w-full border-0 text-transparent",
                                    getStrainTypeStyle(entry.strain.strainType)
                                  )}
                                />
                              )}
                            </div>
                            <div className="space-y-2">
                              <div className="text-sm font-semibold">
                                {entry.brand?.name ? (
                                  <>
                                    <span className="text-foreground">{entry.brand.name}</span>{" "}
                                  </>
                                ) : null}
                                <span className={cn("font-semibold", getStrainNameStyle(entry.strain.strainType))}>
                                  {entry.strain.name}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className={cn("rounded-full border px-2 py-0.5", getStrainTypeStyle(entry.strain.strainType))}>
                                  {strainLabel}
                                </span>
                                {entry.productTypes.map((type) => (
                                  <span key={type} className={cn("rounded-full border px-2 py-0.5", getProductTypeStyle(type))}>
                                    {WEED_PRODUCT_TYPES.find((option) => option.value === type)?.label ?? type}
                                  </span>
                                ))}
                              </div>
                              {entry.strain.notes && (
                                <p className="text-xs text-muted-foreground line-clamp-2">{entry.strain.notes}</p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-start gap-6">
                            <div className="text-right">
                              <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">Personal</div>
                              <div className={cn("text-lg font-semibold", personalTone)}>
                                {entry.hasPersonalRating ? entry.personalScore ?? "—" : "—"}
                              </div>
                              <div className="text-[10px] text-muted-foreground">
                                {entry.hasPersonalRating ? "/10" : ""}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">Enjoyment</div>
                              <div className={cn("text-lg font-semibold", enjoymentTone)}>{entry.enjoymentGrade ?? "—"}</div>
                            </div>
                          </div>
                        </div>
                        <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                          <span>{entry.primaryItem ? `Latest: ${entry.latestLabel}` : "No stash entries yet"}</span>
                          <Link href={entryHref} className="text-[hsl(var(--magenta))] hover:text-white">
                            Open
                          </Link>
                        </div>
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div>
              <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Stash</div>
              <h2 className="text-lg font-semibold">Active stash</h2>
            </div>
            <Card className="border border-white/10 bg-black/60">
              <CardContent className="p-4 space-y-3">
                {isLoading && stashItems.length === 0 ? (
                  <div className="text-sm text-muted-foreground">Loading stash...</div>
                ) : stashItems.length === 0 ? (
                  <div className="text-sm text-muted-foreground">No active stash entries yet.</div>
                ) : (
                  stashItems.map((item) => {
                    const strain = strains.find((entry) => entry.id === item.strainId)
                    const brand = strain?.brandId ? brandMap.get(strain.brandId) ?? null : null
                    const days = getStashDurationDays(item)
                    return (
                      <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/70 px-3 py-2">
                        <div className="space-y-1">
                          <div className="text-sm font-semibold text-foreground">
                            {buildWeedProductLabel({
                              brandName: brand?.name ?? null,
                              strainName: strain?.name ?? null,
                              productType: item.productType,
                              amountGrams: item.amountGrams,
                              edibleMgEach: item.edibleMgEach,
                              edibleCount: item.edibleCount,
                              extractionType: item.extractionType,
                              thcPercent: item.thcPercent,
                            })}
                          </div>
                          <div className="text-xs text-muted-foreground">{item.purchaseDate ?? "No date"}</div>
                        </div>
                        <div className="text-right">
                          <span className={cn("rounded-full border px-2 py-0.5 text-xs font-medium", getProductTypeStyle(item.productType))}>
                            {WEED_PRODUCT_TYPES.find((option) => option.value === item.productType)?.label ?? item.productType}
                          </span>
                          <div className="mt-1 text-xs text-muted-foreground">{days ? `${days} days` : "—"}</div>
                        </div>
                      </div>
                    )
                  })
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </main>
  )
}

export default function WeedHomePage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-[100svh] overscroll-none bg-[#050505]">
          <div className="container mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-[calc(env(safe-area-inset-bottom)+2.5rem)]">
            <div className="rounded-xl border border-white/10 bg-black/70 p-4 text-sm text-muted-foreground">
              Loading weed library...
            </div>
          </div>
        </main>
      }
    >
      <WeedHomePageContent />
    </Suspense>
  )
}
