"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Check, ChevronLeft, ChevronRight, Crown, MapPin, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import PlaceBadges from "@/components/places/place-badges"
import PlaceCover from "@/components/places/place-cover"
import PlaceScoreEditor from "@/components/places/place-score-editor"
import { StarRating } from "@/components/star-rating"
import { cn } from "@/lib/utils"
import { createPlace, getPlaces, type PlaceRow } from "@/app/actions/places"
import { createGym, type AmenityKey, type GymAmenities } from "@/app/actions/gyms"
import {
  CITY_TYPE_OPTIONS,
  PLACE_PARENT_RULES,
  POI_SUBTYPE_OPTIONS,
  isValidParentType,
  type CityType,
  type PlaceType,
  type PoiSubtype,
  type ResidencyStatus,
} from "@/lib/places"
import {
  emitGymUpserted,
  emitPlaceCreated,
  subscribePlaceCreated,
} from "@/lib/picker-events"
import { ATLAS_EYEBROW, ATLAS_PANEL, ATLAS_PANEL_MUTED, formatPlaceTypeLabel, formatPoiSubtypeLabel } from "@/lib/place-atlas"
import { EMPTY_PLACE_AI_VALUES } from "@/lib/place-ai"

const PLACE_TYPES: { value: PlaceType; label: string }[] = [
  { value: "country", label: "Country" },
  { value: "state", label: "State" },
  { value: "county", label: "County" },
  { value: "borough", label: "Borough" },
  { value: "city", label: "City" },
  { value: "neighborhood", label: "Neighborhood" },
  { value: "poi", label: "Point of interest" },
]

const RESIDENCY_OPTIONS: { value: ResidencyStatus; label: string }[] = [
  { value: "current", label: "Live (current)" },
  { value: "previous", label: "Previously lived" },
]
const GYM_AMENITIES: { key: AmenityKey; label: string }[] = [
  { key: "pool", label: "Pool" },
  { key: "sauna", label: "Sauna" },
  { key: "hot_tub", label: "Hot tub" },
]

const SEARCH_FILTERS = [
  { id: "all", label: "All" },
  { id: "city", label: "Cities" },
  { id: "state", label: "States" },
  { id: "poi", label: "Places" },
] as const

const CREATE_FIELD_CLASS = "h-10 rounded-[16px] border-white/10 bg-black/35 text-white placeholder:text-white/32"
const CREATE_TEXTAREA_CLASS = "min-h-[100px] rounded-[18px] border-white/10 bg-black/35 text-white placeholder:text-white/32"

type SearchFilterId = (typeof SEARCH_FILTERS)[number]["id"]

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

const stripLocationSuffix = (rawName: string, context: string | null) => {
  const name = rawName.trim()
  if (!context) return name
  const trimmedContext = context.trim()
  if (!trimmedContext) return name
  const escaped = escapeRegex(trimmedContext)
  const withDelimiter = new RegExp(`(?:\\s*[,-]\\s*)${escaped}$`, "i")
  const exact = new RegExp(`${escaped}$`, "i")
  let next = name.replace(withDelimiter, "").trim()
  if (next === name) {
    next = name.replace(exact, "").trim()
  }
  return next.replace(/[,\s-]+$/, "").trim() || name
}

interface LocationPickerProps {
  selectedIds: string[]
  onSelectionChange: (nextIds: string[]) => void
  mode?: "multi" | "single"
  placeholder?: string
  allowedTypes?: PlaceType[]
  enablePoiDetails?: boolean
  allowAutoGymProfile?: boolean
  variant?: "default" | "daily" | "fitness" | "travel"
  presentation?: "modal" | "inline"
}

export function LocationPicker({
  selectedIds,
  onSelectionChange,
  mode = "multi",
  placeholder = "Add locations",
  allowedTypes,
  enablePoiDetails = false,
  allowAutoGymProfile = true,
  variant = "default",
  presentation = "modal",
}: LocationPickerProps) {
  const isSearchFirstVariant = variant === "daily" || variant === "fitness" || variant === "travel"
  const isInlinePresentation = presentation === "inline"
  const [places, setPlaces] = useState<PlaceRow[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState("")
  const [browseMode, setBrowseMode] = useState(!isSearchFirstVariant)
  const [searchFilter, setSearchFilter] = useState<SearchFilterId>("all")
  const [currentParentId, setCurrentParentId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [showCreate, setShowCreate] = useState(false)
  const [newName, setNewName] = useState("")
  const defaultType = (allowedTypes?.[0] ?? (variant === "fitness" ? "poi" : "city")) as PlaceType
  const [newType, setNewType] = useState<PlaceType>(defaultType)
  const [newParentId, setNewParentId] = useState<string | null>(null)
  const [newSummary, setNewSummary] = useState("")
  const [newCityType, setNewCityType] = useState<CityType | null>(null)
  const [newScoreDraft, setNewScoreDraft] = useState(EMPTY_PLACE_AI_VALUES)
  const [isSaving, setIsSaving] = useState(false)
  const allowedTypeSet = useMemo(
    () => (allowedTypes ? new Set<PlaceType>(allowedTypes) : null),
    [allowedTypes]
  )
  const [poiSubtype, setPoiSubtype] = useState<PoiSubtype | null>(null)
  const [airportCode, setAirportCode] = useState("")
  const [utilityGrade, setUtilityGrade] = useState<string | null>(null)
  const [overallRating, setOverallRating] = useState<number | null>(null)
  const [poiNotes, setPoiNotes] = useState("")
  const [residencyStatus, setResidencyStatus] = useState<ResidencyStatus | null>(null)
  const [isOvernight, setIsOvernight] = useState(false)
  const [isFrequent, setIsFrequent] = useState(false)
  const [createGymProfile, setCreateGymProfile] = useState(allowAutoGymProfile)
  const [gymAmenities, setGymAmenities] = useState<GymAmenities | null>(null)

  useEffect(() => {
    if (allowAutoGymProfile) return
    setCreateGymProfile(false)
  }, [allowAutoGymProfile])

  useEffect(() => {
    setBrowseMode(!isSearchFirstVariant)
    setSearchFilter("all")
    if (isSearchFirstVariant) {
      setCurrentParentId(null)
    }
  }, [isSearchFirstVariant])

  useEffect(() => {
    const unsubscribePlaceCreated = subscribePlaceCreated((place) => {
      setPlaces((prev) => {
        if (prev.some((item) => item.id === place.id)) return prev
        return [...prev, place].sort((a, b) => a.name.localeCompare(b.name))
      })
    })
    return () => {
      unsubscribePlaceCreated()
    }
  }, [])

  const placeMap = useMemo(() => {
    const map = new Map<string, PlaceRow>()
    places.forEach((place) => map.set(place.id, place))
    return map
  }, [places])

  const childrenByParent = useMemo(() => {
    const map = new Map<string, PlaceRow[]>()
    const rootKey = "__root__"
    places.forEach((place) => {
      const key = place.parent_id ?? rootKey
      if (!map.has(key)) {
        map.set(key, [])
      }
      map.get(key)?.push(place)
    })
    map.forEach((list) => {
      list.sort((a, b) => a.name.localeCompare(b.name))
    })
    return map
  }, [places])

  const currentParentLabel = currentParentId ? placeMap.get(currentParentId)?.name : "All places"
  const breadcrumb = useMemo(() => {
    if (!currentParentId) return ["All places"]
    const path: string[] = []
    let cursor: PlaceRow | undefined = placeMap.get(currentParentId)
    const visited = new Set<string>()
    while (cursor && !visited.has(cursor.id)) {
      path.unshift(cursor.name)
      visited.add(cursor.id)
      cursor = cursor.parent_id ? placeMap.get(cursor.parent_id) : undefined
    }
    return ["All places", ...path]
  }, [currentParentId, placeMap])
  const filteredPlaces = useMemo(() => {
    const query = search.trim().toLowerCase()
    const source = places.filter((place) => {
      if (allowedTypeSet && !allowedTypeSet.has(place.place_type)) {
        return false
      }
      if (searchFilter !== "all" && place.place_type !== searchFilter) {
        return false
      }
      return true
    })

    if (isSearchFirstVariant && !browseMode) {
      const ranked = source
        .map((place) => {
          const name = place.name.toLowerCase()
          const airportCode = place.airport_code?.toLowerCase() ?? ""
          const subtype = place.poi_subtype?.toLowerCase() ?? ""
          const lineageText = (() => {
            const tokens = [name]
            let cursor: PlaceRow | undefined = place
            const visited = new Set<string>()
            while (cursor?.parent_id) {
              if (visited.has(cursor.parent_id)) break
              const parent = placeMap.get(cursor.parent_id)
              if (!parent) break
              tokens.push(parent.name.toLowerCase())
              visited.add(parent.id)
              cursor = parent
            }
            return tokens.join(" ")
          })()
          const hasQuery = query.length > 0
          if (hasQuery) {
            const queryMatch =
              lineageText.includes(query) || airportCode.includes(query) || subtype.includes(query)
            if (!queryMatch) {
              return { place, score: Number.NEGATIVE_INFINITY }
            }
          }
          let score = 0
          if (place.place_type === "city") score += variant === "travel" ? 36 : 30
          if (place.place_type === "state") score += variant === "travel" ? 18 : 24
          if (place.place_type === "poi") score += variant === "travel" ? 24 : 20
          if (place.place_type === "neighborhood") score += variant === "travel" ? 20 : 18
          if (place.place_type === "borough") score += variant === "travel" ? 16 : 14
          if (place.place_type === "country") score += 6
          if (place.poi_subtype === "gym" && variant === "fitness") score += 20
          if (variant === "travel") {
            if (place.poi_subtype === "airport") score += 36
            if (place.poi_subtype === "hotel" || place.poi_subtype === "airbnb" || place.poi_subtype === "house") {
              score += 26
            }
            if (
              place.poi_subtype === "beach" ||
              place.poi_subtype === "park" ||
              place.poi_subtype === "national_park" ||
              place.poi_subtype === "restaurant" ||
              place.poi_subtype === "cafe"
            ) {
              score += 16
            }
          }
          if (place.is_frequent) score += 8
          if (place.is_overnight) score += 3
          if (query.length > 0) {
            if (name.startsWith(query)) score += 120
            else if (name.includes(query)) score += 80
            else if (lineageText.includes(query)) score += 56
            if (airportCode.startsWith(query)) score += 40
            if (subtype.includes(query)) score += 16
          }
          return { place, score }
        })
        .filter((entry) => Number.isFinite(entry.score))
        .sort((a, b) => {
          const byScore = b.score - a.score
          if (byScore !== 0) return byScore
          return a.place.name.localeCompare(b.place.name)
        })
        .map((entry) => entry.place)
      return query ? ranked : ranked.slice(0, 40)
    }

    if (query) {
      const matches = source.filter((place) => {
        const nameMatch = place.name.toLowerCase().includes(query)
        const airportMatch = place.airport_code?.toLowerCase().includes(query) ?? false
        const lineageMatch = (() => {
          let cursor: PlaceRow | undefined = place
          const visited = new Set<string>()
          while (cursor?.parent_id) {
            if (visited.has(cursor.parent_id)) break
            const parent = placeMap.get(cursor.parent_id)
            if (!parent) break
            if (parent.name.toLowerCase().includes(query)) return true
            visited.add(parent.id)
            cursor = parent
          }
          return false
        })()
        return nameMatch || airportMatch || lineageMatch
      })
      return matches
    }

    const key = currentParentId ?? "__root__"
    const scoped = childrenByParent.get(key) ?? []
    return allowedTypeSet ? scoped.filter((place) => allowedTypeSet.has(place.place_type)) : scoped
  }, [
    allowedTypeSet,
    browseMode,
    childrenByParent,
    currentParentId,
    isSearchFirstVariant,
    places,
    placeMap,
    search,
    searchFilter,
    variant,
  ])

  const getAncestorChain = useCallback((placeId: string) => {
    const chain: PlaceRow[] = []
    let cursor = placeMap.get(placeId)
    const visited = new Set<string>()
    while (cursor && !visited.has(cursor.id)) {
      chain.unshift(cursor)
      visited.add(cursor.id)
      cursor = cursor.parent_id ? placeMap.get(cursor.parent_id) : undefined
    }
    return chain
  }, [placeMap])

  const getLocationParts = useCallback(
    (place: PlaceRow) => {
      const chain = getAncestorChain(place.id)
      return {
        country: [...chain].reverse().find((item) => item.place_type === "country")?.name ?? null,
        state: [...chain].reverse().find((item) => item.place_type === "state")?.name ?? null,
        city: [...chain].reverse().find((item) => item.place_type === "city")?.name ?? null,
        borough: [...chain].reverse().find((item) => item.place_type === "borough")?.name ?? null,
      }
    },
    [getAncestorChain]
  )

  const getPlaceTitle = useCallback(
    (place: PlaceRow) => {
      if (place.place_type !== "poi") return place.name
      const parts = getLocationParts(place)
      const boroughCityState = [parts.borough, parts.city, parts.state].filter(Boolean).join(", ")
      const cityState = [parts.city, parts.state].filter(Boolean).join(", ")
      const stripOrder = [boroughCityState, cityState].filter(Boolean)
      return stripOrder.reduce((name, suffix) => stripLocationSuffix(name, suffix), place.name)
    },
    [getLocationParts]
  )

  const getPlaceContextLine = useCallback(
    (place: PlaceRow) => {
      const parts = getLocationParts(place)
      if (place.place_type === "poi" || place.place_type === "neighborhood") {
        return [parts.city ?? parts.borough, parts.state].filter(Boolean).join(", ") || null
      }
      if (place.place_type === "borough") {
        return [parts.city, parts.state].filter(Boolean).join(", ") || null
      }
      if (place.place_type === "city") {
        return [parts.state, parts.country].filter(Boolean).join(", ") || null
      }
      if (place.place_type === "state") {
        return parts.country
      }
      if (place.place_type === "county") {
        return [parts.state, parts.country].filter(Boolean).join(", ") || null
      }
      return null
    },
    [getLocationParts]
  )

  const getLocationLabel = useCallback(
    (place: PlaceRow) => {
      const title = getPlaceTitle(place)
      const contextLine = getPlaceContextLine(place)
      if (!contextLine) return title
      return `${title}, ${contextLine}`
    },
    [getPlaceContextLine, getPlaceTitle]
  )

  const availableSearchFilters = useMemo(() => {
    return allowedTypeSet
      ? SEARCH_FILTERS.filter((filter) => filter.id === "all" || allowedTypeSet.has(filter.id))
      : SEARCH_FILTERS
  }, [allowedTypeSet])

  const isSelectablePlace = (place: PlaceRow) => {
    if (allowedTypeSet && !allowedTypeSet.has(place.place_type)) {
      return false
    }
    if (isSearchFirstVariant) {
      return true
    }
    if (place.place_type === "city") {
      return getAncestorChain(place.id).some((item) => item.place_type === "state")
    }
    if (place.place_type === "neighborhood" || place.place_type === "poi") {
      const chain = getAncestorChain(place.id)
      const hasState = chain.some((item) => item.place_type === "state")
      const hasCity = chain.some((item) => item.place_type === "city")
      return hasState && hasCity
    }
    return false
  }

  const descendantLookup = useMemo(() => {
    const map = new Map<string, Set<string>>()
    const visit = (id: string) => {
      const cached = map.get(id)
      if (cached) return cached
      const ids = new Set<string>([id])
      const children = places.filter((place) => place.parent_id === id)
      children.forEach((child) => {
        visit(child.id).forEach((childId) => ids.add(childId))
      })
      map.set(id, ids)
      return ids
    }
    places.forEach((place) => {
      if (!map.has(place.id)) {
        visit(place.id)
      }
    })
    return map
  }, [places])

  const getInheritedBadges = useCallback((placeId: string) => {
    const place = placeMap.get(placeId)
    if (!place) return { residency: null, overnight: false, frequent: false }
    const base = {
      residency: place.residency_status ?? null,
      overnight: Boolean(place.is_overnight),
      frequent: Boolean(place.is_frequent),
    }
    if (place.place_type === "country") return base
    const ids = descendantLookup.get(placeId)
    if (!ids) return base
    let residency = base.residency
    let overnight = base.overnight
    let frequent = base.frequent
    ids.forEach((id) => {
      if (id === placeId) return
      const child = placeMap.get(id)
      if (!child) return
      if (!residency && child.residency_status) residency = child.residency_status
      if (child.is_overnight) overnight = true
      if (child.is_frequent) frequent = true
    })
    if (place.place_type === "state") {
      return { residency, overnight, frequent: base.frequent }
    }
    if (place.place_type === "county" || place.place_type === "borough") {
      return { residency, overnight, frequent }
    }
    if (place.place_type === "city" || place.place_type === "neighborhood") {
      return { residency, overnight, frequent }
    }
    return base
  }, [descendantLookup, placeMap])

  const selectedLabels = useMemo(() => {
    return selectedIds
      .map((id) => placeMap.get(id))
      .filter(Boolean)
      .map((place) => {
        if (!place) return ""
        const badges = getInheritedBadges(place.id)
        const suffix =
          badges.residency || badges.overnight || badges.frequent ? " 👑" : ""
        return `${getLocationLabel(place)}${suffix}`
      })
  }, [getInheritedBadges, getLocationLabel, placeMap, selectedIds])

  const renderBadges = (placeId: string) => {
    const badges = getInheritedBadges(placeId)
    const items: JSX.Element[] = []
    if (badges.residency === "current") {
      items.push(<Crown key="current" className={cn("h-3.5 w-3.5", "text-amber-400")} />)
    }
    if (badges.residency === "previous") {
      items.push(<Crown key="previous" className={cn("h-3.5 w-3.5", "text-slate-400")} />)
    }
    if (badges.overnight) {
      items.push(<span key="overnight" className="text-xs text-muted-foreground">🌙</span>)
    }
    if (badges.frequent) {
      items.push(
        <span
          key="frequent"
          className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-fuchsia-500/70 text-[10px] text-fuchsia-500"
        >
          ★
        </span>
      )
    }
    return items.length > 0 ? <span className="flex items-center gap-1">{items}</span> : null
  }

  const validParentOptions = useMemo(() => {
    const allowed = PLACE_PARENT_RULES[newType]
    if (allowed.length === 0) return []
    return places.filter((place) => isValidParentType(newType, place.place_type))
  }, [newType, places])

  const createTypeOptions = useMemo(
    () => (allowedTypes?.length ? PLACE_TYPES.filter((option) => allowedTypes.includes(option.value)) : PLACE_TYPES),
    [allowedTypes]
  )
  const createParentPlace = newParentId ? placeMap.get(newParentId) ?? null : null

  const createParentLine = useMemo(() => {
    if (!newParentId) {
      return PLACE_PARENT_RULES[newType].length === 0 ? "Top-level atlas entry" : "Choose where this entry lives in the atlas."
    }
    return getAncestorChain(newParentId)
      .map((item) => item.name)
      .join(" / ")
  }, [getAncestorChain, newParentId, newType])

  const createPreviewTitle = newName.trim() || `New ${formatPlaceTypeLabel(newType)}`
  const createPreviewContext = createParentPlace
    ? `${formatPlaceTypeLabel(newType)} inside ${getLocationLabel(createParentPlace)}`
    : PLACE_PARENT_RULES[newType].length === 0
      ? `${formatPlaceTypeLabel(newType)} at the top level`
      : `Needs a ${PLACE_PARENT_RULES[newType].join(" / ")} parent`

  useEffect(() => {
    if (!allowedTypeSet) return
    if (allowedTypeSet.has(newType)) return
    setNewType(defaultType)
  }, [allowedTypeSet, defaultType, newType])

  useEffect(() => {
    if (availableSearchFilters.some((filter) => filter.id === searchFilter)) return
    setSearchFilter("all")
  }, [availableSearchFilters, searchFilter])

  useEffect(() => {
    if (!newParentId) return
    const parent = placeMap.get(newParentId)
    if (!parent || !isValidParentType(newType, parent.place_type)) {
      setNewParentId(null)
    }
  }, [newParentId, newType, placeMap])

  const resetPoiDetails = useCallback(() => {
    setPoiSubtype(null)
    setAirportCode("")
    setUtilityGrade(null)
    setOverallRating(null)
    setPoiNotes("")
    setResidencyStatus(null)
    setIsOvernight(false)
    setIsFrequent(false)
    setCreateGymProfile(allowAutoGymProfile)
    setGymAmenities(null)
  }, [allowAutoGymProfile])

  useEffect(() => {
    if (newType !== "city" && newType !== "borough") {
      setNewCityType(null)
    }
    if (newType !== "poi") {
      resetPoiDetails()
    }
  }, [newType, resetPoiDetails])

  const resetCreateDraft = useCallback(
    (nextType: PlaceType = defaultType, nextParentId: string | null = isSearchFirstVariant ? null : currentParentId) => {
      setNewName("")
      setNewType(nextType)
      setNewParentId(nextParentId)
      setNewSummary("")
      setNewCityType(null)
      setNewScoreDraft(EMPTY_PLACE_AI_VALUES)
      resetPoiDetails()
    },
    [currentParentId, defaultType, isSearchFirstVariant, resetPoiDetails]
  )

  const handleClose = () => {
    setIsOpen(false)
    setShowCreate(false)
    setSearch("")
    setSearchFilter("all")
    setCurrentParentId(null)
    setBrowseMode(!isSearchFirstVariant)
    resetCreateDraft(defaultType, null)
  }

  const loadPlaces = async () => {
    setIsLoading(true)
    try {
      const data = await getPlaces()
      setPlaces(data)
    } catch (error) {
      console.error("Error loading places:", error)
    } finally {
      setIsLoading(false)
    }
  }

  const updateAmenity = (key: AmenityKey, next: { enabled?: boolean; rating?: number | null }) => {
    setGymAmenities((prev) => {
      const base = prev ?? {}
      const amenities = base.amenities ?? {}
      const existing = amenities[key] ?? { enabled: false }
      const enabled = next.enabled ?? existing.enabled
      return {
        ...base,
        amenities: {
          ...amenities,
          [key]: {
            enabled,
            rating: enabled ? (next.rating ?? existing.rating ?? null) : null,
          },
        },
      }
    })
  }

  const updateGymRating = (field: "vibes" | "equipment" | "cleanliness", rating: number | null) => {
    setGymAmenities((prev) => ({
      ...(prev ?? {}),
      [`${field}_rating`]: rating,
    }))
  }

  const computeGymScore = (data: GymAmenities | null) => {
    const ratings: number[] = []
    if (typeof data?.vibes_rating === "number") ratings.push(data.vibes_rating)
    if (typeof data?.equipment_rating === "number") ratings.push(data.equipment_rating)
    if (typeof data?.cleanliness_rating === "number") ratings.push(data.cleanliness_rating)
    GYM_AMENITIES.forEach((amenity) => {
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

  const toggleSelection = (placeId: string) => {
    const place = placeMap.get(placeId)
    const isSelected = selectedIds.includes(placeId)
    if (place && !isSelectablePlace(place) && !isSelected) return
    if (mode === "single") {
      if (isSelected) {
        onSelectionChange([])
        return
      }
      onSelectionChange([placeId])
      setIsOpen(false)
      return
    }
    if (isSelected) {
      onSelectionChange(selectedIds.filter((id) => id !== placeId))
    } else {
      onSelectionChange(Array.from(new Set([...selectedIds, placeId])))
    }
  }

  const handleOpen = async () => {
    setSearch("")
    setSearchFilter("all")
    setCurrentParentId(null)
    setBrowseMode(!isSearchFirstVariant)
    setIsOpen(true)
    if (places.length === 0) {
      await loadPlaces()
    }
  }

  const handleCreate = async () => {
    if (!newName.trim()) return
    if (PLACE_PARENT_RULES[newType].length > 0 && !newParentId) return
    if (newType === "poi" && !poiSubtype) return
    if (newType === "poi" && poiSubtype === "airport" && !airportCode.trim()) return
    const livabilityGrade = newType === "poi" ? utilityGrade ?? newScoreDraft.livabilityGrade : newScoreDraft.livabilityGrade
    const likeabilityRating =
      newType === "poi" && poiSubtype !== "gym" ? overallRating ?? newScoreDraft.ratingLikeability : newScoreDraft.ratingLikeability
    setIsSaving(true)
    try {
      const created = await createPlace({
        name: newName,
        placeType: newType,
        parentId: newParentId,
        summary: newSummary.trim() || null,
        poiSubtype: newType === "poi" ? poiSubtype : null,
        airportCode: newType === "poi" ? airportCode.trim().toUpperCase() || null : null,
        notes: newType === "poi" ? poiNotes.trim() || null : null,
        livabilityGrade,
        ratingAesthetics: newScoreDraft.ratingAesthetics,
        ratingWalkability: newScoreDraft.ratingWalkability,
        ratingCarFeasibility: newScoreDraft.ratingCarFeasibility,
        ratingSafety: newScoreDraft.ratingSafety,
        ratingTransit: newScoreDraft.ratingTransit,
        ratingVibes: newScoreDraft.ratingVibes,
        ratingLikeability: likeabilityRating,
        ratingAffordability: newScoreDraft.ratingAffordability,
        ratingWeather: newScoreDraft.ratingWeather,
        residencyStatus: newType === "poi" ? residencyStatus : null,
        isOvernight: newType === "poi" ? isOvernight : false,
        isFrequent: newType === "poi" ? isFrequent : false,
        cityType: newType === "city" || newType === "borough" ? newCityType : null,
      })
      emitPlaceCreated(created)
      if (allowAutoGymProfile && newType === "poi" && poiSubtype === "gym" && createGymProfile) {
        const createdGym = await createGym({
          name: newName,
          placeId: created.id,
          amenities: gymAmenities,
        })
        emitGymUpserted(createdGym)
      }
      setPlaces((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)))
      const nextSelected =
        mode === "single"
          ? [created.id]
          : Array.from(new Set([...selectedIds, created.id]))
      onSelectionChange(nextSelected)
      setShowCreate(false)
      resetCreateDraft(defaultType, isSearchFirstVariant ? null : currentParentId)
    } catch (error) {
      console.error("Error creating place:", error)
    } finally {
      setIsSaving(false)
    }
  }

  const createDisabled =
    isSaving ||
    !newName.trim() ||
    (PLACE_PARENT_RULES[newType].length > 0 && !newParentId) ||
    (newType === "poi" && !poiSubtype) ||
    (newType === "poi" && poiSubtype === "airport" && !airportCode.trim())

  const createAiValues = useMemo(
    () => ({
      ...newScoreDraft,
      livabilityGrade: newType === "poi" ? utilityGrade ?? newScoreDraft.livabilityGrade : newScoreDraft.livabilityGrade,
      ratingLikeability:
        newType === "poi" && poiSubtype !== "gym" ? overallRating ?? newScoreDraft.ratingLikeability : newScoreDraft.ratingLikeability,
    }),
    [newScoreDraft, newType, overallRating, poiSubtype, utilityGrade]
  )

  const applyCreateScorePatch = (patch: Partial<typeof EMPTY_PLACE_AI_VALUES>) => {
    setNewScoreDraft((current) => ({
      ...current,
      ratingAesthetics: patch.ratingAesthetics !== undefined ? patch.ratingAesthetics : current.ratingAesthetics,
      ratingWalkability: patch.ratingWalkability !== undefined ? patch.ratingWalkability : current.ratingWalkability,
      ratingCarFeasibility: patch.ratingCarFeasibility !== undefined ? patch.ratingCarFeasibility : current.ratingCarFeasibility,
      ratingSafety: patch.ratingSafety !== undefined ? patch.ratingSafety : current.ratingSafety,
      ratingTransit: patch.ratingTransit !== undefined ? patch.ratingTransit : current.ratingTransit,
      ratingVibes: patch.ratingVibes !== undefined ? patch.ratingVibes : current.ratingVibes,
      ratingLikeability: patch.ratingLikeability !== undefined ? patch.ratingLikeability : current.ratingLikeability,
      ratingAffordability: patch.ratingAffordability !== undefined ? patch.ratingAffordability : current.ratingAffordability,
      ratingWeather: patch.ratingWeather !== undefined ? patch.ratingWeather : current.ratingWeather,
      livabilityGrade: patch.livabilityGrade !== undefined ? patch.livabilityGrade : current.livabilityGrade,
    }))
    if (patch.livabilityGrade !== undefined && newType === "poi") {
      setUtilityGrade(patch.livabilityGrade ?? null)
    }
    if (patch.ratingLikeability !== undefined && newType === "poi" && poiSubtype !== "gym") {
      setOverallRating(patch.ratingLikeability ?? null)
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleOpen}
        className={cn(
          "w-full min-h-[2.5rem] rounded-md border border-input bg-background px-3 py-2 text-sm",
          "flex items-center justify-between gap-2",
          "focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
          "active:bg-accent transition-all duration-200",
          "touch-manipulation hover:bg-accent/50"
        )}
      >
          <div className="flex items-center gap-2 flex-1 text-left">
            <MapPin className="h-4 w-4 text-muted-foreground" />
            <span className={cn(selectedIds.length === 0 && "text-muted-foreground")}>
              {selectedIds.length === 0
                ? placeholder
                : mode === "single"
                  ? selectedLabels[0]
                  : `${selectedIds.length} location${selectedIds.length !== 1 ? "s" : ""}`}
            </span>
          </div>
        <svg
          className="h-4 w-4 text-muted-foreground"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
        </svg>
      </button>

      {isOpen && (
        <>
          {!isInlinePresentation ? (
            <div className="fixed inset-0 z-[70] bg-black/30 backdrop-blur-sm" onClick={handleClose} />
          ) : null}
          <div
            className={cn(
              "z-[80] w-full overflow-hidden border border-white/10 bg-popover shadow-2xl",
              isInlinePresentation
                ? "mt-2 rounded-xl"
                : "fixed inset-x-0 bottom-0 max-h-[85dvh] rounded-t-2xl sm:inset-x-auto sm:left-1/2 sm:top-1/2 sm:w-[min(92vw,640px)] sm:max-h-[80dvh] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl"
            )}
          >
            <div
              className={cn(
                "flex min-h-0 flex-col",
                isInlinePresentation ? "max-h-[70dvh]" : "max-h-[85dvh] sm:max-h-[80dvh]"
              )}
            >
              <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-popover/95 px-3 py-2">
                <div className="text-sm font-medium">Locations</div>
                <Button variant="ghost" size="sm" onClick={handleClose}>
                  {isInlinePresentation ? "Done" : "Close"}
                </Button>
              </div>
              <div
                className={cn(
                  "min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-3 space-y-3",
                  isInlinePresentation ? "pb-3" : "pb-[calc(env(safe-area-inset-bottom)+1rem)]"
                )}
              >
                {selectedIds.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {selectedIds.map((id) => {
                      const place = placeMap.get(id)
                      if (!place) return null
                      return (
                        <span
                          key={id}
                          className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-muted/40 px-2.5 py-1 text-xs"
                        >
                          {getLocationLabel(place)}
                          <button
                            type="button"
                            onClick={() => toggleSelection(id)}
                            className="flex h-5 w-5 items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-white/10"
                          >
                            ×
                          </button>
                        </span>
                      )
                    })}
                  </div>
                )}
                {isSearchFirstVariant ? (
                  <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
                    <div className="inline-flex h-9 items-center gap-1 rounded-full border border-white/10 bg-black/60 p-1">
                      <button
                        type="button"
                        onClick={() => {
                          setBrowseMode(false)
                          setCurrentParentId(null)
                        }}
                        className={cn(
                          "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                          !browseMode
                            ? "bg-white text-black"
                            : "text-muted-foreground hover:bg-white/10"
                        )}
                      >
                        Search
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBrowseMode(true)
                          setCurrentParentId(null)
                        }}
                        className={cn(
                          "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                          browseMode
                            ? "bg-white text-black"
                            : "text-muted-foreground hover:bg-white/10"
                        )}
                      >
                        Browse
                      </button>
                    </div>
                  </div>
                ) : null}

                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                    {browseMode ? currentParentLabel : "Search"}
                  </div>
                  {browseMode && currentParentId && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setCurrentParentId(null)}
                      className="gap-1"
                    >
                      <ChevronLeft className="h-3 w-3" />
                      Back
                    </Button>
                  )}
                </div>

                {isSearchFirstVariant && !browseMode && (
                  <div className="flex flex-wrap gap-2">
                    {availableSearchFilters.map((filter) => (
                      <button
                        key={filter.id}
                        type="button"
                        onClick={() => setSearchFilter(filter.id)}
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-[11px] transition-colors",
                          searchFilter === filter.id
                            ? "border-white/60 bg-white text-black"
                            : "border-white/15 bg-black/50 text-muted-foreground hover:border-white/30"
                        )}
                      >
                        {filter.label}
                      </button>
                    ))}
                  </div>
                )}

                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isSearchFirstVariant ? "Search place, city, state..." : "Search places..."}
                />

                <div className="space-y-1">
                  {isLoading && (
                    <div className="text-xs text-muted-foreground">Loading places...</div>
                  )}
                  {!isLoading && filteredPlaces.length === 0 && (
                    <div className="text-xs text-muted-foreground">No places found.</div>
                  )}
                  {filteredPlaces.map((place) => {
                    const isSelected = selectedIds.includes(place.id)
                    const selectable = isSelectablePlace(place)
                    const hasChildren = (childrenByParent.get(place.id) || []).length > 0
                    const subtitle = getPlaceContextLine(place)
                    const typeAllowed = !allowedTypeSet || allowedTypeSet.has(place.place_type)
                    const title = getPlaceTitle(place)
                    return (
                      <div
                        key={place.id}
                        className={cn(
                          "flex min-h-[56px] items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm",
                          isSelected ? "border-primary/40 bg-primary/5" : "border-border/60",
                          (!selectable || !typeAllowed) && "opacity-60"
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => toggleSelection(place.id)}
                          className="flex-1 text-left"
                          disabled={(!selectable || !typeAllowed) && !isSelected}
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{title}</span>
                            {renderBadges(place.id)}
                          </div>
                          {subtitle ? <div className="text-xs text-muted-foreground">{subtitle}</div> : null}
                        </button>
                        <div className="flex items-center gap-2">
                          {isSelected && <Check className="h-4 w-4 text-primary" />}
                          {browseMode && hasChildren && !search.trim() && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => setCurrentParentId(place.id)}
                            >
                              <ChevronRight className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>

                <Button
                  type="button"
                  onClick={() => {
                    if (showCreate) {
                      setShowCreate(false)
                      resetCreateDraft(defaultType, isSearchFirstVariant ? null : currentParentId)
                      return
                    }
                    let suggestedType = defaultType
                    if (currentParentId) {
                      const parent = placeMap.get(currentParentId)
                      if (parent?.place_type === "city" || parent?.place_type === "borough") {
                        suggestedType = "neighborhood"
                      } else if (parent?.place_type === "neighborhood") {
                        suggestedType = "poi"
                      }
                    }
                    if (allowedTypeSet && !allowedTypeSet.has(suggestedType)) {
                      suggestedType = defaultType
                    }
                    resetCreateDraft(suggestedType, isSearchFirstVariant ? null : currentParentId)
                    setShowCreate(true)
                  }}
                  className="gap-2 border border-white/10 bg-black/40 text-white hover:bg-white/10"
                >
                  <Plus className="h-4 w-4" />
                  {showCreate ? "Close draft" : "Add new place"}
                </Button>

                {showCreate && (
                  <div className={cn(ATLAS_PANEL, "space-y-4 p-4 sm:p-5")}>
                    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.12fr)_240px]">
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <div className={ATLAS_EYEBROW}>New atlas entry</div>
                          <div>
                            <div className="text-xl font-semibold tracking-tight text-white">Draft a place where it belongs</div>
                            <p className="mt-1 text-sm leading-6 text-white/58">
                              Keep this lightweight, but make it feel like the start of a real atlas page instead of a one-off form row.
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {createTypeOptions.map((option) => (
                            <button
                              key={option.value}
                              type="button"
                              onClick={() => setNewType(option.value)}
                              className={cn(
                                "rounded-full border px-3 py-1.5 text-xs uppercase tracking-[0.22em] transition",
                                newType === option.value
                                  ? "border-white/20 bg-white/10 text-white"
                                  : "border-white/10 bg-black/25 text-white/52 hover:bg-white/[0.05]"
                              )}
                            >
                              {option.label}
                            </button>
                          ))}
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="space-y-2">
                            <Label htmlFor="new-place-name">Place name</Label>
                            <Input
                              id="new-place-name"
                              value={newName}
                              onChange={(e) => setNewName(e.target.value)}
                              placeholder="University Heights"
                              className={CREATE_FIELD_CLASS}
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>{PLACE_PARENT_RULES[newType].length > 0 ? "Parent" : "Parent (optional)"}</Label>
                            <Select value={newParentId ?? "none"} onValueChange={(value) => setNewParentId(value === "none" ? null : value)}>
                              <SelectTrigger className={CREATE_FIELD_CLASS}>
                                <SelectValue placeholder="None" />
                              </SelectTrigger>
                              <SelectContent>
                                {PLACE_PARENT_RULES[newType].length === 0 ? <SelectItem value="none">None</SelectItem> : null}
                                {validParentOptions.map((place) => (
                                  <SelectItem key={place.id} value={place.id}>
                                    {getLocationLabel(place)}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {PLACE_PARENT_RULES[newType].length > 0 && validParentOptions.length === 0 ? (
                              <div className="text-xs text-white/42">Add a {PLACE_PARENT_RULES[newType].join(" / ")} first.</div>
                            ) : null}
                          </div>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                          {(newType === "city" || newType === "borough") ? (
                            <div className="space-y-2">
                              <Label>City type</Label>
                              <Select value={newCityType ?? "none"} onValueChange={(value) => setNewCityType(value === "none" ? null : (value as CityType))}>
                                <SelectTrigger className={CREATE_FIELD_CLASS}>
                                  <SelectValue placeholder="Set city type" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="none">No city type</SelectItem>
                                  {CITY_TYPE_OPTIONS.map((option) => (
                                    <SelectItem key={option.value} value={option.value}>
                                      {option.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          ) : null}

                          {newType === "poi" ? (
                            <div className="space-y-2">
                              <Label>POI type</Label>
                              <Select value={poiSubtype ?? "none"} onValueChange={(value) => setPoiSubtype(value === "none" ? null : (value as PoiSubtype))}>
                                <SelectTrigger className={CREATE_FIELD_CLASS}>
                                  <SelectValue placeholder="Select type" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="none">Select type</SelectItem>
                                  {POI_SUBTYPE_OPTIONS.map((option) => (
                                    <SelectItem key={option.value} value={option.value}>
                                      {option.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          ) : null}
                        </div>

                        <div className="space-y-2">
                          <Label>Atlas summary</Label>
                          <Textarea
                            value={newSummary}
                            onChange={(event) => setNewSummary(event.target.value)}
                            placeholder="One sharp line about what makes this place matter."
                            className={CREATE_TEXTAREA_CLASS}
                          />
                        </div>
                      </div>

                      <div className="space-y-3">
                        <PlaceCover
                          title={createPreviewTitle}
                          subtitle={createParentLine}
                          imageUrl={null}
                          className="h-40"
                          placeType={newType}
                        />
                        <div className={cn(ATLAS_PANEL_MUTED, "space-y-3 p-4")}>
                          <div>
                            <div className="text-[10px] uppercase tracking-[0.24em] text-white/40">Preview</div>
                            <div className="mt-2 text-lg font-semibold text-white">{createPreviewTitle}</div>
                            <div className="mt-1 text-xs uppercase tracking-[0.22em] text-white/42">{formatPlaceTypeLabel(newType)}</div>
                          </div>
                          <div className="text-sm leading-6 text-white/60">
                            {newSummary || createPreviewContext}
                          </div>
                          <PlaceBadges
                            place={{
                              is_home: false,
                              residency_status: residencyStatus,
                              is_frequent: isFrequent,
                              is_overnight: isOvernight,
                              is_destination: false,
                              is_vacation: false,
                              poi_subtype: poiSubtype,
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className={cn(ATLAS_PANEL_MUTED, "space-y-4 p-4")}>
                      <div>
                        <div className="text-sm font-medium text-white">Scores</div>
                        <p className="mt-1 text-sm leading-6 text-white/54">
                          Set the stars yourself and use AI only for a quick first pass.
                        </p>
                      </div>
                      <PlaceScoreEditor
                        draft={{
                          name: newName,
                          placeType: newType,
                          parentId: newParentId,
                          cityType: newCityType,
                          poiSubtype,
                          summary: newSummary,
                          notes: poiNotes,
                        }}
                        values={createAiValues}
                        onChange={applyCreateScorePatch}
                        livabilityLabel={newType === "poi" ? "Utility" : "Livability"}
                        gridClassName="lg:grid-cols-3"
                      />
                    </div>

                    {newType === "poi" && enablePoiDetails ? (
                      <div className={cn(ATLAS_PANEL_MUTED, "space-y-4 p-4")}>
                        <div>
                          <div className="text-sm font-medium text-white">POI profile</div>
                          <p className="mt-1 text-sm leading-6 text-white/54">
                            Add the small details that make a POI feel lived-in from the start.
                          </p>
                        </div>
                        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
                          <div className="space-y-4">
                            {poiSubtype === "airport" ? (
                              <div className="space-y-2">
                                <Label>Airport code</Label>
                                <Input
                                  value={airportCode}
                                  onChange={(event) => setAirportCode(event.target.value.toUpperCase())}
                                  placeholder="EWR"
                                  maxLength={4}
                                  className={CREATE_FIELD_CLASS}
                                />
                              </div>
                            ) : null}
                            <div className="space-y-2">
                              <Label>Notes</Label>
                              <Textarea
                                value={poiNotes}
                                onChange={(event) => setPoiNotes(event.target.value)}
                                placeholder="What stands out about this place?"
                                className={CREATE_TEXTAREA_CLASS}
                              />
                            </div>
                          </div>

                          <div className="space-y-4">
                            {poiSubtype !== "airport" ? (
                              <div className="space-y-2">
                                <Label>Residency</Label>
                                <Select
                                  value={residencyStatus ?? "none"}
                                  onValueChange={(value) => setResidencyStatus(value === "none" ? null : (value as ResidencyStatus))}
                                >
                                  <SelectTrigger className={CREATE_FIELD_CLASS}>
                                    <SelectValue placeholder="None" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="none">None</SelectItem>
                                    {RESIDENCY_OPTIONS.map((option) => (
                                      <SelectItem key={option.value} value={option.value}>
                                        {option.label}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                            ) : null}
                            {poiSubtype !== "airport" ? (
                              <div className="space-y-2">
                                <Label>Flags</Label>
                                <div className="grid gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setIsOvernight((prev) => !prev)}
                                    className={cn(
                                      "rounded-[16px] border px-3 py-2 text-left text-sm transition",
                                      isOvernight ? "border-white/20 bg-white/10 text-white" : "border-white/10 bg-black/25 text-white/58"
                                    )}
                                  >
                                    Overnight stay
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setIsFrequent((prev) => !prev)}
                                    className={cn(
                                      "rounded-[16px] border px-3 py-2 text-left text-sm transition",
                                      isFrequent ? "border-white/20 bg-white/10 text-white" : "border-white/10 bg-black/25 text-white/58"
                                    )}
                                  >
                                    Frequently visited
                                  </button>
                                </div>
                              </div>
                            ) : null}
                          </div>
                        </div>

                        {poiSubtype === "gym" && allowAutoGymProfile ? (
                          <div className={cn(ATLAS_PANEL_MUTED, "space-y-3 p-4")}>
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <div className="text-xs uppercase tracking-[0.28em] text-white/40">Gym profile</div>
                                <div className="mt-1 text-sm text-white/58">Create the linked gym card while you are already here.</div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setCreateGymProfile((prev) => !prev)}
                                className={cn(
                                  "rounded-full border px-3 py-1.5 text-xs uppercase tracking-[0.22em] transition",
                                  createGymProfile ? "border-white/20 bg-white/10 text-white" : "border-white/10 bg-black/25 text-white/52"
                                )}
                              >
                                {createGymProfile ? "Profile on" : "Profile off"}
                              </button>
                            </div>
                            {createGymProfile ? (
                              <>
                                <div className="space-y-2">
                                  {GYM_AMENITIES.map((amenity) => {
                                    const entry = gymAmenities?.amenities?.[amenity.key]
                                    const enabled = Boolean(entry?.enabled)
                                    const rating = entry?.rating ?? null
                                    return (
                                      <div key={amenity.key} className="flex items-center justify-between gap-3 rounded-[16px] border border-white/10 bg-black/25 px-3 py-2">
                                        <button
                                          type="button"
                                          onClick={() => updateAmenity(amenity.key, { enabled: !enabled })}
                                          className={cn("text-sm transition", enabled ? "text-white" : "text-white/56")}
                                        >
                                          {amenity.label}
                                        </button>
                                        {enabled ? <StarRating value={rating} onChange={(next) => updateAmenity(amenity.key, { rating: next })} size="sm" /> : null}
                                      </div>
                                    )
                                  })}
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                  <span className="text-xs text-white/46">Vibes</span>
                                  <StarRating value={gymAmenities?.vibes_rating ?? null} onChange={(next) => updateGymRating("vibes", next)} size="sm" />
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                  <span className="text-xs text-white/46">Equipment</span>
                                  <StarRating value={gymAmenities?.equipment_rating ?? null} onChange={(next) => updateGymRating("equipment", next)} size="sm" />
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                  <span className="text-xs text-white/46">Cleanliness</span>
                                  <StarRating value={gymAmenities?.cleanliness_rating ?? null} onChange={(next) => updateGymRating("cleanliness", next)} size="sm" />
                                </div>
                                <div className="flex items-center justify-between rounded-[16px] border border-white/10 bg-black/25 px-3 py-2 text-xs text-white/46">
                                  <span>Gym score</span>
                                  <span className="text-sm font-semibold text-white">{computeGymScore(gymAmenities) ?? "—"}</span>
                                </div>
                              </>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                      <div className="text-sm text-white/46">
                        {newType === "poi" && poiSubtype ? `POI subtype: ${formatPoiSubtypeLabel(poiSubtype)}` : createPreviewContext}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-white hover:bg-white/10"
                          onClick={() => {
                            setShowCreate(false)
                            resetCreateDraft(defaultType, isSearchFirstVariant ? null : currentParentId)
                          }}
                        >
                          Cancel
                        </Button>
                        <Button type="button" size="sm" onClick={handleCreate} disabled={createDisabled}>
                          {isSaving ? "Saving..." : "Save place"}
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              {!isInlinePresentation ? (
                <div className="border-t border-white/10 bg-popover/95 px-3 py-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] sm:hidden">
                  <Button type="button" variant="outline" className="w-full" onClick={handleClose}>
                    Done
                  </Button>
                </div>
              ) : null}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
