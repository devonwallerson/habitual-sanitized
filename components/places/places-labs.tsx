"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useState, type ComponentProps } from "react"
import useSWR from "swr"
import { ArrowUp, ChevronLeft, Compass, Layers, MapPin, Sparkles } from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { getPlaces, type PlaceRow } from "@/app/actions/places"
import { getAllLocationTags } from "@/app/actions/location-tags"
import { CITY_TYPE_OPTIONS, POI_SUBTYPE_OPTIONS, type CityType, type PoiSubtype } from "@/lib/places"

const CHART_COLORS = {
  primary: "hsl(var(--magenta))",
  muted: "hsl(var(--muted-foreground))",
  positive: "hsl(var(--chart-positive))",
  neutral: "hsl(var(--chart-neutral))",
  negative: "hsl(var(--chart-negative))",
  info: "hsl(var(--chart-info))",
}

const CITY_TYPE_LABEL_MAP = new Map<CityType, string>(CITY_TYPE_OPTIONS.map((option) => [option.value, option.label]))
const POI_SUBTYPE_LABEL_MAP = new Map<PoiSubtype, string>(
  POI_SUBTYPE_OPTIONS.map((option) => [option.value, option.label])
)

const PLACE_TYPES: PlaceRow["place_type"][] = [
  "country",
  "state",
  "county",
  "city",
  "borough",
  "neighborhood",
  "poi",
]

const LIVABILITY_GRADE_ORDER = ["F", "D", "D+", "C-", "C", "C+", "B-", "B", "B+", "A-", "A", "A+"] as const
type LivabilityGrade = (typeof LIVABILITY_GRADE_ORDER)[number]
const LIVABILITY_GRADE_VALUES = new Map(LIVABILITY_GRADE_ORDER.map((grade, index) => [grade, index + 1]))
const LIVABILITY_GRADE_BY_VALUE = new Map(LIVABILITY_GRADE_ORDER.map((grade, index) => [index + 1, grade]))

const SECTION_INDEX = [
  { id: "overview", label: "Mission control", note: "All-time rollup" },
  { id: "personal-lab", label: "Personal score lab", note: "Quality signal" },
  { id: "livability-lab", label: "Livability lab", note: "Grade patterns" },
  { id: "component-lab", label: "Component insight", note: "Rating drivers" },
  { id: "state-lens", label: "State + county lens", note: "Macro ranking" },
  { id: "neighborhood-lens", label: "Neighborhood lens", note: "City deep dive" },
  { id: "poi-lab", label: "POI operations", note: "Subtype control" },
  { id: "comparison-lab", label: "Comparison studio", note: "Head-to-head" },
  { id: "inventory", label: "Data inventory", note: "Coverage + gaps" },
]

const RATING_COMPONENTS: { key: keyof PlaceRow; label: string }[] = [
  { key: "rating_aesthetics", label: "Aesthetics" },
  { key: "rating_walkability", label: "Walkability" },
  { key: "rating_car_feasibility", label: "Car feasibility" },
  { key: "rating_safety", label: "Safety" },
  { key: "rating_transit", label: "Public transportation" },
  { key: "rating_vibes", label: "Vibes" },
  { key: "rating_likeability", label: "Likeability" },
  { key: "rating_affordability", label: "Affordability" },
  { key: "rating_weather", label: "Weather" },
]

const axisStyle = {
  tickLine: false,
  axisLine: { stroke: "hsl(var(--border))" },
}

const ChartXAxis = (props: ComponentProps<typeof XAxis>) => <XAxis {...axisStyle} {...props} />
const ChartYAxis = (props: ComponentProps<typeof YAxis>) => <YAxis {...axisStyle} {...props} />

const getPlacePersonalScore = (place: PlaceRow) => {
  const ratings = [
    place.rating_aesthetics,
    place.rating_walkability,
    place.rating_car_feasibility,
    place.rating_safety,
    place.rating_transit,
    place.rating_vibes,
    place.rating_likeability,
    place.rating_affordability,
    place.rating_weather,
  ].filter((value): value is number => typeof value === "number")
  if (ratings.length === 0) return null
  const avg = ratings.reduce((sum, value) => sum + value, 0) / ratings.length
  return {
    average: avg,
    score: Math.round((avg / 5) * 100),
  }
}

const getPersonalTone = (score: number | null) => {
  if (score === null) return "text-muted-foreground"
  if (score >= 85) return "text-emerald-300"
  if (score >= 75) return "text-lime-300"
  if (score >= 65) return "text-amber-300"
  if (score >= 55) return "text-orange-400"
  return "text-red-400"
}

const getLivabilityToneByValue = (value: number | null) => {
  if (value === null) return "text-muted-foreground"
  const grade = LIVABILITY_GRADE_BY_VALUE.get(Math.round(value)) ?? ""
  if (grade.startsWith("A")) return "text-emerald-300"
  if (grade.startsWith("B")) return "text-lime-300"
  if (grade.startsWith("C")) return "text-amber-300"
  if (grade.startsWith("D")) return "text-orange-400"
  return "text-red-400"
}

const getLivabilityTone = (grade: LivabilityGrade | null) => {
  if (!grade) return "text-muted-foreground"
  const value = LIVABILITY_GRADE_VALUES.get(grade) ?? null
  return getLivabilityToneByValue(value)
}

const getWeatherTone = (value: number | null) => {
  if (value === null) return "text-muted-foreground"
  if (value >= 4.5) return "text-emerald-300"
  if (value >= 4.0) return "text-lime-300"
  if (value >= 3.0) return "text-amber-300"
  if (value >= 2.0) return "text-orange-400"
  return "text-red-400"
}

const formatLivabilityFromValue = (value: number | null) => {
  if (!value) return "NA"
  return LIVABILITY_GRADE_BY_VALUE.get(Math.round(value)) ?? "NA"
}

type ComparisonLevel = "state" | "county" | "city" | "borough" | "neighborhood" | "poi"
type PoiSubtypeFilter = PoiSubtype | "other"

const getPoiSubtypeLabel = (subtype: PoiSubtypeFilter) => {
  if (subtype === "other") return "Other"
  return POI_SUBTYPE_LABEL_MAP.get(subtype) ?? "Other"
}

type PlacesLabsProps = {
  showHeader?: boolean
  wrapContainer?: boolean
}

export default function PlacesLabs({ showHeader = true, wrapContainer = true }: PlacesLabsProps) {
  const { data: placesData, error: placesError, isLoading: placesLoading } = useSWR("places", () => getPlaces(), {
    revalidateOnFocus: false,
    dedupingInterval: 120000,
  })
  const { data: locationTagsData, error: tagsError, isLoading: tagsLoading } = useSWR(
    "location-tags-all",
    () => getAllLocationTags(),
    { revalidateOnFocus: false, dedupingInterval: 120000 }
  )

  const places = placesData ?? []
  const locationTags = locationTagsData ?? []
  const isLoading = placesLoading || tagsLoading
  const loadError = placesError ?? tagsError

  const [componentCityTypeFilter, setComponentCityTypeFilter] = useState<string>("all")
  const [stateSpotlightId, setStateSpotlightId] = useState<string>("")
  const [citySpotlightId, setCitySpotlightId] = useState<string>("")
  const [comparisonLevel, setComparisonLevel] = useState<ComparisonLevel>("city")
  const [comparisonSelections, setComparisonSelections] = useState<string[]>(["", "", "", ""])
  const [poiSubtypeFilter, setPoiSubtypeFilter] = useState<PoiSubtypeFilter | "">("")
  const [showBackToTop, setShowBackToTop] = useState(false)

  const placeMap = useMemo(() => new Map(places.map((place) => [place.id, place])), [places])

  const childrenByParent = useMemo(() => {
    const map = new Map<string, PlaceRow[]>()
    places.forEach((place) => {
      const parentId = place.parent_id ?? "root"
      if (!map.has(parentId)) {
        map.set(parentId, [])
      }
      map.get(parentId)?.push(place)
    })
    return map
  }, [places])

  const getAncestorChain = useCallback(
    (placeId: string) => {
      const chain: PlaceRow[] = []
      const visited = new Set<string>()
      let cursor = placeMap.get(placeId)
      while (cursor && !visited.has(cursor.id)) {
        chain.unshift(cursor)
        visited.add(cursor.id)
        cursor = cursor.parent_id ? placeMap.get(cursor.parent_id) : undefined
      }
      return chain
    },
    [placeMap]
  )

  const formatPlaceLabel = useCallback(
    (placeId: string) => {
      const place = placeMap.get(placeId)
      if (!place) return "Unknown"
      const chain = getAncestorChain(placeId)
      const state = chain.find((item) => item.place_type === "state")
      const county = chain.find((item) => item.place_type === "county")
      const city = chain.find((item) => item.place_type === "city" || item.place_type === "borough")
      if (place.place_type === "county") {
        return state ? `${place.name} County, ${state.name}` : `${place.name} County`
      }
      if (place.place_type === "city" || place.place_type === "borough") {
        return state ? `${place.name}, ${state.name}` : place.name
      }
      if (place.place_type === "neighborhood") {
        return city ? `${place.name}, ${city.name}` : place.name
      }
      if (place.place_type === "poi") {
        return city ? `${place.name}, ${city.name}` : place.name
      }
      return place.name
    },
    [getAncestorChain, placeMap]
  )

  const getPlaceContext = useCallback(
    (placeId: string) => {
      const chain = getAncestorChain(placeId)
      const state = chain.find((item) => item.place_type === "state")
      const county = chain.find((item) => item.place_type === "county")
      const city = chain.find((item) => item.place_type === "city" || item.place_type === "borough")
      return {
        state: state?.name ?? null,
        county: county ? `${county.name} County` : null,
        city: city?.name ?? null,
      }
    },
    [getAncestorChain]
  )

  const resolveCityType = useCallback(
    (place: PlaceRow) => {
      if (place.city_type) return place.city_type
      const chain = getAncestorChain(place.id)
      const cityAncestor = chain.find((item) => item.place_type === "city" || item.place_type === "borough")
      return cityAncestor?.city_type ?? null
    },
    [getAncestorChain]
  )

  const placeVisitDays = useMemo(() => {
    const map = new Map<string, Set<string>>()
    locationTags.forEach((tag) => {
      if (!map.has(tag.place_id)) {
        map.set(tag.place_id, new Set())
      }
      map.get(tag.place_id)?.add(tag.date)
    })
    return map
  }, [locationTags])

  const placeVisitCounts = useMemo(() => {
    return places.map((place) => {
      const days = placeVisitDays.get(place.id)?.size ?? 0
      const personal = getPlacePersonalScore(place)
      const grade = place.livability_grade as LivabilityGrade | null
      const livabilityValue = grade ? LIVABILITY_GRADE_VALUES.get(grade) ?? null : null
      const cityType = resolveCityType(place)
      const weatherRating = typeof place.rating_weather === "number" ? place.rating_weather : null
      const ratingCount = RATING_COMPONENTS.reduce(
        (sum, component) => sum + (typeof place[component.key] === "number" ? 1 : 0),
        0
      )
      return {
        id: place.id,
        name: place.name,
        label: formatPlaceLabel(place.id),
        days,
        placeType: place.place_type,
        poiSubtype: place.poi_subtype ?? null,
        cityType,
        personalScore: personal?.score ?? null,
        livabilityGrade: grade,
        livabilityValue,
        weatherRating,
        ratingCount,
      }
    })
  }, [formatPlaceLabel, placeVisitDays, places, resolveCityType])

  const placeMetricById = useMemo(
    () => new Map(placeVisitCounts.map((place) => [place.id, place])),
    [placeVisitCounts]
  )

  const taggedDayCount = useMemo(() => new Set(locationTags.map((tag) => tag.date)).size, [locationTags])
  const taggedPlaceCount = useMemo(
    () => placeVisitCounts.filter((place) => place.days > 0).length,
    [placeVisitCounts]
  )

  const placeTypeStats = useMemo(() => {
    return PLACE_TYPES.map((type) => {
      const matches = placeVisitCounts.filter((place) => place.placeType === type)
      const visited = matches.filter((place) => place.days > 0).length
      return {
        type,
        label: type.replace("_", " "),
        count: matches.length,
        visited,
      }
    })
  }, [placeVisitCounts])

  const personalScorePlaces = useMemo(
    () =>
      placeVisitCounts.filter(
        (place) =>
          ["city", "borough", "neighborhood"].includes(place.placeType) && place.personalScore !== null
      ),
    [placeVisitCounts]
  )

  const personalDistribution = useMemo(() => {
    const buckets = [
      { label: "0–49", min: 0, max: 49 },
      { label: "50–59", min: 50, max: 59 },
      { label: "60–69", min: 60, max: 69 },
      { label: "70–74", min: 70, max: 74 },
      { label: "75–79", min: 75, max: 79 },
      { label: "80–89", min: 80, max: 89 },
      { label: "90–100", min: 90, max: 100 },
    ]
    return buckets.map((bucket) => ({
      label: bucket.label,
      count: personalScorePlaces.filter(
        (place) => (place.personalScore ?? 0) >= bucket.min && (place.personalScore ?? 0) <= bucket.max
      ).length,
    }))
  }, [personalScorePlaces])

  const topPersonalCities = useMemo(() => {
    return personalScorePlaces
      .filter((place) => ["city", "borough"].includes(place.placeType))
      .sort((a, b) => (b.personalScore ?? 0) - (a.personalScore ?? 0) || b.days - a.days)
      .slice(0, 8)
  }, [personalScorePlaces])

  const topPersonalNeighborhoods = useMemo(() => {
    return personalScorePlaces
      .filter((place) => place.placeType === "neighborhood")
      .sort((a, b) => (b.personalScore ?? 0) - (a.personalScore ?? 0) || b.days - a.days)
      .slice(0, 8)
  }, [personalScorePlaces])

  const topPersonalByCityType = useMemo(() => {
    const map = new Map<CityType, typeof personalScorePlaces[number]>()
    personalScorePlaces.forEach((place) => {
      if (!place.cityType) return
      const current = map.get(place.cityType)
      if (
        !current ||
        (place.personalScore ?? 0) > (current.personalScore ?? 0) ||
        ((place.personalScore ?? 0) === (current.personalScore ?? 0) && place.days > current.days)
      ) {
        map.set(place.cityType, place)
      }
    })
    return Array.from(map.entries())
      .map(([cityType, place]) => ({
        cityType,
        label: CITY_TYPE_LABEL_MAP.get(cityType) ?? cityType,
        place,
      }))
      .sort((a, b) => (b.place.personalScore ?? 0) - (a.place.personalScore ?? 0))
  }, [personalScorePlaces])

  const livabilityDistribution = useMemo(() => {
    return LIVABILITY_GRADE_ORDER.slice()
      .reverse()
      .map((grade) => ({
        label: grade,
        count: placeVisitCounts.filter((place) => place.livabilityGrade === grade).length,
      }))
  }, [placeVisitCounts])

  const livabilityPlaces = useMemo(
    () => placeVisitCounts.filter((place) => place.livabilityValue !== null),
    [placeVisitCounts]
  )

  const topLivabilityCities = useMemo(() => {
    return livabilityPlaces
      .filter((place) => ["city", "borough"].includes(place.placeType))
      .sort((a, b) => (b.livabilityValue ?? 0) - (a.livabilityValue ?? 0) || b.days - a.days)
      .slice(0, 8)
  }, [livabilityPlaces])

  const topLivabilityNeighborhoods = useMemo(() => {
    return livabilityPlaces
      .filter((place) => place.placeType === "neighborhood")
      .sort((a, b) => (b.livabilityValue ?? 0) - (a.livabilityValue ?? 0) || b.days - a.days)
      .slice(0, 8)
  }, [livabilityPlaces])

  const topLivabilityPois = useMemo(() => {
    return livabilityPlaces
      .filter((place) => place.placeType === "poi")
      .sort((a, b) => (b.livabilityValue ?? 0) - (a.livabilityValue ?? 0) || b.days - a.days)
      .slice(0, 8)
  }, [livabilityPlaces])

  const topLivabilityByCityType = useMemo(() => {
    const map = new Map<CityType, typeof livabilityPlaces[number]>()
    livabilityPlaces.forEach((place) => {
      if (!place.cityType) return
      const current = map.get(place.cityType)
      if (
        !current ||
        (place.livabilityValue ?? 0) > (current.livabilityValue ?? 0) ||
        ((place.livabilityValue ?? 0) === (current.livabilityValue ?? 0) && place.days > current.days)
      ) {
        map.set(place.cityType, place)
      }
    })
    return Array.from(map.entries())
      .map(([cityType, place]) => ({
        cityType,
        label: CITY_TYPE_LABEL_MAP.get(cityType) ?? cityType,
        place,
      }))
      .sort((a, b) => (b.place.livabilityValue ?? 0) - (a.place.livabilityValue ?? 0))
  }, [livabilityPlaces])

  const cityTypeOptions = useMemo(() => {
    const set = new Set<CityType>()
    placeVisitCounts.forEach((place) => {
      if (!place.cityType) return
      set.add(place.cityType)
    })
    return CITY_TYPE_OPTIONS.filter((option) => set.has(option.value))
  }, [placeVisitCounts])

  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 600)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  useEffect(() => {
    const root = document.documentElement
    const previous = root.style.scrollBehavior
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    root.style.scrollBehavior = prefersReduced ? "auto" : "smooth"
    return () => {
      root.style.scrollBehavior = previous
    }
  }, [])

  useEffect(() => {
    if (componentCityTypeFilter === "all") return
    const exists = cityTypeOptions.some((option) => option.value === componentCityTypeFilter)
    if (!exists) setComponentCityTypeFilter("all")
  }, [cityTypeOptions, componentCityTypeFilter])

  const componentAverages = useMemo(() => {
    const filteredPlaces = places.filter((place) => {
      if (!["city", "borough", "neighborhood"].includes(place.place_type)) return false
      const resolvedCityType = resolveCityType(place)
      if (componentCityTypeFilter !== "all" && resolvedCityType !== componentCityTypeFilter) return false
      return true
    })
    return RATING_COMPONENTS.map((component) => {
      const values = filteredPlaces
        .map((place) => place[component.key])
        .filter((value): value is number => typeof value === "number")
      const avg = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0
      return {
        label: component.label,
        avg: Number(avg.toFixed(2)),
      }
    })
  }, [componentCityTypeFilter, places, resolveCityType])

  const stateOptions = useMemo(() => {
    return places
      .filter((place) => place.place_type === "state")
      .map((place) => ({ id: place.id, label: place.name }))
      .sort((a, b) => a.label.localeCompare(b.label))
  }, [places])

  useEffect(() => {
    if (stateSpotlightId || stateOptions.length === 0) return
    setStateSpotlightId(stateOptions[0].id)
  }, [stateOptions, stateSpotlightId])

  const stateRollups = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string
        label: string
        personalSum: number
        personalCount: number
        livabilitySum: number
        livabilityCount: number
        weatherSum: number
        weatherCount: number
        taggedDays: number
        placeCount: number
      }
    >()
    places.forEach((place) => {
      if (!["city", "borough", "neighborhood"].includes(place.place_type)) return
      const chain = getAncestorChain(place.id)
      const state = chain.find((item) => item.place_type === "state")
      if (!state) return
      const entry = map.get(state.id) ?? {
        id: state.id,
        label: state.name,
        personalSum: 0,
        personalCount: 0,
        livabilitySum: 0,
        livabilityCount: 0,
        weatherSum: 0,
        weatherCount: 0,
        taggedDays: 0,
        placeCount: 0,
      }
      const personal = getPlacePersonalScore(place)
      if (personal) {
        entry.personalSum += personal.score
        entry.personalCount += 1
      }
      const grade = place.livability_grade as LivabilityGrade | null
      if (grade) {
        entry.livabilitySum += LIVABILITY_GRADE_VALUES.get(grade) ?? 0
        entry.livabilityCount += 1
      }
      if (typeof place.rating_weather === "number") {
        entry.weatherSum += place.rating_weather
        entry.weatherCount += 1
      }
      entry.taggedDays += placeVisitDays.get(place.id)?.size ?? 0
      entry.placeCount += 1
      map.set(state.id, entry)
    })
    return Array.from(map.values())
      .map((entry) => ({
        ...entry,
        avgPersonal: entry.personalCount ? Number((entry.personalSum / entry.personalCount).toFixed(1)) : null,
        avgLivability: entry.livabilityCount
          ? Number((entry.livabilitySum / entry.livabilityCount).toFixed(2))
          : null,
        avgWeather: entry.weatherCount ? Number((entry.weatherSum / entry.weatherCount).toFixed(2)) : null,
      }))
      .sort((a, b) => ((b.avgPersonal ?? -1) - (a.avgPersonal ?? -1)) || (b.taggedDays - a.taggedDays))
  }, [getAncestorChain, placeVisitDays, places])

  const topPersonalStates = useMemo(() => stateRollups.slice(0, 10), [stateRollups])

  const topLivabilityStates = useMemo(() => {
    return stateRollups
      .slice()
      .sort(
        (a, b) =>
          ((b.avgLivability ?? -1) - (a.avgLivability ?? -1)) ||
          ((b.avgPersonal ?? -1) - (a.avgPersonal ?? -1))
      )
      .slice(0, 10)
  }, [stateRollups])

  const countyRollups = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string
        label: string
        personalSum: number
        personalCount: number
        livabilitySum: number
        livabilityCount: number
        weatherSum: number
        weatherCount: number
        taggedDays: number
        placeCount: number
      }
    >()
    places.forEach((place) => {
      if (!["city", "borough", "neighborhood"].includes(place.place_type)) return
      const chain = getAncestorChain(place.id)
      const county = chain.find((item) => item.place_type === "county")
      if (!county) return
      const entry = map.get(county.id) ?? {
        id: county.id,
        label: formatPlaceLabel(county.id),
        personalSum: 0,
        personalCount: 0,
        livabilitySum: 0,
        livabilityCount: 0,
        weatherSum: 0,
        weatherCount: 0,
        taggedDays: 0,
        placeCount: 0,
      }
      const personal = getPlacePersonalScore(place)
      if (personal) {
        entry.personalSum += personal.score
        entry.personalCount += 1
      }
      const grade = place.livability_grade as LivabilityGrade | null
      if (grade) {
        entry.livabilitySum += LIVABILITY_GRADE_VALUES.get(grade) ?? 0
        entry.livabilityCount += 1
      }
      if (typeof place.rating_weather === "number") {
        entry.weatherSum += place.rating_weather
        entry.weatherCount += 1
      }
      entry.taggedDays += placeVisitDays.get(place.id)?.size ?? 0
      entry.placeCount += 1
      map.set(county.id, entry)
    })
    return Array.from(map.values())
      .map((entry) => ({
        ...entry,
        avgPersonal: entry.personalCount ? Number((entry.personalSum / entry.personalCount).toFixed(1)) : null,
        avgLivability: entry.livabilityCount
          ? Number((entry.livabilitySum / entry.livabilityCount).toFixed(2))
          : null,
        avgWeather: entry.weatherCount ? Number((entry.weatherSum / entry.weatherCount).toFixed(2)) : null,
      }))
      .sort((a, b) => ((b.avgPersonal ?? -1) - (a.avgPersonal ?? -1)) || (b.taggedDays - a.taggedDays))
  }, [formatPlaceLabel, getAncestorChain, placeVisitDays, places])

  const topCountyPersonal = useMemo(() => countyRollups.slice(0, 10), [countyRollups])

  const stateSpotlight = useMemo(() => {
    if (!stateSpotlightId) return null
    return stateRollups.find((entry) => entry.id === stateSpotlightId) ?? null
  }, [stateRollups, stateSpotlightId])

  const stateComponentAverages = useMemo(() => {
    if (!stateSpotlightId) return []
    const filteredPlaces = places.filter((place) => {
      if (!["city", "borough", "neighborhood"].includes(place.place_type)) return false
      const chain = getAncestorChain(place.id)
      return chain.some((item) => item.id === stateSpotlightId)
    })
    return RATING_COMPONENTS.map((component) => {
      const values = filteredPlaces
        .map((place) => place[component.key])
        .filter((value): value is number => typeof value === "number")
      const avg = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0
      return {
        label: component.label,
        avg: Number(avg.toFixed(2)),
      }
    })
  }, [getAncestorChain, places, stateSpotlightId])

  const neighborhoodCityOptions = useMemo(() => {
    return places
      .filter((place) => ["city", "borough"].includes(place.place_type))
      .filter((place) => (childrenByParent.get(place.id) ?? []).some((child) => child.place_type === "neighborhood"))
      .map((place) => ({ id: place.id, label: formatPlaceLabel(place.id) }))
      .sort((a, b) => a.label.localeCompare(b.label))
  }, [childrenByParent, formatPlaceLabel, places])

  useEffect(() => {
    if (citySpotlightId || neighborhoodCityOptions.length === 0) return
    setCitySpotlightId(neighborhoodCityOptions[0].id)
  }, [citySpotlightId, neighborhoodCityOptions])

  const neighborhoodRows = useMemo(() => {
    if (!citySpotlightId) return []
    const children = childrenByParent.get(citySpotlightId) ?? []
    return children
      .filter((child) => child.place_type === "neighborhood")
      .map((child) => placeMetricById.get(child.id))
      .filter((child): child is NonNullable<typeof child> => Boolean(child))
      .sort((a, b) => (b.personalScore ?? 0) - (a.personalScore ?? 0) || b.days - a.days)
  }, [childrenByParent, citySpotlightId, placeMetricById])

  const poiPlaces = useMemo(() => placeVisitCounts.filter((place) => place.placeType === "poi"), [placeVisitCounts])

  const poiSubtypeOptions = useMemo(() => {
    const set = new Set<PoiSubtypeFilter>()
    poiPlaces.forEach((place) => set.add(place.poiSubtype ?? "other"))
    const ordered: { value: PoiSubtypeFilter; label: string }[] = POI_SUBTYPE_OPTIONS.filter((option) =>
      set.has(option.value)
    ).map((option) => ({
      value: option.value,
      label: option.label,
    }))
    if (set.has("other")) {
      ordered.push({ value: "other", label: "Other" })
    }
    return ordered
  }, [poiPlaces])

  useEffect(() => {
    if (poiSubtypeOptions.length === 0) return
    const exists = poiSubtypeOptions.some((option) => option.value === poiSubtypeFilter)
    if (!poiSubtypeFilter || !exists) {
      setPoiSubtypeFilter(poiSubtypeOptions[0].value)
    }
  }, [poiSubtypeFilter, poiSubtypeOptions])

  const poiSubtypeStats = useMemo(() => {
    const map = new Map<PoiSubtypeFilter, { subtype: string; label: string; count: number; days: number }>()
    poiPlaces.forEach((place) => {
      const subtype = (place.poiSubtype ?? "other") as PoiSubtypeFilter
      const label = getPoiSubtypeLabel(subtype)
      const entry = map.get(subtype) ?? { subtype, label, count: 0, days: 0 }
      entry.count += 1
      entry.days += place.days
      map.set(subtype, entry)
    })
    return Array.from(map.values()).sort((a, b) => b.days - a.days)
  }, [poiPlaces])

  const poiUtilityDistribution = useMemo(() => {
    return LIVABILITY_GRADE_ORDER.slice()
      .reverse()
      .map((grade) => ({
        label: grade,
        count: poiPlaces.filter((place) => place.livabilityGrade === grade).length,
      }))
  }, [poiPlaces])

  const poiCoverageStats = useMemo(() => {
    const withUtility = poiPlaces.filter((place) => place.livabilityGrade).length
    const withPersonal = poiPlaces.filter((place) => place.personalScore !== null).length
    const withRatings = poiPlaces.filter((place) => place.ratingCount > 0).length
    const withNotes = places.filter((place) => place.place_type === "poi" && place.notes?.trim()).length
    const frequent = places.filter((place) => place.place_type === "poi" && place.is_frequent).length
    const overnight = places.filter((place) => place.place_type === "poi" && place.is_overnight).length
    const destination = places.filter((place) => place.place_type === "poi" && place.is_destination).length
    const vacation = places.filter((place) => place.place_type === "poi" && place.is_vacation).length
    return {
      total: poiPlaces.length,
      withUtility,
      withPersonal,
      withRatings,
      withNotes,
      frequent,
      overnight,
      destination,
      vacation,
    }
  }, [places, poiPlaces])

  const poiSubtypeHighlights = useMemo(() => {
    const map = new Map<
      PoiSubtypeFilter,
      {
        subtype: string
        label: string
        utilityPlace: typeof poiPlaces[number] | null
        personalPlace: typeof poiPlaces[number] | null
      }
    >()
    poiPlaces.forEach((place) => {
      const subtype = (place.poiSubtype ?? "other") as PoiSubtypeFilter
      const entry = map.get(subtype) ?? {
        subtype,
        label: getPoiSubtypeLabel(subtype),
        utilityPlace: null,
        personalPlace: null,
      }
      if (place.livabilityValue !== null) {
        const current = entry.utilityPlace
        if (
          !current ||
          (place.livabilityValue ?? 0) > (current.livabilityValue ?? 0) ||
          ((place.livabilityValue ?? 0) === (current.livabilityValue ?? 0) && place.days > current.days)
        ) {
          entry.utilityPlace = place
        }
      }
      if (place.personalScore !== null) {
        const current = entry.personalPlace
        if (
          !current ||
          (place.personalScore ?? 0) > (current.personalScore ?? 0) ||
          ((place.personalScore ?? 0) === (current.personalScore ?? 0) && place.days > current.days)
        ) {
          entry.personalPlace = place
        }
      }
      map.set(subtype, entry)
    })
    return Array.from(map.values())
      .filter((entry) => entry.utilityPlace || entry.personalPlace)
      .sort((a, b) => {
        const aScore = Math.max((a.utilityPlace?.livabilityValue ?? -1) * 10, a.personalPlace?.personalScore ?? -1)
        const bScore = Math.max((b.utilityPlace?.livabilityValue ?? -1) * 10, b.personalPlace?.personalScore ?? -1)
        if (bScore !== aScore) return bScore - aScore
        return a.label.localeCompare(b.label)
      })
  }, [poiPlaces])

  const poiSubtypeRanked = useMemo(() => {
    if (!poiSubtypeFilter) return []
    return poiPlaces
      .filter((place) => (place.poiSubtype ?? "other") === poiSubtypeFilter)
      .sort((a, b) => {
        const aUtility = a.livabilityValue ?? -1
        const bUtility = b.livabilityValue ?? -1
        if (bUtility !== aUtility) return bUtility - aUtility
        const aPersonal = a.personalScore ?? -1
        const bPersonal = b.personalScore ?? -1
        if (bPersonal !== aPersonal) return bPersonal - aPersonal
        if (b.days !== a.days) return b.days - a.days
        return a.label.localeCompare(b.label)
      })
  }, [poiPlaces, poiSubtypeFilter])

  const poiSubtypeTopList = useMemo(() => poiSubtypeRanked.slice(0, 10), [poiSubtypeRanked])

  const comparisonOptions = useMemo(() => {
    return places
      .filter((place) => place.place_type === comparisonLevel)
      .map((place) => ({ id: place.id, label: formatPlaceLabel(place.id) }))
      .sort((a, b) => a.label.localeCompare(b.label))
  }, [comparisonLevel, formatPlaceLabel, places])

  useEffect(() => {
    setComparisonSelections(["", "", "", ""])
  }, [comparisonLevel])

  const comparisonCards = useMemo(() => {
    return comparisonSelections
      .filter(Boolean)
      .map((id) => placeMetricById.get(id))
      .filter((place): place is NonNullable<typeof place> => Boolean(place))
  }, [comparisonSelections, placeMetricById])

  const comparisonGridClass = useMemo(() => {
    if (comparisonCards.length <= 1) return "grid gap-4"
    if (comparisonCards.length === 2) return "grid gap-4 md:grid-cols-2"
    if (comparisonCards.length === 3) return "grid gap-4 md:grid-cols-3"
    return "grid gap-4 md:grid-cols-4"
  }, [comparisonCards.length])

  const missingMetadata = useMemo(() => {
    const missingCityType = places.filter(
      (place) => ["city", "borough"].includes(place.place_type) && !place.city_type
    ).length
    const missingLivability = places.filter(
      (place) =>
        ["city", "borough", "neighborhood"].includes(place.place_type) && !place.livability_grade
    ).length
    const missingWeather = places.filter(
      (place) =>
        ["city", "borough", "neighborhood"].includes(place.place_type) && typeof place.rating_weather !== "number"
    ).length
    const missingPersonal = places.filter((place) => {
      if (!["city", "borough", "neighborhood"].includes(place.place_type)) return false
      const hasAny = RATING_COMPONENTS.some((component) => typeof place[component.key] === "number")
      return !hasAny
    }).length
    return { missingCityType, missingLivability, missingWeather, missingPersonal }
  }, [places])

  const cardClass =
    "border border-white/10 bg-black/85 shadow-[0_10px_30px_rgba(0,0,0,0.35)] rounded-2xl min-w-0 max-w-full"
  const mutedCardClass =
    "border border-white/10 bg-black/70 shadow-[0_10px_30px_rgba(0,0,0,0.35)] rounded-2xl min-w-0 max-w-full"
  const sectionTitleClass = "text-xs uppercase tracking-[0.35em] text-muted-foreground"

  const handleBackToTop = () => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    window.scrollTo({ top: 0, behavior: prefersReduced ? "auto" : "smooth" })
  }

  return (
    <section className={wrapContainer ? "min-h-[100svh] bg-[#050505]" : "w-full"}>
      <div
        className={cn(
          wrapContainer
            ? "container mx-auto px-4 sm:px-6 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(env(safe-area-inset-bottom)+2.5rem)] sm:pt-10 sm:pb-10 space-y-10"
            : "space-y-10"
        )}
      >
        {showHeader && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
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
                  <div className="text-xs uppercase tracking-[0.35em] text-muted-foreground">Places data hub</div>
                  <h1 className="text-2xl sm:text-3xl font-semibold text-foreground">Places intelligence console</h1>
                  <p className="text-sm text-muted-foreground">
                    All-time rollups across places, scores, and visit signals.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button asChild variant="outline" className="border-white/10 bg-black/70 text-foreground">
                  <Link href="/places">Open Places editor</Link>
                </Button>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <Link
                href="/places"
                className="rounded-full border border-white/10 px-3 py-1 font-medium text-muted-foreground hover:text-foreground"
              >
                Places
              </Link>
              <Link
                href="/places?tab=labs"
                className="rounded-full border border-[hsl(var(--magenta))] bg-white/5 px-3 py-1 font-medium text-[hsl(var(--magenta))]"
              >
                Insights
              </Link>
            </div>
          </>
        )}

        {isLoading && (
          <Card className={cardClass}>
            <CardContent className="p-6 space-y-3">
              <div className="h-5 w-32 bg-white/10 rounded animate-pulse" />
              <div className="h-32 bg-white/10 rounded animate-pulse" />
            </CardContent>
          </Card>
        )}

        {!isLoading && loadError && (
          <Card className={cardClass}>
            <CardContent className="p-6">
              <p className="text-sm text-red-400">Failed to load place data.</p>
            </CardContent>
          </Card>
        )}

        {!isLoading && !loadError && (
          <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)] w-full min-w-0">
            <nav className="hidden space-y-3 lg:block lg:sticky lg:top-6 lg:self-start">
              <div className="rounded-2xl border border-white/10 bg-black/70 p-4">
                <div className="text-xs uppercase tracking-[0.35em] text-muted-foreground">Index</div>
                <div className="mt-4 space-y-3 text-sm">
                  {SECTION_INDEX.map((section) => (
                    <a
                      key={section.id}
                      href={`#${section.id}`}
                      className="group flex items-start gap-3 text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <span className="mt-1 h-2 w-2 rounded-full bg-white/20 group-hover:bg-[hsl(var(--magenta))]" />
                      <span>
                        <span className="block text-sm font-medium">{section.label}</span>
                        <span className="text-xs text-muted-foreground">{section.note}</span>
                      </span>
                    </a>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/70 p-4 text-xs text-muted-foreground">
                <div className="flex items-center gap-2 text-foreground">
                  <Compass className="h-4 w-4" />
                  All-time mode
                </div>
                <div className="mt-2">
                  {places.length} places tracked • {taggedPlaceCount} tagged • {taggedDayCount} days logged
                </div>
              </div>
            </nav>

            <div className="space-y-12 min-w-0">
              <div className="lg:hidden sticky top-[env(safe-area-inset-top)] z-20 w-full max-w-full py-3 bg-[#050505]/95 backdrop-blur border-b border-white/5">
                <div className="flex w-full max-w-full items-center gap-2 overflow-x-auto">
                  {SECTION_INDEX.map((section) => (
                    <a
                      key={`mobile-${section.id}`}
                      href={`#${section.id}`}
                      className="shrink-0 rounded-full border border-white/10 bg-black/70 px-3 py-1 text-[10px] uppercase tracking-[0.3em] text-muted-foreground transition-colors hover:border-white/30 hover:text-foreground"
                    >
                      {section.label}
                    </a>
                  ))}
                </div>
              </div>
              <section id="overview" className="space-y-4 scroll-mt-24">
                <div className={sectionTitleClass}>Mission control</div>
                <div className="grid gap-6 lg:grid-cols-3">
                  <Card className={cardClass}>
                    <CardContent className="p-5 space-y-4">
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <Sparkles className="h-4 w-4 text-amber-300" />
                        Coverage snapshot
                      </div>
                      <div className="space-y-2 text-sm text-muted-foreground">
                        {placeTypeStats.map((entry) => (
                          <div key={entry.type} className="flex items-center justify-between">
                            <span className="capitalize">{entry.label}</span>
                            <span className="text-foreground">
                              {entry.visited}/{entry.count}
                            </span>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>

                  <Card className={mutedCardClass}>
                    <CardContent className="p-5 space-y-4">
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <Layers className="h-4 w-4 text-sky-300" />
                        Place type density
                      </div>
                      <div className="space-y-2 text-sm text-muted-foreground">
                        {placeTypeStats.map((entry) => (
                          <div key={entry.type} className="flex items-center justify-between">
                            <span className="capitalize">{entry.label}</span>
                            <span className="text-foreground">{entry.count}</span>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>

                  <Card className={mutedCardClass}>
                    <CardContent className="p-5 space-y-4">
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <MapPin className="h-4 w-4 text-emerald-300" />
                        Tag intensity
                      </div>
                      <div className="space-y-3 text-sm text-muted-foreground">
                        <div className="flex items-center justify-between">
                          <span>Tagged days</span>
                          <span className="text-foreground">{taggedDayCount}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Tagged places</span>
                          <span className="text-foreground">{taggedPlaceCount}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Avg tags per place</span>
                          <span className="text-foreground">
                            {taggedPlaceCount ? Math.round(locationTags.length / taggedPlaceCount) : 0}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Avg tags per day</span>
                          <span className="text-foreground">
                            {taggedDayCount ? Math.round(locationTags.length / taggedDayCount) : 0}
                          </span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </section>

              <section id="personal-lab" className="space-y-4 scroll-mt-24">
                <div className={sectionTitleClass}>Personal score lab</div>
                <div className="grid gap-6 lg:grid-cols-3">
                  <Card className={cardClass}>
                    <CardContent className="p-5 space-y-4">
                      <div className="text-sm font-semibold">Personal score distribution</div>
                      <div className="h-56 w-full min-w-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={personalDistribution} margin={{ left: 12, right: 12 }}>
                            <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="hsl(var(--border))" />
                            <ChartXAxis dataKey="label" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }} />
                            <ChartYAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }} width={28} />
                            <Tooltip contentStyle={{ background: "rgba(0,0,0,0.8)", border: "1px solid rgba(255,255,255,0.08)" }} />
                            <Bar dataKey="count" fill={CHART_COLORS.primary} radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>

                  <Card className={cn(mutedCardClass, "lg:col-span-2")}>
                    <CardContent className="p-5 space-y-4">
                      <div className="text-sm font-semibold">Top Personal scores by level</div>
                      <div className="grid gap-4 md:grid-cols-2">
                        <div className="rounded-xl border border-white/5 bg-black/70 p-4 space-y-3">
                          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">
                            Cities + boroughs
                          </div>
                          {topPersonalCities.length === 0 ? (
                            <p className="text-xs text-muted-foreground">No Personal scores yet.</p>
                          ) : (
                            <div className="space-y-2 text-sm">
                              {topPersonalCities.map((place) => (
                                <div key={place.id} className="flex items-center justify-between gap-3">
                                  <span className="text-foreground truncate">{place.label}</span>
                                  <span className={cn("text-xs font-semibold", getPersonalTone(place.personalScore))}>
                                    {place.personalScore ?? "NA"}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="rounded-xl border border-white/5 bg-black/70 p-4 space-y-3">
                          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Neighborhoods</div>
                          {topPersonalNeighborhoods.length === 0 ? (
                            <p className="text-xs text-muted-foreground">No neighborhood scores yet.</p>
                          ) : (
                            <div className="space-y-2 text-sm">
                              {topPersonalNeighborhoods.map((place) => (
                                <div key={place.id} className="flex items-center justify-between gap-3">
                                  <span className="text-foreground truncate">{place.label}</span>
                                  <span className={cn("text-xs font-semibold", getPersonalTone(place.personalScore))}>
                                    {place.personalScore ?? "NA"}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="rounded-xl border border-white/5 bg-black/70 p-4 space-y-3">
                          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">City types</div>
                          {topPersonalByCityType.length === 0 ? (
                            <p className="text-xs text-muted-foreground">No city type scores yet.</p>
                          ) : (
                            <div className="space-y-2 text-sm">
                              {topPersonalByCityType.slice(0, 8).map((entry) => (
                                <div key={entry.cityType} className="flex items-center justify-between gap-3">
                                  <span className="text-foreground truncate">{entry.label}</span>
                                  <span className={cn("text-xs font-semibold", getPersonalTone(entry.place.personalScore))}>
                                    {entry.place.personalScore ?? "NA"}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="rounded-xl border border-white/5 bg-black/70 p-4 space-y-3">
                          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">States (avg)</div>
                          {topPersonalStates.length === 0 ? (
                            <p className="text-xs text-muted-foreground">No state scores yet.</p>
                          ) : (
                            <div className="space-y-2 text-sm">
                              {topPersonalStates.slice(0, 6).map((entry) => (
                                <div key={entry.id} className="flex items-center justify-between gap-3">
                                  <span className="text-foreground truncate">{entry.label}</span>
                                  <span className={cn("text-xs font-semibold", getPersonalTone(entry.avgPersonal))}>
                                    {entry.avgPersonal ?? "NA"}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </section>

              <section id="livability-lab" className="space-y-4 scroll-mt-24">
                <div className={sectionTitleClass}>Livability lab</div>
                <div className="grid gap-6 lg:grid-cols-3">
                  <Card className={cardClass}>
                    <CardContent className="p-5 space-y-4">
                      <div className="text-sm font-semibold">Livability grade distribution</div>
                      <div className="h-56 w-full min-w-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={livabilityDistribution} margin={{ left: 12, right: 12 }}>
                            <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="hsl(var(--border))" />
                            <ChartXAxis dataKey="label" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }} />
                            <ChartYAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }} width={28} />
                            <Tooltip contentStyle={{ background: "rgba(0,0,0,0.8)", border: "1px solid rgba(255,255,255,0.08)" }} />
                            <Bar dataKey="count" fill={CHART_COLORS.info} radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>

                  <Card className={cn(mutedCardClass, "lg:col-span-2")}>
                    <CardContent className="p-5 space-y-4">
                      <div className="text-sm font-semibold">Top livability grades by level</div>
                      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                        <div className="rounded-xl border border-white/5 bg-black/70 p-4 space-y-3">
                          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">
                            Cities + boroughs
                          </div>
                          {topLivabilityCities.length === 0 ? (
                            <p className="text-xs text-muted-foreground">No city grades yet.</p>
                          ) : (
                            <div className="space-y-2 text-sm">
                              {topLivabilityCities.map((place) => (
                                <div key={place.id} className="flex items-center justify-between gap-3">
                                  <span className="text-foreground truncate">{place.label}</span>
                                  <span className={cn("text-xs font-semibold", getLivabilityTone(place.livabilityGrade))}>
                                    {place.livabilityGrade ?? "NA"}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="rounded-xl border border-white/5 bg-black/70 p-4 space-y-3">
                          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Neighborhoods</div>
                          {topLivabilityNeighborhoods.length === 0 ? (
                            <p className="text-xs text-muted-foreground">No neighborhood grades yet.</p>
                          ) : (
                            <div className="space-y-2 text-sm">
                              {topLivabilityNeighborhoods.map((place) => (
                                <div key={place.id} className="flex items-center justify-between gap-3">
                                  <span className="text-foreground truncate">{place.label}</span>
                                  <span className={cn("text-xs font-semibold", getLivabilityTone(place.livabilityGrade))}>
                                    {place.livabilityGrade ?? "NA"}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="rounded-xl border border-white/5 bg-black/70 p-4 space-y-3">
                          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">City types</div>
                          {topLivabilityByCityType.length === 0 ? (
                            <p className="text-xs text-muted-foreground">No city type grades yet.</p>
                          ) : (
                            <div className="space-y-2 text-sm">
                              {topLivabilityByCityType.slice(0, 8).map((entry) => (
                                <div key={entry.cityType} className="flex items-center justify-between gap-3">
                                  <span className="text-foreground truncate">{entry.label}</span>
                                  <span className={cn("text-xs font-semibold", getLivabilityTone(entry.place.livabilityGrade))}>
                                    {entry.place.livabilityGrade ?? "NA"}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="rounded-xl border border-white/5 bg-black/70 p-4 space-y-3">
                          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">States (avg)</div>
                          {topLivabilityStates.length === 0 ? (
                            <p className="text-xs text-muted-foreground">No state grades yet.</p>
                          ) : (
                            <div className="space-y-2 text-sm">
                              {topLivabilityStates.slice(0, 6).map((entry) => {
                                const gradeLabel = formatLivabilityFromValue(entry.avgLivability)
                                return (
                                  <div key={entry.id} className="flex items-center justify-between gap-3">
                                    <span className="text-foreground truncate">{entry.label}</span>
                                    <span className={cn("text-xs font-semibold", getLivabilityToneByValue(entry.avgLivability))}>
                                      {gradeLabel}
                                    </span>
                                  </div>
                                )
                              })}
                            </div>
                          )}
                        </div>

                        <div className="rounded-xl border border-white/5 bg-black/70 p-4 space-y-3">
                          <div className="text-xs uppercase tracking-[0.3em] text-muted-foreground">POI utility</div>
                          {topLivabilityPois.length === 0 ? (
                            <p className="text-xs text-muted-foreground">No POI grades yet.</p>
                          ) : (
                            <div className="space-y-2 text-sm">
                              {topLivabilityPois.map((place) => (
                                <div key={place.id} className="flex items-center justify-between gap-3">
                                  <span className="text-foreground truncate">{place.label}</span>
                                  <span className={cn("text-xs font-semibold", getLivabilityTone(place.livabilityGrade))}>
                                    {place.livabilityGrade ?? "NA"}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </section>

              <section id="component-lab" className="space-y-4 scroll-mt-24">
                <div className={sectionTitleClass}>Component insight</div>
                <Card className={cardClass}>
                  <CardContent className="p-5 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold">Rating component averages</div>
                        <p className="text-xs text-muted-foreground">
                          Drill into specific city types to see which components drive Personal.
                        </p>
                      </div>
                      <Select
                        value={componentCityTypeFilter}
                        onValueChange={setComponentCityTypeFilter}
                        disabled={cityTypeOptions.length === 0}
                      >
                          <SelectTrigger className="h-8 w-full sm:w-[200px]">
                          <SelectValue placeholder="All city types" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All city types</SelectItem>
                          {cityTypeOptions.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="h-72 w-full min-w-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={componentAverages} layout="vertical" margin={{ left: 24, right: 16 }}>
                          <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="hsl(var(--border))" />
                          <ChartXAxis type="number" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }} domain={[0, 5]} />
                          <ChartYAxis type="category" dataKey="label" width={140} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                          <Tooltip contentStyle={{ background: "rgba(0,0,0,0.8)", border: "1px solid rgba(255,255,255,0.08)" }} />
                          <Bar dataKey="avg" fill={CHART_COLORS.neutral} radius={[6, 6, 6, 6]}>
                            <LabelList dataKey="avg" position="right" fill="hsl(var(--foreground))" fontSize={10} />
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>
              </section>

              <section id="state-lens" className="space-y-4 scroll-mt-24">
                <div className={sectionTitleClass}>State + county lens</div>
                <div className="grid gap-6 lg:grid-cols-3">
                  <Card className={cardClass}>
                    <CardContent className="p-5 space-y-4">
                      <div className="text-sm font-semibold">Top states (avg Personal)</div>
                      {topPersonalStates.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No state scores yet.</p>
                      ) : (
                        <div className="space-y-2 text-sm">
                          <div className="grid grid-cols-[minmax(0,1fr)_3.5rem_2.75rem_2.75rem] items-center gap-2 text-[11px] uppercase tracking-[0.3em] text-muted-foreground">
                            <span>State</span>
                            <span className="text-right">Personal</span>
                            <span className="text-right">Liv</span>
                            <span className="text-right">Wx</span>
                          </div>
                          {topPersonalStates.map((entry, index) => (
                            <div
                              key={entry.id}
                              className="grid grid-cols-[minmax(0,1fr)_3.5rem_2.75rem_2.75rem] items-center gap-2 text-xs"
                            >
                              <span className="text-foreground truncate">
                                {index + 1}. {entry.label}
                              </span>
                              <span className={cn("text-right font-semibold tabular-nums", getPersonalTone(entry.avgPersonal))}>
                                {entry.avgPersonal ?? "NA"}
                              </span>
                              <span
                                className={cn(
                                  "text-right font-semibold tabular-nums",
                                  getLivabilityToneByValue(entry.avgLivability)
                                )}
                              >
                                {formatLivabilityFromValue(entry.avgLivability)}
                              </span>
                              <span className={cn("text-right font-semibold tabular-nums", getWeatherTone(entry.avgWeather))}>
                                {entry.avgWeather ?? "NA"}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card className={mutedCardClass}>
                    <CardContent className="p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold">State spotlight</div>
                          <p className="text-xs text-muted-foreground">Average ratings per state.</p>
                        </div>
                        <Select value={stateSpotlightId} onValueChange={setStateSpotlightId}>
                          <SelectTrigger className="h-8 w-full sm:w-[200px]">
                            <SelectValue placeholder="Select state" />
                          </SelectTrigger>
                          <SelectContent>
                            {stateOptions.map((option) => (
                              <SelectItem key={option.id} value={option.id}>
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      {!stateSpotlight ? (
                        <p className="text-sm text-muted-foreground">No state data yet.</p>
                      ) : (
                        <div className="space-y-2 text-sm text-muted-foreground">
                          <div className="flex items-center justify-between">
                            <span>Avg Personal</span>
                            <span className={cn("font-semibold", getPersonalTone(stateSpotlight.avgPersonal))}>
                              {stateSpotlight.avgPersonal ?? "NA"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span>Avg livability</span>
                            <span className={cn("font-semibold", getLivabilityToneByValue(stateSpotlight.avgLivability))}>
                              {formatLivabilityFromValue(stateSpotlight.avgLivability)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span>Avg weather</span>
                            <span className={cn("font-semibold", getWeatherTone(stateSpotlight.avgWeather))}>
                              {stateSpotlight.avgWeather ?? "NA"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span>Places scored</span>
                            <span className="text-foreground">{stateSpotlight.placeCount}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span>Tagged days</span>
                            <span className="text-foreground">{stateSpotlight.taggedDays}</span>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card className={mutedCardClass}>
                    <CardContent className="p-5 space-y-4">
                      <div className="text-sm font-semibold">Top counties (avg Personal)</div>
                      {topCountyPersonal.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No county scores yet.</p>
                      ) : (
                        <div className="space-y-2 text-sm">
                          <div className="grid grid-cols-[minmax(0,1fr)_3.5rem_2.75rem] items-center gap-2 text-[11px] uppercase tracking-[0.3em] text-muted-foreground">
                            <span>County</span>
                            <span className="text-right">Personal</span>
                            <span className="text-right">Liv</span>
                          </div>
                          {topCountyPersonal.map((entry, index) => (
                            <div
                              key={entry.id}
                              className="grid grid-cols-[minmax(0,1fr)_3.5rem_2.75rem] items-center gap-2 text-xs"
                            >
                              <span className="text-foreground truncate">
                                {index + 1}. {entry.label}
                              </span>
                              <span className={cn("text-right font-semibold tabular-nums", getPersonalTone(entry.avgPersonal))}>
                                {entry.avgPersonal ?? "NA"}
                              </span>
                              <span
                                className={cn(
                                  "text-right font-semibold tabular-nums",
                                  getLivabilityToneByValue(entry.avgLivability)
                                )}
                              >
                                {formatLivabilityFromValue(entry.avgLivability)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>

                <Card className={cardClass}>
                  <CardContent className="p-5 space-y-4">
                    <div className="text-sm font-semibold">State component mix</div>
                    <div className="h-60 w-full min-w-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={stateComponentAverages} layout="vertical" margin={{ left: 24, right: 16 }}>
                          <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="hsl(var(--border))" />
                          <ChartXAxis type="number" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }} domain={[0, 5]} />
                          <ChartYAxis type="category" dataKey="label" width={120} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }} />
                          <Tooltip contentStyle={{ background: "rgba(0,0,0,0.8)", border: "1px solid rgba(255,255,255,0.08)" }} />
                          <Bar dataKey="avg" fill={CHART_COLORS.info} radius={[6, 6, 6, 6]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </CardContent>
                </Card>
              </section>

              <section id="neighborhood-lens" className="space-y-4 scroll-mt-24">
                <div className={sectionTitleClass}>Neighborhood lens</div>
                <Card className={cardClass}>
                  <CardContent className="p-5 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold">City neighborhood breakdown</div>
                        <p className="text-xs text-muted-foreground">
                          Select a city to compare its neighborhoods and see the rating spread.
                        </p>
                      </div>
                      <Select value={citySpotlightId} onValueChange={setCitySpotlightId}>
                        <SelectTrigger className="h-8 w-full sm:w-[240px]">
                          <SelectValue placeholder="Select city" />
                        </SelectTrigger>
                        <SelectContent>
                          {neighborhoodCityOptions.map((option) => (
                            <SelectItem key={option.id} value={option.id}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {neighborhoodRows.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No neighborhoods found for this city.</p>
                    ) : (
                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {neighborhoodRows.map((place) => (
                          <div key={place.id} className="rounded-xl border border-white/5 bg-black/70 p-4 space-y-2">
                            <div className="text-sm font-semibold text-foreground truncate">{place.label}</div>
                            <div className="flex items-center justify-between text-xs text-muted-foreground">
                              <span>Personal</span>
                              <span className={cn("font-semibold", getPersonalTone(place.personalScore))}>
                                {place.personalScore ?? "NA"}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-xs text-muted-foreground">
                              <span>Livability</span>
                              <span className={cn("font-semibold", getLivabilityTone(place.livabilityGrade))}>
                                {place.livabilityGrade ?? "NA"}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-xs text-muted-foreground">
                              <span>Tagged days</span>
                              <span className="text-foreground">{place.days}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </section>

              <section id="poi-lab" className="space-y-4 scroll-mt-24">
                <div className={sectionTitleClass}>POI operations</div>
                <div className="grid gap-6 lg:grid-cols-3">
                  <Card className={cardClass}>
                    <CardContent className="p-5 space-y-4">
                      <div className="text-sm font-semibold">POI subtype volume</div>
                      <div className="h-56 w-full min-w-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={poiSubtypeStats} margin={{ left: 12, right: 12 }}>
                            <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="hsl(var(--border))" />
                            <ChartXAxis dataKey="label" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 9 }} />
                            <ChartYAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }} width={28} />
                            <Tooltip contentStyle={{ background: "rgba(0,0,0,0.8)", border: "1px solid rgba(255,255,255,0.08)" }} />
                            <Bar dataKey="count" fill={CHART_COLORS.neutral} radius={[6, 6, 0, 0]} name="POIs" />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>

                  <Card className={mutedCardClass}>
                    <CardContent className="p-5 space-y-4">
                      <div className="text-sm font-semibold">POI utility grades</div>
                      <div className="h-56 w-full min-w-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={poiUtilityDistribution} margin={{ left: 12, right: 12 }}>
                            <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="hsl(var(--border))" />
                            <ChartXAxis dataKey="label" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 9 }} />
                            <ChartYAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }} width={28} />
                            <Tooltip contentStyle={{ background: "rgba(0,0,0,0.8)", border: "1px solid rgba(255,255,255,0.08)" }} />
                            <Bar dataKey="count" fill={CHART_COLORS.info} radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>

                  <Card className={mutedCardClass}>
                    <CardContent className="p-5 space-y-4">
                      <div className="text-sm font-semibold">POI coverage + flags</div>
                      <div className="space-y-2 text-sm text-muted-foreground">
                        <div className="flex items-center justify-between">
                          <span>Total POIs</span>
                          <span className="text-foreground">{poiCoverageStats.total}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Utility grades</span>
                          <span className="text-foreground">{poiCoverageStats.withUtility}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Personal ratings</span>
                          <span className="text-foreground">{poiCoverageStats.withPersonal}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Component ratings</span>
                          <span className="text-foreground">{poiCoverageStats.withRatings}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Notes added</span>
                          <span className="text-foreground">{poiCoverageStats.withNotes}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Frequent / Overnight</span>
                          <span className="text-foreground">
                            {poiCoverageStats.frequent} / {poiCoverageStats.overnight}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Destination / Vacation</span>
                          <span className="text-foreground">
                            {poiCoverageStats.destination} / {poiCoverageStats.vacation}
                          </span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>

                <div className="grid gap-6 lg:grid-cols-3">
                  <Card className={cardClass}>
                    <CardContent className="p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold">Top POIs by subtype</div>
                          <p className="text-xs text-muted-foreground">Top 10 utility + Personal scores.</p>
                        </div>
                        <Select
                          value={poiSubtypeFilter}
                          onValueChange={(value) => setPoiSubtypeFilter(value as PoiSubtypeFilter)}
                          disabled={poiSubtypeOptions.length === 0}
                        >
                          <SelectTrigger className="h-8 w-full sm:w-[180px]">
                            <SelectValue placeholder="Select subtype" />
                          </SelectTrigger>
                          <SelectContent>
                            {poiSubtypeOptions.map((option) => (
                              <SelectItem key={option.value} value={option.value}>
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      {poiSubtypeTopList.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No POIs for this subtype yet.</p>
                      ) : (
                        <div className="space-y-3 text-sm">
                          {poiSubtypeTopList.map((place) => (
                            <div key={place.id} className="flex items-center justify-between gap-3">
                              <span className="text-foreground truncate">{place.label}</span>
                              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                                <span className={cn("font-semibold", getLivabilityTone(place.livabilityGrade))}>
                                  {place.livabilityGrade ?? "NA"}
                                </span>
                                <span className={cn("font-semibold", getPersonalTone(place.personalScore))}>
                                  {place.personalScore ?? "NA"}
                                </span>
                                <span>{place.days}d</span>
                              </span>
                            </div>
                          ))}
                          {poiSubtypeRanked.length > 10 && (
                            <div className="text-xs text-muted-foreground">
                              Showing top 10 of {poiSubtypeRanked.length}.
                            </div>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card className={cn(mutedCardClass, "lg:col-span-2")}>
                    <CardContent className="p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold">POI subtype leaders</div>
                          <p className="text-xs text-muted-foreground">Top utility + Personal per subtype.</p>
                        </div>
                        <Button asChild variant="outline" className="border-white/10 bg-black/70 text-foreground">
                          <Link href="/places">Edit POIs in Places</Link>
                        </Button>
                      </div>
                      {poiSubtypeHighlights.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No subtype scores yet.</p>
                      ) : (
                        <div className="space-y-3 text-sm">
                          {poiSubtypeHighlights.map((entry) => (
                            <div key={entry.subtype} className="rounded-xl border border-white/5 bg-black/70 p-3">
                              <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                                {entry.label}
                              </div>
                              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                                <div className="space-y-1">
                                  <div className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
                                    Utility
                                  </div>
                                  {entry.utilityPlace ? (
                                    <div className="flex items-center justify-between gap-3">
                                      <span className="text-sm text-foreground truncate">
                                        {entry.utilityPlace.label}
                                      </span>
                                      <span
                                        className={cn(
                                          "text-xs font-semibold",
                                          getLivabilityTone(entry.utilityPlace.livabilityGrade)
                                        )}
                                      >
                                        {entry.utilityPlace.livabilityGrade ?? "NA"}
                                      </span>
                                    </div>
                                  ) : (
                                    <div className="text-xs text-muted-foreground">No utility grade yet.</div>
                                  )}
                                </div>
                                <div className="space-y-1">
                                  <div className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
                                    Personal
                                  </div>
                                  {entry.personalPlace ? (
                                    <div className="flex items-center justify-between gap-3">
                                      <span className="text-sm text-foreground truncate">
                                        {entry.personalPlace.label}
                                      </span>
                                      <span
                                        className={cn("text-xs font-semibold", getPersonalTone(entry.personalPlace.personalScore))}
                                      >
                                        {entry.personalPlace.personalScore ?? "NA"}
                                      </span>
                                    </div>
                                  ) : (
                                    <div className="text-xs text-muted-foreground">No Personal score yet.</div>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </section>

              <section id="comparison-lab" className="space-y-4 scroll-mt-24">
                <div className={sectionTitleClass}>Comparison studio</div>
                <Card className={cardClass}>
                  <CardContent className="p-5 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold">Compare up to four places</div>
                        <p className="text-xs text-muted-foreground">
                          Compare like-for-like across any place level or POI subtype.
                        </p>
                      </div>
                      <Select value={comparisonLevel} onValueChange={(value) => setComparisonLevel(value as ComparisonLevel)}>
                        <SelectTrigger className="h-8 w-full sm:w-[200px]">
                          <SelectValue placeholder="Select type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="state">State</SelectItem>
                          <SelectItem value="county">County</SelectItem>
                          <SelectItem value="city">City</SelectItem>
                          <SelectItem value="borough">Borough</SelectItem>
                          <SelectItem value="neighborhood">Neighborhood</SelectItem>
                          <SelectItem value="poi">POI</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-3 md:grid-cols-4">
                      {comparisonSelections.map((value, index) => (
                        <Select
                          key={`compare-${index}`}
                          value={value || "none"}
                          onValueChange={(nextValue) => {
                            setComparisonSelections((prev) => {
                              const updated = [...prev]
                              updated[index] = nextValue === "none" ? "" : nextValue
                              return updated
                            })
                          }}
                        >
                          <SelectTrigger className="h-8">
                            <SelectValue placeholder={`Slot ${index + 1}`} />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Empty slot</SelectItem>
                            {comparisonOptions.map((option) => (
                              <SelectItem key={option.id} value={option.id}>
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ))}
                    </div>
                    {comparisonCards.length === 0 ? (
                      <p className="text-sm text-muted-foreground">Pick at least one place to compare.</p>
                    ) : (
                      <div className={comparisonGridClass}>
                        {comparisonCards.map((place) => {
                          const context = getPlaceContext(place.id)
                          return (
                            <div key={place.id} className="rounded-xl border border-white/5 bg-black/70 p-4 space-y-2">
                              <div className="text-sm font-semibold text-foreground truncate">{place.label}</div>
                              <div className="text-xs text-muted-foreground">
                                Type: {place.placeType.replace("_", " ")}
                              </div>
                              {context.city && (
                                <div className="text-xs text-muted-foreground">City: {context.city}</div>
                              )}
                              {context.county && (
                                <div className="text-xs text-muted-foreground">County: {context.county}</div>
                              )}
                              {context.state && (
                                <div className="text-xs text-muted-foreground">State: {context.state}</div>
                              )}
                              <div className="flex items-center justify-between text-xs text-muted-foreground">
                                <span>Personal</span>
                                <span className={cn("font-semibold", getPersonalTone(place.personalScore))}>
                                  {place.personalScore ?? "NA"}
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-xs text-muted-foreground">
                                <span>Livability</span>
                                <span className={cn("font-semibold", getLivabilityTone(place.livabilityGrade))}>
                                  {place.livabilityGrade ?? "NA"}
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-xs text-muted-foreground">
                                <span>Weather</span>
                                <span className={cn("font-semibold", getWeatherTone(place.weatherRating))}>
                                  {place.weatherRating ?? "NA"}
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-xs text-muted-foreground">
                                <span>Tagged days</span>
                                <span className="text-foreground">{place.days}</span>
                              </div>
                              <div className="flex items-center justify-between text-xs text-muted-foreground">
                                <span>Ratings</span>
                                <span className="text-foreground">
                                  {place.ratingCount ? `${place.ratingCount}/7` : "NA"}
                                </span>
                              </div>
                              {place.cityType && (
                                <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                                  {CITY_TYPE_LABEL_MAP.get(place.cityType) ?? place.cityType}
                                </div>
                              )}
                              {place.poiSubtype && (
                                <div className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
                                  {POI_SUBTYPE_LABEL_MAP.get(place.poiSubtype) ?? place.poiSubtype}
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </section>

              <section id="inventory" className="space-y-4 scroll-mt-24">
                <div className={sectionTitleClass}>Data inventory</div>
                <div className="grid gap-6 lg:grid-cols-3">
                  <Card className={cardClass}>
                    <CardContent className="p-5 space-y-4">
                      <div className="text-sm font-semibold">Metadata gaps</div>
                      <div className="space-y-2 text-sm text-muted-foreground">
                        <div className="flex items-center justify-between">
                          <span>Missing city type</span>
                          <span className="text-foreground">{missingMetadata.missingCityType}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Missing livability</span>
                          <span className="text-foreground">{missingMetadata.missingLivability}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Missing weather</span>
                          <span className="text-foreground">{missingMetadata.missingWeather}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Missing Personal ratings</span>
                          <span className="text-foreground">{missingMetadata.missingPersonal}</span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <Card className={mutedCardClass}>
                    <CardContent className="p-5 space-y-4">
                      <div className="text-sm font-semibold">Place inventory</div>
                      <div className="space-y-2 text-sm text-muted-foreground">
                        {placeTypeStats.map((entry) => (
                          <div key={entry.type} className="flex items-center justify-between">
                            <span className="capitalize">{entry.label}</span>
                            <span className="text-foreground">{entry.count}</span>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>

                  <Card className={mutedCardClass}>
                    <CardContent className="p-5 space-y-4">
                      <div className="text-sm font-semibold">Tag coverage split</div>
                      <div className="h-52 w-full min-w-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Tooltip contentStyle={{ background: "rgba(0,0,0,0.8)", border: "1px solid rgba(255,255,255,0.08)" }} />
                            <Pie
                              data={[
                                { label: "Tagged", value: taggedPlaceCount },
                                { label: "Untagged", value: Math.max(0, places.length - taggedPlaceCount) },
                              ]}
                              dataKey="value"
                              nameKey="label"
                              innerRadius={50}
                              outerRadius={80}
                              paddingAngle={3}
                            >
                              <Cell fill={CHART_COLORS.primary} />
                              <Cell fill={CHART_COLORS.muted} />
                            </Pie>
                            <Legend />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </section>
            </div>
          </div>
        )}
        {showBackToTop && (
          <button
            type="button"
            onClick={handleBackToTop}
            aria-label="Back to top"
            className="fixed bottom-[calc(env(safe-area-inset-bottom)+1.25rem)] right-4 z-30 flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-black/80 text-foreground shadow-[0_8px_20px_rgba(0,0,0,0.45)] transition hover:border-white/30 hover:text-[hsl(var(--magenta))]"
          >
            <ArrowUp className="h-5 w-5" />
          </button>
        )}
      </div>
    </section>
  )
}
