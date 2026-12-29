export type CarsHomeMode = "top" | "brands" | "all"

type CarsHomeBrowseState = {
  searchTerm: string
  activeFilters: string[]
  homeMode: CarsHomeMode
}

type CarsBrandBrowseState = {
  brandId: string
  searchTerm: string
  activeFilters: string[]
}

type CarsDetailBackContext =
  | { type: "home" }
  | { type: "list"; listId: string }
  | { type: "brand"; brandId: string }

const CARS_HOME_BROWSE_STATE_KEY = "cars:home-browse-state"
const CARS_BRAND_BROWSE_STATE_KEY = "cars:brand-browse-state"
const CARS_DETAIL_BACK_CONTEXT_KEY = "cars:detail-back-context"

const readSessionJson = <T,>(key: string): T | null => {
  if (typeof window === "undefined") return null
  const raw = window.sessionStorage.getItem(key)
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    window.sessionStorage.removeItem(key)
    return null
  }
}

const writeSessionJson = (key: string, value: unknown) => {
  if (typeof window === "undefined") return
  window.sessionStorage.setItem(key, JSON.stringify(value))
}

export const readCarsHomeBrowseState = (): CarsHomeBrowseState | null => {
  const parsed = readSessionJson<
    Partial<Omit<CarsHomeBrowseState, "homeMode"> & { homeMode: CarsHomeMode | "favorites" }>
  >(CARS_HOME_BROWSE_STATE_KEY)
  if (!parsed) return null
  if (typeof parsed.searchTerm !== "string" || !Array.isArray(parsed.activeFilters)) return null
  const normalizedMode =
    parsed.homeMode === "favorites"
      ? "top"
      : parsed.homeMode === "top" || parsed.homeMode === "brands" || parsed.homeMode === "all"
        ? parsed.homeMode
        : null
  if (!normalizedMode) return null
  return {
    searchTerm: parsed.searchTerm,
    activeFilters: parsed.activeFilters.filter((value): value is string => typeof value === "string"),
    homeMode: normalizedMode,
  }
}

export const writeCarsHomeBrowseState = (state: CarsHomeBrowseState) => {
  writeSessionJson(CARS_HOME_BROWSE_STATE_KEY, state)
}

export const readCarsBrandBrowseState = (): CarsBrandBrowseState | null => {
  const parsed = readSessionJson<Partial<CarsBrandBrowseState>>(CARS_BRAND_BROWSE_STATE_KEY)
  if (!parsed) return null
  if (typeof parsed.brandId !== "string" || typeof parsed.searchTerm !== "string" || !Array.isArray(parsed.activeFilters)) {
    return null
  }
  return {
    brandId: parsed.brandId,
    searchTerm: parsed.searchTerm,
    activeFilters: parsed.activeFilters.filter((value): value is string => typeof value === "string"),
  }
}

export const writeCarsBrandBrowseState = (state: CarsBrandBrowseState) => {
  writeSessionJson(CARS_BRAND_BROWSE_STATE_KEY, state)
}

export const readCarsDetailBackContext = (): CarsDetailBackContext | null => {
  const parsed = readSessionJson<Partial<CarsDetailBackContext>>(CARS_DETAIL_BACK_CONTEXT_KEY)
  if (!parsed) return null
  if (parsed.type === "home") return { type: "home" }
  if (parsed.type === "list" && typeof parsed.listId === "string") {
    return { type: "list", listId: parsed.listId }
  }
  if (parsed.type === "brand" && typeof parsed.brandId === "string") {
    return { type: "brand", brandId: parsed.brandId }
  }
  return null
}

export const writeCarsDetailBackContext = (context: CarsDetailBackContext) => {
  writeSessionJson(CARS_DETAIL_BACK_CONTEXT_KEY, context)
}
