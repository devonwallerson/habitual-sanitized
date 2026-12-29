import type {
  EventWithUsage,
  FlightDrilldownValue,
  LodgingDrilldownValue,
  RoadTripDrilldownValue,
  SaunaDrilldownValue,
} from "@/components/events-selector"

type GymPlaceResolver = (gymId: string) => string | null | undefined

const extractFlightAirportIds = (events: EventWithUsage[]) => {
  const ids: string[] = []
  events.forEach((event) => {
    if (event.drilldown?.type !== "flight") return
    const value = event.drilldown.value as FlightDrilldownValue
    const legs = value?.legs ?? []
    legs.forEach((leg) => {
      if (leg.from) ids.push(leg.from)
      if (leg.to) ids.push(leg.to)
    })
  })
  return ids
}

const extractRoadTripCityIds = (events: EventWithUsage[]) => {
  const ids: string[] = []
  events.forEach((event) => {
    if (event.drilldown?.type !== "road_trip") return
    const value = event.drilldown.value as RoadTripDrilldownValue
    if (value?.start) ids.push(value.start)
    if (value?.end) ids.push(value.end)
    ;(value?.stops ?? []).forEach((stop) => {
      if (stop) ids.push(stop)
    })
  })
  return ids
}

const extractLodgingPlaceIds = (events: EventWithUsage[]) => {
  const ids: string[] = []
  events.forEach((event) => {
    if (event.drilldown?.type !== "lodging") return
    const value = event.drilldown.value as LodgingDrilldownValue
    if (value?.placeId) ids.push(value.placeId)
  })
  return ids
}

const extractSaunaPlaceIds = (events: EventWithUsage[]) => {
  const ids: string[] = []
  events.forEach((event) => {
    if (event.drilldown?.type !== "sauna") return
    const value = event.drilldown.value as SaunaDrilldownValue
    if (value?.placeId) ids.push(value.placeId)
  })
  return ids
}

const extractGymIds = (events: EventWithUsage[]) =>
  events.map((event) => event.gymId).filter((id): id is string => Boolean(id))

export const deriveEventLocationIds = (
  events: EventWithUsage[],
  resolveGymPlaceId: GymPlaceResolver
) => {
  const ids = [
    ...extractFlightAirportIds(events),
    ...extractRoadTripCityIds(events),
    ...extractLodgingPlaceIds(events),
    ...extractSaunaPlaceIds(events),
  ]

  extractGymIds(events).forEach((gymId) => {
    const placeId = resolveGymPlaceId(gymId)
    if (placeId) ids.push(placeId)
  })

  return Array.from(new Set(ids))
}
