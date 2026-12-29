"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { ChevronLeft, Pencil, Save, Trash2, X } from "lucide-react"
import { StarRating } from "@/components/star-rating"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import {
  createWeedBrand,
  createWeedContextTag,
  createWeedItem,
  createWeedStrain,
  createWeedTerpene,
  deleteWeedItem,
  setWeedItemContextTags,
  setWeedItemTerpenes,
  updateWeedItem,
  updateWeedStrain,
} from "@/app/actions/weed"
import { getDispensaries } from "@/app/actions/places"
import { useWeedData } from "@/lib/use-weed-data"
import { APP_BRAND } from "@/lib/brand"
import {
  formatWeedAmount,
  buildWeedProductLabel,
  DEFAULT_WEED_METHOD,
  getWeedMethodLabel,
  getWeedMethodStyle,
  getWeedMethodsForProductTypes,
  getProductTypeStyle,
  getStrainNameStyle,
  getStrainTypeStyle,
  getWeedPersonalAverage,
  getWeedPersonalTone,
  getWeedEnjoymentTone,
  getWeedPrimaryMethodRatings,
  hasWeedRatings,
  hasWeedMethodRatings,
  normalizeWeedMethod,
  WEED_USAGE_METHODS,
  WEED_ENJOYMENT_GRADES,
  WEED_EXTRACTION_TYPES,
  WEED_PRODUCT_TYPES,
  WEED_STRAIN_TYPES,
  type WeedExtractionType,
  type WeedBrand,
  type WeedContextTag,
  type WeedItemContextTag,
  type WeedItemTerpene,
  type WeedProductType,
  type WeedRatings,
  type WeedStrain,
  type WeedStrainType,
  type WeedTerpene,
  type WeedEnjoymentGrade,
  type WeedItem,
  type WeedUsageMethod,
} from "@/lib/weed"

const AMOUNT_OPTIONS: Record<WeedProductType, number[]> = {
  flower: [3.5, 7, 14, 28],
  cartridge: [0.5, 1, 2],
  disposable: [0.5, 1, 2],
  preroll: [0.5, 1, 2],
  edible: [],
  concentrate: [0.5, 1, 2],
}
const MAX_CHIP_COUNT = 4
const EMPTY_WEED_ITEMS: WeedItem[] = []
const EMPTY_WEED_BRANDS: WeedBrand[] = []
const EMPTY_WEED_STRAINS: WeedStrain[] = []
const EMPTY_WEED_TERPENES: WeedTerpene[] = []
const EMPTY_WEED_TAGS: WeedContextTag[] = []
const EMPTY_WEED_ITEM_TERPENES: WeedItemTerpene[] = []
const EMPTY_WEED_ITEM_TAGS: WeedItemContextTag[] = []

type DispensaryOption = { id: string; name: string }
type QualityKey = "hardwareQuality" | "cloggingRate" | "burnQuality" | "edibleDuration"

export default function WeedEntryPage() {
  const params = useParams()
  const router = useRouter()
  const searchParams = useSearchParams()
  const itemId = typeof params.itemId === "string" ? params.itemId : ""
  const isNew = itemId === "new"
  const weedData = useWeedData()
  const refresh = weedData.refresh
  const items = Array.isArray(weedData.items) ? weedData.items : EMPTY_WEED_ITEMS
  const brands = Array.isArray(weedData.brands) ? weedData.brands : EMPTY_WEED_BRANDS
  const strains = Array.isArray(weedData.strains) ? weedData.strains : EMPTY_WEED_STRAINS
  const terpenes = Array.isArray(weedData.terpenes) ? weedData.terpenes : EMPTY_WEED_TERPENES
  const tags = Array.isArray(weedData.tags) ? weedData.tags : EMPTY_WEED_TAGS
  const itemTerpenes = Array.isArray(weedData.itemTerpenes) ? weedData.itemTerpenes : EMPTY_WEED_ITEM_TERPENES
  const itemTags = Array.isArray(weedData.itemTags) ? weedData.itemTags : EMPTY_WEED_ITEM_TAGS

  const [dispensaries, setDispensaries] = useState<DispensaryOption[]>([])
  const [status, setStatus] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isEditing, setIsEditing] = useState(isNew)
  const [activeMethod, setActiveMethod] = useState<WeedUsageMethod>(DEFAULT_WEED_METHOD)

  const item = useMemo(
    () => (isNew ? null : items.find((entry) => entry.id === itemId) ?? null),
    [items, itemId, isNew]
  )

  const [draft, setDraft] = useState<WeedItem | null>(item)
  const [strainMode, setStrainMode] = useState<"existing" | "new">(
    isNew ? (strains.length > 0 ? "existing" : "new") : "existing"
  )
  const [newStrainName, setNewStrainName] = useState("")
  const [newStrainType, setNewStrainType] = useState<WeedStrainType>("hybrid")
  const [newStrainNotes, setNewStrainNotes] = useState("")
  const [existingStrainNotes, setExistingStrainNotes] = useState("")
  const [brandMode, setBrandMode] = useState<"existing" | "new">(
    isNew ? (brands.length > 0 ? "existing" : "new") : "existing"
  )
  const [newBrandName, setNewBrandName] = useState("")
  const [newBrandNotes, setNewBrandNotes] = useState("")
  const [newBrandPhotoUrl, setNewBrandPhotoUrl] = useState("")
  const [newTagName, setNewTagName] = useState("")
  const [tagQuery, setTagQuery] = useState("")
  const [newTerpeneName, setNewTerpeneName] = useState("")
  const [terpeneQuery, setTerpeneQuery] = useState("")
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([])
  const [selectedTerpeneIds, setSelectedTerpeneIds] = useState<string[]>([])
  const didAutoPickMethod = useRef(false)

  useEffect(() => {
    let active = true
    const loadDispensaries = async () => {
      try {
        const data = await getDispensaries()
        if (active) setDispensaries(data)
      } catch (error) {
        console.error("Failed to load dispensaries:", error)
      }
    }
    loadDispensaries()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (typeof window === "undefined") return
    const stored = window.localStorage.getItem("weedPersonalMethod")
    const allowed = new Set<WeedUsageMethod>(WEED_USAGE_METHODS.map((method) => method.value))
    if (stored && stored !== "overall" && stored !== "computed") {
      const normalized = normalizeWeedMethod(stored as WeedUsageMethod)
      if (allowed.has(normalized)) {
        setActiveMethod(normalized)
        return
      }
      return
    }
    setActiveMethod(DEFAULT_WEED_METHOD)
  }, [])

  useEffect(() => {
    if (typeof window === "undefined") return
    window.localStorage.setItem("weedPersonalMethod", activeMethod)
  }, [activeMethod])

  useEffect(() => {
    if (!isNew) return
    if (strains.length === 0) setStrainMode("new")
    if (brands.length === 0) setBrandMode("new")
  }, [isNew, strains, brands])

  useEffect(() => {
    if (!isNew) return
    const preselectedStrain = searchParams.get("strainId") ?? strains[0]?.id ?? ""
    if (!draft) {
      setSelectedTagIds([])
      setSelectedTerpeneIds([])
    }
    setDraft((prev) => {
      if (prev) {
        if (!prev.strainId && preselectedStrain) {
          return { ...prev, strainId: preselectedStrain }
        }
        return prev
      }
      return {
        id: "",
        strainId: preselectedStrain,
        brandId: null,
        productName: "",
        productType: "flower",
        extractionType: null,
        dispensaryPlaceId: null,
        amountGrams: 3.5,
        edibleMgEach: null,
        edibleCount: null,
        thcPercent: null,
        enjoymentGrade: null,
        trackStash: false,
        price: null,
        purchaseDate: null,
        endDate: null,
        notes: "",
        photoUrl: null,
        ratings: {},
        methodRatings: {},
      }
    })
  }, [draft, isNew, searchParams, strains])

  useEffect(() => {
    if (isNew || !item || isEditing) return
    setDraft(item)
  }, [isEditing, isNew, item])

  useEffect(() => {
    if (!item || isEditing) return
    const itemTagIds = itemTags.filter((tag) => tag.itemId === item.id).map((tag) => tag.tagId)
    const itemTerpeneIds = itemTerpenes.filter((terpene) => terpene.itemId === item.id).map((terpene) => terpene.terpeneId)
    setSelectedTagIds(itemTagIds)
    setSelectedTerpeneIds(itemTerpeneIds)
  }, [isEditing, item, itemTags, itemTerpenes])

  useEffect(() => {
    if (!isEditing) return
    const strain = strains.find((entry) => entry.id === draft?.strainId)
    setExistingStrainNotes(strain?.notes ?? "")
  }, [draft?.strainId, isEditing, strains])

  const selectedTerpenes = useMemo(() => {
    return terpenes
      .filter((terpene) => selectedTerpeneIds.includes(terpene.id))
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [terpenes, selectedTerpeneIds])
  const selectedTags = useMemo(() => {
    return tags
      .filter((tag) => selectedTagIds.includes(tag.id))
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [tags, selectedTagIds])
  const filteredTerpenes = useMemo(() => {
    const needle = terpeneQuery.trim().toLowerCase()
    const matches = needle
      ? terpenes.filter((terpene) => terpene.name.toLowerCase().includes(needle))
      : terpenes
    return matches
      .slice()
      .sort((a, b) => {
        const aSelected = selectedTerpeneIds.includes(a.id) ? 1 : 0
        const bSelected = selectedTerpeneIds.includes(b.id) ? 1 : 0
        if (aSelected !== bSelected) return bSelected - aSelected
        return a.name.localeCompare(b.name)
      })
  }, [terpeneQuery, terpenes, selectedTerpeneIds])
  const filteredTags = useMemo(() => {
    const needle = tagQuery.trim().toLowerCase()
    const matches = needle ? tags.filter((tag) => tag.name.toLowerCase().includes(needle)) : tags
    return matches
      .slice()
      .sort((a, b) => {
        const aSelected = selectedTagIds.includes(a.id) ? 1 : 0
        const bSelected = selectedTagIds.includes(b.id) ? 1 : 0
        if (aSelected !== bSelected) return bSelected - aSelected
        return a.name.localeCompare(b.name)
      })
  }, [tagQuery, tags, selectedTagIds])
  const methodOptions = useMemo<WeedUsageMethod[]>(() => {
    if (!draft?.productType) return []
    return getWeedMethodsForProductTypes([draft.productType])
  }, [draft?.productType])

  useEffect(() => {
    if (methodOptions.length === 0) return
    if (!methodOptions.includes(activeMethod)) {
      setActiveMethod(methodOptions[0] ?? DEFAULT_WEED_METHOD)
    }
  }, [activeMethod, methodOptions])

  useEffect(() => {
    if (didAutoPickMethod.current) return
    if (!draft || methodOptions.length === 0) return
    if (hasWeedMethodRatings(draft.methodRatings, activeMethod)) {
      didAutoPickMethod.current = true
      return
    }
    const ratedMethods = methodOptions.filter((method) => hasWeedMethodRatings(draft.methodRatings, method))
    if (ratedMethods.length === 0) return
    if (ratedMethods.includes("dry_herb_vape")) {
      setActiveMethod("dry_herb_vape")
      didAutoPickMethod.current = true
      return
    }
    setActiveMethod(ratedMethods[0])
    didAutoPickMethod.current = true
  }, [activeMethod, methodOptions, draft])

  if (!draft) {
    return (
      <main className="min-h-[100svh] overscroll-none bg-[#050505]">
        <div className="container mx-auto px-4 sm:px-6 py-10 text-muted-foreground">Loading...</div>
      </main>
    )
  }

  const selectedStrain = strains.find((strain) => strain.id === draft?.strainId)
  const selectedBrand = selectedStrain?.brandId ? brands.find((brand) => brand.id === selectedStrain.brandId) ?? null : null
  const methodRatings = getWeedPrimaryMethodRatings(draft.methodRatings, activeMethod)
  const activeRatings = methodRatings ?? {}
  const personalAvg = draft ? getWeedPersonalAverage(activeRatings) : null
  const personalScore = personalAvg === null ? null : Number(((personalAvg / 5) * 10).toFixed(1))
  const hasActiveRatings = hasWeedRatings(activeRatings)
  const activeMethodLabel = getWeedMethodLabel(activeMethod)
  const enjoymentGrade = draft.enjoymentGrade ?? null
  const labelStrainName = strainMode === "new" ? newStrainName.trim() : selectedStrain?.name ?? ""
  const labelBrandName =
    strainMode === "new"
      ? brandMode === "new"
        ? newBrandName.trim()
        : brands.find((brand) => brand.id === draft.brandId)?.name ?? ""
      : selectedBrand?.name ?? ""
  const autoProductLabel = buildWeedProductLabel({
    brandName: labelBrandName,
    strainName: labelStrainName,
    productType: draft.productType,
    amountGrams: draft.amountGrams,
    edibleMgEach: draft.edibleMgEach,
    edibleCount: draft.edibleCount,
    extractionType: draft.extractionType,
    thcPercent: draft.thcPercent,
  })
  const brandPhotoUrl =
    strainMode === "new"
      ? brandMode === "new"
        ? newBrandPhotoUrl.trim()
        : brands.find((brand) => brand.id === draft.brandId)?.photoUrl ?? ""
      : selectedBrand?.photoUrl ?? ""
  const productPhotoUrl = draft.photoUrl?.trim() ?? ""
  const previewPhotoUrl = productPhotoUrl || brandPhotoUrl || ""
  const previewPhotoLabel = productPhotoUrl ? "Product photo" : brandPhotoUrl ? "Brand photo" : "No photo yet"
  const isDisposable = draft.productType === "disposable"
  const isCartridge = draft.productType === "cartridge"
  const isConcentrate = draft.productType === "concentrate"
  const isPreroll = draft.productType === "preroll"
  const isEdible = draft.productType === "edible"
  const allowsExtraction = isCartridge || isDisposable || isConcentrate
  const qualityRows: { key: QualityKey; label: string; show: boolean }[] = [
    { key: "hardwareQuality", label: "Hardware quality", show: isDisposable },
    { key: "cloggingRate", label: "Clogging rate", show: isDisposable || isCartridge },
    { key: "burnQuality", label: "Burn quality", show: isPreroll },
    { key: "edibleDuration", label: "Duration", show: isEdible },
  ]
  const hasQualityRatings = qualityRows.some((row) => row.show)
  const isTrackStash = draft.trackStash ?? Boolean(draft.purchaseDate || draft.endDate)
  const isStillInStash = isTrackStash && !draft.endDate
  const visibleTerpenes = selectedTerpenes.slice(0, MAX_CHIP_COUNT)
  const extraTerpeneCount = Math.max(0, selectedTerpenes.length - MAX_CHIP_COUNT)
  const visibleTags = selectedTags.slice(0, MAX_CHIP_COUNT)
  const extraTagCount = Math.max(0, selectedTags.length - MAX_CHIP_COUNT)

  const updateDraft = <K extends keyof WeedItem>(key: K, value: WeedItem[K]) => {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev))
  }

  const updateRatings = (key: keyof WeedRatings, value: number | null) => {
    setDraft((prev) => {
      if (!prev) return prev
      const nextValue = value ?? null
      const methodRatings = { ...(prev.methodRatings ?? {}) }
      const methodEntry = { ...(methodRatings[activeMethod] ?? {}) }
      methodEntry[key] = nextValue
      methodRatings[activeMethod] = methodEntry
      return { ...prev, methodRatings }
    })
  }

  const updateQuality = (key: QualityKey, value: number | null) => {
    updateDraft(key, value as WeedItem[QualityKey])
  }

  const handleProductTypeChange = (value: WeedProductType) => {
    if (!draft) return
    const isEdible = value === "edible"
    const nextAllowsExtraction = value === "cartridge" || value === "disposable" || value === "concentrate"
    updateDraft("productType", value)
    if (isEdible) {
      updateDraft("amountGrams", null)
    } else if (!draft.amountGrams) {
      updateDraft("amountGrams", AMOUNT_OPTIONS[value][0] ?? null)
    }
    if (!isEdible) {
      updateDraft("edibleMgEach", null)
      updateDraft("edibleCount", null)
    }
    if (!nextAllowsExtraction) {
      updateDraft("extractionType", null)
    }
    if (value !== "disposable") {
      updateDraft("hardwareQuality", null)
    }
    if (!(value === "cartridge" || value === "disposable")) {
      updateDraft("cloggingRate", null)
    }
    if (value !== "preroll") {
      updateDraft("burnQuality", null)
    }
    if (value !== "edible") {
      updateDraft("edibleDuration", null)
    }
  }

  const toggleSelection = (id: string, current: string[], setNext: (next: string[]) => void) => {
    setNext(current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  }

  const handleAddTag = async () => {
    const name = newTagName.trim()
    if (!name) return
    setIsSaving(true)
    try {
      const created = await createWeedContextTag({ name })
      await refresh()
      setSelectedTagIds((prev) => [...prev, created.id])
      setNewTagName("")
      setTagQuery("")
    } catch (error) {
      console.error("Failed to add tag:", error)
    } finally {
      setIsSaving(false)
    }
  }

  const handleAddTerpene = async () => {
    const name = newTerpeneName.trim()
    if (!name) return
    setIsSaving(true)
    try {
      const created = await createWeedTerpene({ name })
      await refresh()
      setSelectedTerpeneIds((prev) => [...prev, created.id])
      setNewTerpeneName("")
      setTerpeneQuery("")
    } catch (error) {
      console.error("Failed to add terpene:", error)
    } finally {
      setIsSaving(false)
    }
  }

  const handleSave = async () => {
    if (!draft) return
    setStatus(null)
    setIsSaving(true)
    try {
      let strainId = draft.strainId
      let brandId: string | null = selectedStrain?.brandId ?? null

      if (strainMode === "new") {
        if (!newStrainName.trim()) {
          throw new Error("Add a strain name.")
        }
        let newBrandId: string | null = null
        if (brandMode === "new" && newBrandName.trim()) {
          const createdBrand = await createWeedBrand({
            name: newBrandName,
            notes: newBrandNotes || null,
            photoUrl: newBrandPhotoUrl || null,
          })
          newBrandId = createdBrand.id
          await refresh()
        } else if (brandMode === "new") {
          throw new Error("Add a brand name.")
        } else if (brandMode === "existing") {
          newBrandId = draft.brandId || null
        }

        const createdStrain = await createWeedStrain({
          brandId: newBrandId,
          name: newStrainName,
          strainType: newStrainType,
          notes: newStrainNotes || null,
        })
        strainId = createdStrain.id
        brandId = newBrandId
        await refresh()
      } else if (!strainId) {
        throw new Error("Select a strain.")
      }

      if (strainMode === "existing" && selectedStrain) {
        const nextNotes = existingStrainNotes.trim()
        const currentNotes = selectedStrain.notes?.trim() ?? ""
        if (nextNotes !== currentNotes) {
          await updateWeedStrain({
            id: selectedStrain.id,
            brandId: selectedStrain.brandId ?? null,
            name: selectedStrain.name,
            strainType: selectedStrain.strainType,
            notes: nextNotes || null,
          })
        }
      }

      if (!draft.productName.trim()) {
        updateDraft("productName", autoProductLabel)
      }
      if (draft.productType === "edible") {
        if (!draft.edibleMgEach || !draft.edibleCount) {
          throw new Error("Add edible mg per piece and count.")
        }
      } else if (!draft.amountGrams) {
        throw new Error("Select an amount.")
      }
      const nextTrackStash = draft.trackStash ?? Boolean(draft.purchaseDate || draft.endDate)
      if (nextTrackStash && !draft.purchaseDate) {
        throw new Error("Add a purchase date or turn off stash tracking.")
      }

      const hasMethodRatings = Object.values(draft.methodRatings ?? {}).some((ratings) => hasWeedRatings(ratings))

      const payload = {
        ...draft,
        strainId,
        brandId,
        productName: draft.productName.trim() || autoProductLabel,
        trackStash: nextTrackStash,
        purchaseDate: nextTrackStash ? draft.purchaseDate : null,
        endDate: nextTrackStash ? draft.endDate : null,
        ratings: hasMethodRatings ? {} : draft.ratings,
        methodRatings: draft.methodRatings ?? null,
      }

      let savedId = draft.id
      if (isNew) {
        const created = await createWeedItem(payload)
        savedId = created.id
        router.replace(`/weed/${created.id}`)
      } else {
        await updateWeedItem({ ...payload, id: draft.id })
      }

      await Promise.all([
        setWeedItemTerpenes(savedId, selectedTerpeneIds),
        setWeedItemContextTags(savedId, selectedTagIds),
      ])

      await refresh()
      setIsEditing(false)
      setStatus("Saved.")
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to save entry."
      setStatus(message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!item) return
    const confirmDelete = window.confirm("Delete this weed entry?")
    if (!confirmDelete) return
    setIsSaving(true)
    try {
      await deleteWeedItem(item.id)
      await refresh()
      router.push("/weed")
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to delete entry."
      setStatus(message)
    } finally {
      setIsSaving(false)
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
            <Link href="/weed">
              <ChevronLeft className="h-5 w-5 drop-shadow-[0_0_6px_hsl(var(--magenta))] transition-transform duration-200 group-hover:-translate-x-0.5" />
            </Link>
          </Button>
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{APP_BRAND.name}</div>
            <h1 className="text-xl sm:text-2xl font-semibold">
              {isNew ? (
                "New weed entry"
              ) : (
                <>
                  {selectedBrand?.name ? <span className="text-foreground">{selectedBrand.name} </span> : null}
                  <span className={cn("font-semibold", getStrainNameStyle(selectedStrain?.strainType ?? "hybrid"))}>
                    {selectedStrain?.name ?? ""}
                  </span>
                </>
              )}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            {!isEditing ? (
              <Button variant="ghost" size="sm" className="gap-2 border border-white/10 bg-black/70" onClick={() => setIsEditing(true)}>
                <Pencil className="h-4 w-4" />
                Edit
              </Button>
            ) : (
              <Button variant="ghost" size="sm" className="gap-2 border border-white/10 bg-black/70" onClick={() => setIsEditing(false)}>
                <X className="h-4 w-4" />
                Cancel
              </Button>
            )}
          </div>
        </div>

        {status && (
          <div className="rounded-xl border border-white/10 bg-black/70 px-4 py-3 text-sm text-muted-foreground">
            {status}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <div className="space-y-6">
            <Card className="border border-white/10 bg-black/60">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Profile</div>
                    <div className="text-lg font-semibold">Strain + product</div>
                  </div>
                  <span className={cn("rounded-full border px-2 py-0.5 text-xs font-medium", getProductTypeStyle(draft.productType))}>
                    {WEED_PRODUCT_TYPES.find((option) => option.value === draft.productType)?.label ?? draft.productType}
                  </span>
                </div>

                {isEditing && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Strain</Label>
                      <Select
                        value={strainMode === "new" ? "new" : draft.strainId || "placeholder"}
                        onValueChange={(value) => {
                          if (value === "new") {
                            setStrainMode("new")
                            updateDraft("strainId", "")
                            if (!newStrainName.trim() && selectedStrain?.name) {
                              setNewStrainName(selectedStrain.name)
                            }
                            if (selectedStrain?.strainType) {
                              setNewStrainType(selectedStrain.strainType)
                            }
                            return
                          }
                          setStrainMode("existing")
                          updateDraft("strainId", value)
                        }}
                      >
                        <SelectTrigger className="h-9 bg-black/80 border-white/10">
                          <SelectValue placeholder="Select strain" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="placeholder" disabled>
                            Select strain
                          </SelectItem>
                          <SelectItem value="new">+ New strain</SelectItem>
                          {strains.map((strain) => (
                            <SelectItem key={strain.id} value={strain.id}>
                              {strain.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {strains.length === 0 && strainMode === "existing" && (
                        <div className="text-xs text-muted-foreground">Add a strain to keep going.</div>
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label>Product label (auto)</Label>
                      <Input
                        value={draft.productName}
                        onChange={(event) => updateDraft("productName", event.target.value)}
                        placeholder={autoProductLabel}
                        className="h-9 bg-black/80 border-white/10"
                      />
                      <div className="text-xs text-muted-foreground">Leave blank to auto-generate.</div>
                    </div>
                    <div className="space-y-2">
                      <Label>Product type</Label>
                      <Select value={draft.productType} onValueChange={(value) => handleProductTypeChange(value as WeedProductType)}>
                        <SelectTrigger className="h-9 bg-black/80 border-white/10">
                          <SelectValue placeholder="Select type" />
                        </SelectTrigger>
                        <SelectContent>
                          {WEED_PRODUCT_TYPES.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {allowsExtraction && (
                      <div className="space-y-2">
                        <Label>Extraction type</Label>
                        <Select
                          value={draft.extractionType ?? "none"}
                          onValueChange={(value) => updateDraft("extractionType", value === "none" ? null : (value as WeedExtractionType))}
                        >
                          <SelectTrigger className="h-9 bg-black/80 border-white/10">
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">None</SelectItem>
                            {WEED_EXTRACTION_TYPES.map((option) => (
                              <SelectItem key={option.value} value={option.value}>
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    {draft.productType === "edible" ? (
                      <>
                        <div className="space-y-2">
                          <Label>MG per piece</Label>
                          <Input
                            type="number"
                            step="0.5"
                            value={draft.edibleMgEach ?? ""}
                            onChange={(event) => updateDraft("edibleMgEach", event.target.value ? Number(event.target.value) : null)}
                            className="h-9 bg-black/80 border-white/10"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Count</Label>
                          <Input
                            type="number"
                            step="1"
                            value={draft.edibleCount ?? ""}
                            onChange={(event) => updateDraft("edibleCount", event.target.value ? Number(event.target.value) : null)}
                            className="h-9 bg-black/80 border-white/10"
                          />
                        </div>
                      </>
                    ) : (
                      <div className="space-y-2">
                        <Label>Amount</Label>
                        <Select
                          value={draft.amountGrams ? String(draft.amountGrams) : "placeholder"}
                          onValueChange={(value) => updateDraft("amountGrams", value === "placeholder" ? null : Number(value))}
                        >
                          <SelectTrigger className="h-9 bg-black/80 border-white/10">
                            <SelectValue placeholder="Select amount" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="placeholder" disabled>
                              Select amount
                            </SelectItem>
                            {AMOUNT_OPTIONS[draft.productType].map((amount) => (
                              <SelectItem key={amount} value={String(amount)}>
                                {amount === 28 ? "1oz" : `${amount}g`}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    <div className="space-y-2">
                      <Label>THC %</Label>
                      <Input
                        type="number"
                        step="0.1"
                        value={draft.thcPercent ?? ""}
                        onChange={(event) => updateDraft("thcPercent", event.target.value ? Number(event.target.value) : null)}
                        className="h-9 bg-black/80 border-white/10"
                      />
                    </div>
                    <div className="space-y-2 sm:col-span-2">
                      <Label>Product photo URL</Label>
                      <Input
                        value={draft.photoUrl ?? ""}
                        onChange={(event) => updateDraft("photoUrl", event.target.value || null)}
                        placeholder="https://"
                        className="h-9 bg-black/80 border-white/10"
                      />
                      <div className="text-xs text-muted-foreground">Product photo overrides the brand photo.</div>
                    </div>
                  </div>
                )}

                {strainMode === "existing" && isEditing && selectedStrain && (
                  <div className="space-y-2">
                    <Label>Strain notes</Label>
                    <Textarea
                      value={existingStrainNotes}
                      onChange={(event) => setExistingStrainNotes(event.target.value)}
                      className="min-h-[120px] bg-black/80 border-white/10"
                    />
                  </div>
                )}

                {!isEditing && (
                  <div className="space-y-2 text-xs text-muted-foreground">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn("rounded-full border px-2 py-0.5", getStrainTypeStyle(selectedStrain?.strainType ?? "hybrid"))}
                      >
                        {selectedStrain?.strainType ?? "Hybrid"}
                      </span>
                    </div>
                    <div>{autoProductLabel}</div>
                  </div>
                )}

                {strainMode === "new" && isEditing && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label>New strain name</Label>
                      <Input
                        value={newStrainName}
                        onChange={(event) => setNewStrainName(event.target.value)}
                        className="h-9 bg-black/80 border-white/10"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Strain type</Label>
                      <Select value={newStrainType} onValueChange={(value) => setNewStrainType(value as WeedStrainType)}>
                        <SelectTrigger className="h-9 bg-black/80 border-white/10">
                          <SelectValue placeholder="Select type" />
                        </SelectTrigger>
                        <SelectContent>
                          {WEED_STRAIN_TYPES.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Brand</Label>
                      <Select
                        value={brandMode === "new" ? "new" : draft.brandId || "placeholder"}
                        onValueChange={(value) => {
                          if (value === "new") {
                            setBrandMode("new")
                            updateDraft("brandId", "")
                            return
                          }
                          setBrandMode("existing")
                          updateDraft("brandId", value)
                        }}
                      >
                        <SelectTrigger className="h-9 bg-black/80 border-white/10">
                          <SelectValue placeholder="Select brand" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="placeholder" disabled>
                            Select brand
                          </SelectItem>
                          <SelectItem value="new">+ New brand</SelectItem>
                          {brands.map((brand) => (
                            <SelectItem key={brand.id} value={brand.id}>
                              {brand.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {brandMode === "new" && (
                      <>
                        <div className="space-y-2">
                          <Label>New brand name</Label>
                          <Input
                            value={newBrandName}
                            onChange={(event) => setNewBrandName(event.target.value)}
                            className="h-9 bg-black/80 border-white/10"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Brand notes</Label>
                          <Input
                            value={newBrandNotes}
                            onChange={(event) => setNewBrandNotes(event.target.value)}
                            className="h-9 bg-black/80 border-white/10"
                          />
                        </div>
                        <div className="space-y-2 sm:col-span-2">
                          <Label>Brand photo URL</Label>
                          <Input
                            value={newBrandPhotoUrl}
                            onChange={(event) => setNewBrandPhotoUrl(event.target.value)}
                            className="h-9 bg-black/80 border-white/10"
                          />
                        </div>
                      </>
                    )}
                    <div className="space-y-2 sm:col-span-2">
                      <Label>Strain notes</Label>
                      <Textarea
                        value={newStrainNotes}
                        onChange={(event) => setNewStrainNotes(event.target.value)}
                        className="min-h-[120px] bg-black/80 border-white/10"
                      />
                    </div>
                  </div>
                )}

                {!isEditing && selectedStrain?.notes && (
                  <div className="rounded-xl border border-white/10 bg-black/70 p-4 text-sm text-muted-foreground">
                    {selectedStrain.notes}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border border-white/10 bg-black/60">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Stash</div>
                    <div className="text-lg font-semibold">Purchase + duration</div>
                  </div>
                  <span className="text-xs text-muted-foreground">{formatWeedAmount(draft)}</span>
                </div>
                {isEditing ? (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="track-stash"
                        checked={isTrackStash}
                        onCheckedChange={(value) => {
                          const checked = Boolean(value)
                          updateDraft("trackStash", checked)
                          if (!checked) {
                            updateDraft("purchaseDate", null)
                            updateDraft("endDate", null)
                          }
                        }}
                        className="border-white/20 data-[state=checked]:bg-emerald-500/20 data-[state=checked]:text-emerald-200"
                      />
                      <Label htmlFor="track-stash" className="text-sm text-muted-foreground">
                        Track stash duration
                      </Label>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label>Dispensary</Label>
                        <Select
                          value={draft.dispensaryPlaceId ?? "none"}
                          onValueChange={(value) => updateDraft("dispensaryPlaceId", value === "none" ? null : value)}
                        >
                          <SelectTrigger className="h-9 bg-black/80 border-white/10">
                            <SelectValue placeholder="Select dispensary" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">None</SelectItem>
                            {dispensaries.map((place) => (
                              <SelectItem key={place.id} value={place.id}>
                                {place.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Price</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={draft.price ?? ""}
                          onChange={(event) => updateDraft("price", event.target.value ? Number(event.target.value) : null)}
                          className="h-9 bg-black/80 border-white/10"
                        />
                      </div>
                      {isTrackStash && (
                        <>
                          <div className="space-y-2">
                            <Label>Purchase date</Label>
                            <Input
                              type="date"
                              value={draft.purchaseDate ?? ""}
                              onChange={(event) => updateDraft("purchaseDate", event.target.value || null)}
                              className="h-9 bg-black/80 border-white/10"
                            />
                          </div>
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <Label>End date</Label>
                              <div className="flex items-center gap-2">
                                <Checkbox
                                  id="still-in-stash"
                                  checked={isStillInStash}
                                  onCheckedChange={(value) => {
                                    const checked = Boolean(value)
                                    if (checked) {
                                      updateDraft("endDate", null)
                                    } else if (!draft.endDate) {
                                      updateDraft("endDate", new Date().toISOString().slice(0, 10))
                                    }
                                  }}
                                  className="border-white/20 data-[state=checked]:bg-emerald-500/20 data-[state=checked]:text-emerald-200"
                                />
                                <Label htmlFor="still-in-stash" className="text-xs text-muted-foreground">
                                  Still in stash
                                </Label>
                              </div>
                            </div>
                            <Input
                              type="date"
                              value={draft.endDate ?? ""}
                              onChange={(event) => updateDraft("endDate", event.target.value || null)}
                              className="h-9 bg-black/80 border-white/10"
                              disabled={isStillInStash}
                            />
                          </div>
                        </>
                      )}
                    </div>
                    {!isTrackStash && (
                      <div className="text-xs text-muted-foreground">Tracking is off. Toggle on to add dates.</div>
                    )}
                  </div>
                ) : (
                  <div className="grid gap-2 text-sm text-muted-foreground">
                    <div>Dispensary: {dispensaries.find((place) => place.id === draft.dispensaryPlaceId)?.name ?? "—"}</div>
                    <div>Price: {typeof draft.price === "number" ? `$${draft.price}` : "—"}</div>
                    {isTrackStash ? (
                      <>
                        <div>Purchase date: {draft.purchaseDate ?? "—"}</div>
                        <div>End date: {draft.endDate ?? "Current"}</div>
                      </>
                    ) : (
                      <div>Tracking: Off</div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

          </div>

          <div className="space-y-6">
            <Card className="border border-white/10 bg-black/60">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Photo</div>
                <div className="overflow-hidden rounded-xl border border-white/10 bg-black/70">
                  {previewPhotoUrl ? (
                    <img
                      src={previewPhotoUrl}
                      alt={`${labelBrandName || "Weed"} ${labelStrainName || "photo"}`}
                      className="h-48 w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div
                      className={cn(
                        "flex h-48 items-center justify-center text-xs text-muted-foreground",
                        getStrainTypeStyle(selectedStrain?.strainType ?? "hybrid")
                      )}
                    >
                      No photo yet
                    </div>
                  )}
                </div>
                <div className="text-xs text-muted-foreground">{previewPhotoLabel}</div>
              </CardContent>
            </Card>

            <Card className="border border-white/10 bg-black/60">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Method ratings</div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {methodOptions.map((method) => {
                    const isActive = activeMethod === method
                    const label = getWeedMethodLabel(method)
                    const style = getWeedMethodStyle(method)
                    const isRated = hasWeedMethodRatings(draft.methodRatings, method)
                    return (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setActiveMethod(method)}
                        className={cn(
                          "rounded-xl border px-3 py-2 text-left transition-all",
                          style,
                          isActive ? "ring-2 ring-white/40 shadow-[0_0_16px_rgba(255,255,255,0.18)]" : "opacity-80",
                          !isRated && "border-dashed opacity-60"
                        )}
                      >
                        <div className="text-xs font-semibold">{label}</div>
                        <div className={cn("text-[9px] uppercase tracking-[0.2em]", isRated ? "text-emerald-300" : "text-muted-foreground")}>
                          {isRated ? "Rated" : "Unrated"}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </CardContent>
            </Card>

            <Card className="border border-white/10 bg-black/60">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Personal score</div>
                <div className="flex items-center justify-between">
                  <div className="text-lg font-semibold">{activeMethodLabel}</div>
                  <div className={cn("text-2xl font-semibold", getWeedPersonalTone(personalAvg))}>{personalScore ?? "—"}</div>
                </div>
                <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                  {hasActiveRatings ? "/10" : "Unrated"}
                </div>
                <div className="rounded-xl border border-white/10 bg-black/70 p-4 text-xs text-muted-foreground">
                  Personal score is the average of Effects, Flavor, Comfort + Side Effects, Potency + Control, and Value.
                </div>
                <div className="space-y-3">
                  {[
                    { key: "effects", label: "Effects" },
                    { key: "flavor", label: "Flavor" },
                    { key: "comfortSideEffects", label: "Comfort + Side Effects" },
                    { key: "potencyControl", label: "Potency + Control" },
                    { key: "value", label: "Value" },
                  ].map((row) => (
                    <div key={row.key} className="flex items-center justify-between gap-3">
                      <span className="text-sm text-muted-foreground">{row.label}</span>
                      <StarRating
                        value={activeRatings[row.key as keyof WeedRatings] ?? null}
                        onChange={isEditing ? (next) => updateRatings(row.key as keyof WeedRatings, next) : undefined}
                        size="sm"
                      />
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="border border-white/10 bg-black/60">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Enjoyment</div>
                <div className="flex items-center justify-between">
                  <div className="text-lg font-semibold">Enjoyment grade</div>
                  <div className={cn("text-2xl font-semibold", getWeedEnjoymentTone(enjoymentGrade))}>
                    {enjoymentGrade ?? "—"}
                  </div>
                </div>
                {isEditing && (
                  <Select
                    value={enjoymentGrade ?? "none"}
                    onValueChange={(value) => updateDraft("enjoymentGrade", value === "none" ? null : (value as WeedEnjoymentGrade))}
                  >
                    <SelectTrigger className="h-9 bg-black/80 border-white/10">
                      <SelectValue placeholder="Select grade" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      {WEED_ENJOYMENT_GRADES.map((grade) => (
                        <SelectItem key={grade} value={grade}>
                          {grade}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </CardContent>
            </Card>

            {hasQualityRatings && (
              <Card className="border border-white/10 bg-black/60">
                <CardContent className="p-4 sm:p-6 space-y-4">
                  <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Type-specific</div>
                  <div className="space-y-3">
                    {qualityRows.filter((row) => row.show).map((row) => (
                      <div key={row.key} className="flex items-center justify-between gap-3">
                        <span className="text-sm text-muted-foreground">{row.label}</span>
                        <StarRating
                          value={draft[row.key] ?? null}
                          onChange={isEditing ? (next) => updateQuality(row.key, next) : undefined}
                          size="sm"
                        />
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            <Card className="border border-white/10 bg-black/60">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Terpenes</div>
                {selectedTerpenes.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {visibleTerpenes.map((terpene) => (
                      <button
                        key={terpene.id}
                        type="button"
                        onClick={isEditing ? () => toggleSelection(terpene.id, selectedTerpeneIds, setSelectedTerpeneIds) : undefined}
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                          "border-emerald-400/40 text-emerald-200 bg-emerald-500/10",
                          isEditing ? "hover:border-emerald-300" : "cursor-default"
                        )}
                      >
                        {terpene.name}
                      </button>
                    ))}
                    {extraTerpeneCount > 0 && (
                      <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-muted-foreground">
                        +{extraTerpeneCount}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="text-xs text-muted-foreground">No terpenes yet.</div>
                )}

                {isEditing && (
                  <>
                    <Input
                      value={terpeneQuery}
                      onChange={(event) => setTerpeneQuery(event.target.value)}
                      placeholder="Search terpenes"
                      className="h-9 bg-black/80 border-white/10"
                    />
                    {terpeneQuery.trim() ? (
                      <div className="max-h-48 space-y-2 overflow-y-auto rounded-xl border border-white/10 bg-black/70 p-3">
                        {filteredTerpenes.length === 0 ? (
                          <div className="text-xs text-muted-foreground">No terpenes match your search.</div>
                        ) : (
                          filteredTerpenes.map((terpene) => {
                            const selected = selectedTerpeneIds.includes(terpene.id)
                            return (
                              <div key={terpene.id} className="flex items-center gap-2">
                                <Checkbox
                                  id={`terpene-${terpene.id}`}
                                  checked={selected}
                                  onCheckedChange={() => toggleSelection(terpene.id, selectedTerpeneIds, setSelectedTerpeneIds)}
                                  className="border-white/20 data-[state=checked]:bg-emerald-500/20 data-[state=checked]:text-emerald-200"
                                />
                                <label htmlFor={`terpene-${terpene.id}`} className="text-sm text-muted-foreground cursor-pointer">
                                  {terpene.name}
                                </label>
                              </div>
                            )
                          })
                        )}
                      </div>
                    ) : (
                      <div className="text-xs text-muted-foreground">Search to add terpenes.</div>
                    )}
                    <div className="flex items-center gap-2">
                      <Input
                        value={newTerpeneName}
                        onChange={(event) => setNewTerpeneName(event.target.value)}
                        placeholder="Add terpene"
                        className="h-9 bg-black/80 border-white/10"
                      />
                      <Button variant="ghost" size="sm" className="border border-white/10 bg-black/70" onClick={handleAddTerpene}>
                        Add
                      </Button>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            <Card className="border border-white/10 bg-black/60">
              <CardContent className="p-4 sm:p-6 space-y-4">
                <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Context tags</div>
                {selectedTags.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {visibleTags.map((tag) => (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={isEditing ? () => toggleSelection(tag.id, selectedTagIds, setSelectedTagIds) : undefined}
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                          "border-[hsl(var(--magenta))] text-[hsl(var(--magenta))] bg-white/5",
                          isEditing ? "hover:text-white" : "cursor-default"
                        )}
                      >
                        {tag.name}
                      </button>
                    ))}
                    {extraTagCount > 0 && (
                      <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-muted-foreground">
                        +{extraTagCount}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="text-xs text-muted-foreground">No tags yet.</div>
                )}
                {isEditing && (
                  <>
                    <Input
                      value={tagQuery}
                      onChange={(event) => setTagQuery(event.target.value)}
                      placeholder="Search tags"
                      className="h-9 bg-black/80 border-white/10"
                    />
                    {tagQuery.trim() ? (
                      <div className="max-h-48 space-y-2 overflow-y-auto rounded-xl border border-white/10 bg-black/70 p-3">
                        {filteredTags.length === 0 ? (
                          <div className="text-xs text-muted-foreground">No tags match your search.</div>
                        ) : (
                          filteredTags.map((tag) => {
                            const selected = selectedTagIds.includes(tag.id)
                            return (
                              <div key={tag.id} className="flex items-center gap-2">
                                <Checkbox
                                  id={`tag-${tag.id}`}
                                  checked={selected}
                                  onCheckedChange={() => toggleSelection(tag.id, selectedTagIds, setSelectedTagIds)}
                                  className="border-white/20 data-[state=checked]:bg-[hsl(var(--magenta))]/20 data-[state=checked]:text-[hsl(var(--magenta))]"
                                />
                                <label htmlFor={`tag-${tag.id}`} className="text-sm text-muted-foreground cursor-pointer">
                                  {tag.name}
                                </label>
                              </div>
                            )
                          })
                        )}
                      </div>
                    ) : (
                      <div className="text-xs text-muted-foreground">Search to add tags.</div>
                    )}
                    <div className="flex items-center gap-2">
                      <Input
                        value={newTagName}
                        onChange={(event) => setNewTagName(event.target.value)}
                        placeholder="Add tag"
                        className="h-9 bg-black/80 border-white/10"
                      />
                      <Button variant="ghost" size="sm" className="border border-white/10 bg-black/70" onClick={handleAddTag}>
                        Add
                      </Button>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            <div className="flex flex-col gap-3">
              {isEditing && (
                <Button className="w-full gap-2" onClick={handleSave} disabled={isSaving}>
                  <Save className="h-4 w-4" />
                  {isSaving ? "Saving..." : "Save entry"}
                </Button>
              )}
              {!isNew && (
                <Button variant="ghost" className="w-full border border-white/10 bg-black/70 text-red-200" onClick={handleDelete} disabled={isSaving}>
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete entry
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
