export type TravelTripType =
  | "road_trip"
  | "flight"
  | "mixed"
  | "staycation"
  | "local"
  | "other"

export const TRAVEL_TRIP_TYPES: Array<{ value: TravelTripType; label: string }> = [
  { value: "road_trip", label: "Road trip" },
  { value: "flight", label: "Flight" },
  { value: "mixed", label: "Mixed" },
  { value: "staycation", label: "Staycation" },
  { value: "local", label: "Local" },
  { value: "other", label: "Other" },
]

export interface TravelTrip {
  id: string
  name: string
  startDate: string
  endDate: string
  tripType: TravelTripType | null
  rating: number | null
  notes?: string | null
  createdAt?: string
  updatedAt?: string
}

export interface TravelTripLocation {
  id: string
  tripId: string
  placeId: string | null
  role?: string | null
  notes?: string | null
  createdAt?: string
}

export interface TravelTripEvent {
  id: string
  tripId: string
  eventId: string
  eventDate?: string | null
  drilldown?: Record<string, unknown> | null
  createdAt?: string
}

export interface TravelTripCarLink {
  id: string
  tripId: string
  carId: string
  createdAt?: string
}
