export type PlaceType = "country" | "state" | "county" | "borough" | "city" | "neighborhood" | "poi"
export type ResidencyStatus = "current" | "previous"
export type PoiSubtype =
  | "airport"
  | "poi"
  | "house"
  | "hotel"
  | "airbnb"
  | "beach"
  | "park"
  | "national_park"
  | "food"
  | "mall"
  | "school"
  | "library"
  | "cafe"
  | "restaurant"
  | "gym"
  | "dispensary"
  | "metro_station"
export type CityType =
  | "rural"
  | "suburban_sparse"
  | "suburban_dense"
  | "xs_city"
  | "s_city"
  | "medium_city"
  | "large_city"
  | "xl_city"
  | "megacity"

export const CITY_TYPE_OPTIONS: { value: CityType; label: string }[] = [
  { value: "rural", label: "Rural" },
  { value: "suburban_sparse", label: "Suburban Sparse" },
  { value: "suburban_dense", label: "Suburban Dense" },
  { value: "xs_city", label: "XS City" },
  { value: "s_city", label: "Small City" },
  { value: "medium_city", label: "Medium City" },
  { value: "large_city", label: "Large City" },
  { value: "xl_city", label: "XL City" },
  { value: "megacity", label: "Megacity" },
]

export const POI_SUBTYPE_OPTIONS: { value: PoiSubtype; label: string }[] = [
  { value: "airport", label: "Airport" },
  { value: "poi", label: "POI" },
  { value: "house", label: "House" },
  { value: "hotel", label: "Hotel" },
  { value: "airbnb", label: "Airbnb" },
  { value: "beach", label: "Beach" },
  { value: "park", label: "Park" },
  { value: "national_park", label: "National Park" },
  { value: "food", label: "Food" },
  { value: "mall", label: "Mall" },
  { value: "school", label: "School" },
  { value: "library", label: "Library" },
  { value: "cafe", label: "Cafe" },
  { value: "restaurant", label: "Restaurant" },
  { value: "gym", label: "Gym" },
  { value: "dispensary", label: "Dispensary" },
  { value: "metro_station", label: "Metro station" },
]

export const PLACE_PARENT_RULES: Record<PlaceType, PlaceType[]> = {
  country: [],
  state: ["country"],
  county: ["state"],
  borough: ["city"],
  city: ["state", "county"],
  neighborhood: ["city", "borough"],
  poi: ["neighborhood", "city", "borough", "state"],
}

export const isValidParentType = (childType: PlaceType, parentType: PlaceType) =>
  PLACE_PARENT_RULES[childType].includes(parentType)
