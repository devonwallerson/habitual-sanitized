"use client"

import { useEffect, useMemo, useState } from "react"
import { Building2, Dumbbell, Plus, Star } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  getGyms,
  updateGym,
  upsertGymWithPlace,
  type AmenityKey,
  type GymAmenities,
  type GymRow,
} from "@/app/actions/gyms"
import { LocationPicker } from "@/components/location-picker"
import {
  emitGymUpserted,
  emitPlaceCreated,
  subscribeGymUpserted,
} from "@/lib/picker-events"

interface GymPickerProps {
  value: string | null
  onChange: (nextValue: string | null) => void
  variant?: "default" | "daily" | "fitness"
  presentation?: "modal" | "inline"
}

type BrandGroup = {
  key: string
  label: string
  gyms: GymRow[]
}

const INDEPENDENT_BRAND_KEY = "__independent__"
const ALL_BRANDS_KEY = "__all__"

const normalizeBrandKey = (value: string | null | undefined) => {
  const trimmed = (value ?? "").trim()
  return trimmed.length > 0 ? trimmed.toLowerCase() : INDEPENDENT_BRAND_KEY
}

const toBrandLabel = (value: string | null | undefined) => {
  const trimmed = (value ?? "").trim()
  return trimmed.length > 0 ? trimmed : "Independent"
}

const upsertGymList = (current: GymRow[], incoming: GymRow) => {
  const next = current.some((gym) => gym.id === incoming.id)
    ? current.map((gym) => (gym.id === incoming.id ? incoming : gym))
    : [...current, incoming]
  return next.sort((a, b) => a.name.localeCompare(b.name))
}

export function GymPicker({
  value,
  onChange,
  variant = "fitness",
  presentation = "modal",
}: GymPickerProps) {
  const isInlinePresentation = presentation === "inline"
  const [gyms, setGyms] = useState<GymRow[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [name, setName] = useState("")
  const [brand, setBrand] = useState("")
  const [existingPoiIds, setExistingPoiIds] = useState<string[]>([])
  const [parentPlaceIds, setParentPlaceIds] = useState<string[]>([])
  const [createPoiName, setCreatePoiName] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const [amenities, setAmenities] = useState<GymAmenities | null>(null)
  const [selectedBrandKey, setSelectedBrandKey] = useState(ALL_BRANDS_KEY)

  useEffect(() => {
    async function loadGyms() {
      setIsLoading(true)
      try {
        const data = await getGyms()
        setGyms(data)
      } catch (error) {
        console.error("Error loading gyms:", error)
      } finally {
        setIsLoading(false)
      }
    }

    loadGyms()

    const unsubscribe = subscribeGymUpserted((gym) => {
      setGyms((prev) => upsertGymList(prev, gym))
    })
    return () => {
      unsubscribe()
    }
  }, [])

  const groupedByBrand = useMemo<BrandGroup[]>(() => {
    const groups = new Map<string, BrandGroup>()
    gyms.forEach((gym) => {
      const key = normalizeBrandKey(gym.brand)
      const existing = groups.get(key)
      if (existing) {
        existing.gyms.push(gym)
        return
      }
      groups.set(key, {
        key,
        label: toBrandLabel(gym.brand),
        gyms: [gym],
      })
    })

    return Array.from(groups.values())
      .map((group) => ({
        ...group,
        gyms: [...group.gyms].sort((a, b) => a.name.localeCompare(b.name)),
      }))
      .sort((a, b) => {
        if (a.key === INDEPENDENT_BRAND_KEY) return 1
        if (b.key === INDEPENDENT_BRAND_KEY) return -1
        return a.label.localeCompare(b.label)
      })
  }, [gyms])

  const selectedGym = useMemo(() => gyms.find((gym) => gym.id === value) ?? null, [gyms, value])

  const visibleGymOptions = useMemo(() => {
    if (selectedBrandKey === ALL_BRANDS_KEY) {
      return groupedByBrand.flatMap((group) =>
        group.gyms.map((gym) => ({
          gym,
          label: gym.name,
        }))
      )
    }
    const group = groupedByBrand.find((entry) => entry.key === selectedBrandKey)
    if (!group) return []
    return group.gyms.map((gym) => ({ gym, label: gym.name }))
  }, [groupedByBrand, selectedBrandKey])

  const resetEditor = () => {
    setName("")
    setBrand("")
    setExistingPoiIds([])
    setParentPlaceIds([])
    setCreatePoiName("")
    setAmenities(null)
    setIsEditing(false)
  }

  const openCreate = () => {
    resetEditor()
    setIsOpen(true)
  }

  const openEdit = () => {
    if (!value) return
    const gym = gyms.find((item) => item.id === value)
    if (!gym) return
    setName(gym.name)
    setBrand(gym.brand ?? "")
    setExistingPoiIds(gym.place_id ? [gym.place_id] : [])
    setParentPlaceIds([])
    setCreatePoiName(gym.name)
    setAmenities(gym.amenities ?? null)
    setIsEditing(true)
    setIsOpen(true)
  }

  const handleSave = async () => {
    if (!name.trim()) return
    if (!isEditing && !existingPoiIds[0] && !parentPlaceIds[0]) return
    setIsSaving(true)
    try {
      if (isEditing && value) {
        await updateGym({
          id: value,
          name,
          brand,
          placeId: existingPoiIds[0] ?? null,
          amenities,
        })
        setGyms((prev) =>
          upsertGymList(prev, {
            id: value,
            name: name.trim(),
            brand: brand.trim() || null,
            place_id: existingPoiIds[0] ?? null,
            amenities: amenities ?? null,
          })
        )
      } else {
        const parentPlaceId = parentPlaceIds[0] ?? null
        const existingPoiId = existingPoiIds[0] ?? null
        const created = await upsertGymWithPlace({
          gymName: name,
          brand,
          existingPoiId: existingPoiId ?? undefined,
          parentPlaceId: parentPlaceId ?? undefined,
          createPoi:
            !existingPoiId && parentPlaceId
              ? {
                  name: createPoiName.trim() || name.trim(),
                  parentId: parentPlaceId,
                }
              : undefined,
          amenities,
        })
        setGyms((prev) => upsertGymList(prev, created.gym))
        emitGymUpserted(created.gym)
        if (created.place) {
          emitPlaceCreated(created.place)
        }
        onChange(created.gym.id)
      }
      setIsOpen(false)
      resetEditor()
    } catch (error) {
      console.error("Error saving gym:", error)
    } finally {
      setIsSaving(false)
    }
  }

  const amenityOptions: { key: AmenityKey; label: string }[] = [
    { key: "pool", label: "Pool" },
    { key: "sauna", label: "Sauna" },
    { key: "hot_tub", label: "Hot tub" },
  ]

  const computeGymScore = (data: GymAmenities | null) => {
    const ratings: number[] = []
    if (typeof data?.vibes_rating === "number") ratings.push(data.vibes_rating)
    if (typeof data?.equipment_rating === "number") ratings.push(data.equipment_rating)
    if (typeof data?.cleanliness_rating === "number") ratings.push(data.cleanliness_rating)
    amenityOptions.forEach((amenity) => {
      const entry = data?.amenities?.[amenity.key]
      if (amenity.key === "sauna") return
      if (entry?.enabled && typeof entry.rating === "number") {
        ratings.push(entry.rating)
      }
    })
    const saunaEntry = data?.amenities?.sauna
    const hasSauna = Boolean(saunaEntry?.enabled)
    const saunaRating = hasSauna ? saunaEntry?.rating ?? 0 : 0
    const hasPool = Boolean(data?.amenities?.pool?.enabled)
    const hasHotTub = Boolean(data?.amenities?.hot_tub?.enabled)
    if (ratings.length === 0 && !hasSauna && !hasPool && !hasHotTub) return null
    const avg = ratings.length > 0 ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length : 0
    const base = avg * 1.8
    const bonus = (hasPool ? 0.3 : 0) + (hasHotTub ? 0.3 : 0)
    const saunaBonus = Math.min(1, Math.max(0, saunaRating / 5))
    const cap = 9 + saunaBonus
    return Math.min(cap, Number((base + bonus + saunaBonus).toFixed(1)))
  }

  const getAmenityState = (key: AmenityKey) => {
    const entry = amenities?.amenities?.[key]
    return {
      enabled: Boolean(entry?.enabled),
      rating: entry?.rating ?? null,
    }
  }

  const updateAmenity = (key: AmenityKey, next: { enabled?: boolean; rating?: number | null }) => {
    setAmenities((prev) => {
      const current = prev?.amenities ?? {}
      const existing = current[key] ?? { enabled: false }
      return {
        ...(prev ?? {}),
        amenities: {
          ...current,
          [key]: {
            ...existing,
            enabled: next.enabled ?? existing.enabled,
            rating: next.rating ?? existing.rating ?? null,
          },
        },
      }
    })
  }

  const updateRating = (key: "vibes" | "equipment" | "cleanliness", rating: number | null) => {
    setAmenities((prev) => ({
      ...(prev ?? {}),
      [`${key}_rating`]: rating,
    }))
  }

  const renderStars = (value: number | null | undefined, onChange: (next: number | null) => void) => {
    const current = typeof value === "number" ? value : 0
    const handleClick = (star: number, clicks: number) => {
      if (clicks === 1) {
        onChange(star === current ? null : star)
        return
      }
      onChange(star - 0.5)
    }
    return (
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = Math.min(Math.max(current - (star - 1), 0), 1)
          return (
            <div key={star} className="relative h-4 w-4">
              <Star className="h-4 w-4 text-muted-foreground/30" />
              <div className="absolute inset-0 overflow-hidden" style={{ width: `${filled * 100}%` }}>
                <Star className="h-4 w-4 fill-emerald-400 text-emerald-400" />
              </div>
              <button
                type="button"
                className="absolute inset-0"
                onClick={(event) => handleClick(star, event.detail)}
                aria-label={`Set rating to ${star} stars`}
              />
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <Label className="text-xs font-medium text-muted-foreground">Gym</Label>
      <div className="grid gap-2 sm:grid-cols-[170px_minmax(220px,1fr)_auto_auto] sm:items-center">
        <Select value={selectedBrandKey} onValueChange={setSelectedBrandKey}>
          <SelectTrigger className="h-9">
            <SelectValue placeholder="Brand" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_BRANDS_KEY}>All brands</SelectItem>
            {groupedByBrand.map((group) => (
              <SelectItem key={group.key} value={group.key}>
                {group.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={value ?? "none"}
          onValueChange={(next) => onChange(next === "none" ? null : next)}
        >
          <SelectTrigger className="h-9">
            <SelectValue placeholder={isLoading ? "Loading gyms..." : "Select gym"} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No gym</SelectItem>
            {visibleGymOptions.map((option) => (
              <SelectItem key={option.gym.id} value={option.gym.id}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button type="button" variant="outline" size="sm" onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Add gym
        </Button>
        {value ? (
          <Button type="button" variant="ghost" size="sm" onClick={openEdit}>
            Edit
          </Button>
        ) : (
          <div />
        )}
      </div>
      {selectedGym ? (
        <div className="rounded-md border border-white/10 bg-black/50 px-3 py-2 text-[11px] text-muted-foreground">
          <div className="inline-flex items-center gap-1 text-sm text-foreground">
            <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
            {selectedGym.name}
          </div>
          {selectedGym.brand?.trim() ? (
            <div className="mt-1 text-[11px] text-muted-foreground">{selectedGym.brand.trim()}</div>
          ) : null}
        </div>
      ) : null}

      {isOpen && (
        <>
          {!isInlinePresentation ? (
            <div className="fixed inset-0 z-[70] bg-black/30 backdrop-blur-sm" onClick={() => setIsOpen(false)} />
          ) : null}
          <div
            className={
              isInlinePresentation
                ? "rounded-xl border border-white/10 bg-[#0b0b0b] p-3 shadow-xl"
                : "fixed left-1/2 top-1/2 z-[80] w-[92vw] max-w-2xl -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/10 bg-[#0b0b0b] p-4 shadow-2xl"
            }
          >
            <div className="flex items-center gap-2 text-sm font-medium">
              <Dumbbell className="h-4 w-4" />
              {isEditing ? "Edit gym" : "Add a gym"}
            </div>
            <div className="mt-3 space-y-3 max-h-[75vh] overflow-y-auto pr-1">
              <div className="space-y-2">
                <Label htmlFor="gym-name">Gym name</Label>
                <Input
                  id="gym-name"
                  value={name}
                  onChange={(e) => {
                    const next = e.target.value
                    setName(next)
                    if (!createPoiName.trim()) {
                      setCreatePoiName(next)
                    }
                  }}
                  placeholder="Crunch Fitness - Springfield"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="gym-brand">Brand (optional)</Label>
                <Input
                  id="gym-brand"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="Crunch Fitness"
                />
              </div>
              <div className="space-y-2">
                <Label>Attach existing gym POI (optional)</Label>
                <LocationPicker
                  variant={variant}
                  mode="single"
                  presentation="inline"
                  selectedIds={existingPoiIds}
                  onSelectionChange={(ids) => {
                    setExistingPoiIds(ids)
                    if (ids.length > 0) {
                      setParentPlaceIds([])
                    }
                  }}
                  placeholder="Search for an existing gym POI"
                  allowedTypes={["poi"]}
                  enablePoiDetails={false}
                  allowAutoGymProfile={false}
                />
              </div>
              {!isEditing && (
                <>
                  <div className="text-xs text-muted-foreground">or create one</div>
                  <div className="space-y-2">
                    <Label>Parent place for new gym POI</Label>
                    <LocationPicker
                      variant={variant}
                      mode="single"
                      presentation="inline"
                      selectedIds={parentPlaceIds}
                      onSelectionChange={(ids) => {
                        setParentPlaceIds(ids)
                        if (ids.length > 0) {
                          setExistingPoiIds([])
                        }
                      }}
                      placeholder="City, borough, neighborhood, or state"
                      allowedTypes={["city", "borough", "neighborhood", "state"]}
                      allowAutoGymProfile={false}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="gym-poi-name">New gym POI name</Label>
                    <Input
                      id="gym-poi-name"
                      value={createPoiName}
                      onChange={(e) => setCreatePoiName(e.target.value)}
                      placeholder="Crunch Fitness - Springfield"
                    />
                  </div>
                </>
              )}
              <div className="space-y-2">
                <Label>Amenities</Label>
                <div className="space-y-2">
                  {amenityOptions.map((amenity) => {
                    const state = getAmenityState(amenity.key)
                    return (
                      <div key={amenity.key} className="flex items-center justify-between gap-3 rounded-md border border-border/60 px-3 py-2">
                        <label className="flex items-center gap-2 text-sm text-muted-foreground">
                          <input
                            type="checkbox"
                            checked={state.enabled}
                            onChange={(event) => updateAmenity(amenity.key, { enabled: event.target.checked })}
                          />
                          {amenity.label}
                        </label>
                        {state.enabled && renderStars(state.rating, (next) => updateAmenity(amenity.key, { rating: next }))}
                      </div>
                    )
                  })}
                </div>
              </div>
              <div className="space-y-2">
                <Label>Vibes</Label>
                {renderStars(amenities?.vibes_rating ?? null, (next) => updateRating("vibes", next))}
              </div>
              <div className="space-y-2">
                <Label>Equipment</Label>
                {renderStars(amenities?.equipment_rating ?? null, (next) => updateRating("equipment", next))}
              </div>
              <div className="space-y-2">
                <Label>Cleanliness</Label>
                {renderStars(amenities?.cleanliness_rating ?? null, (next) => updateRating("cleanliness", next))}
              </div>
              <div className="flex items-center justify-between rounded-md border border-border/60 px-3 py-2 text-xs text-muted-foreground">
                <span>Gym score</span>
                <span className="text-sm font-semibold text-foreground">
                  {computeGymScore(amenities) ?? "—"}
                </span>
              </div>
              {!isEditing ? (
                <div className="rounded-md border border-white/10 bg-black/50 px-3 py-2 text-xs text-muted-foreground">
                  Exact duplicate gyms (brand + name + parent place) are reused automatically.
                </div>
              ) : null}
            </div>
            <div className="mt-4 flex items-center justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setIsOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleSave}
                disabled={isSaving || !name.trim() || (!isEditing && !existingPoiIds[0] && !parentPlaceIds[0])}
              >
                {isSaving ? "Saving..." : "Save gym"}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
