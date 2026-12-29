"use client"

import type { GymRow } from "@/app/actions/gyms"
import type { PlaceRow } from "@/app/actions/places"

const PLACE_CREATED_EVENT = "habitual:picker:place-created"
const GYM_UPSERTED_EVENT = "habitual:picker:gym-upserted"

type PlaceCreatedDetail = {
  place: PlaceRow
}

type GymUpsertedDetail = {
  gym: GymRow
}

export const emitPlaceCreated = (place: PlaceRow) => {
  if (typeof window === "undefined") return
  window.dispatchEvent(
    new CustomEvent<PlaceCreatedDetail>(PLACE_CREATED_EVENT, {
      detail: { place },
    })
  )
}

export const emitGymUpserted = (gym: GymRow) => {
  if (typeof window === "undefined") return
  window.dispatchEvent(
    new CustomEvent<GymUpsertedDetail>(GYM_UPSERTED_EVENT, {
      detail: { gym },
    })
  )
}

export const subscribePlaceCreated = (handler: (place: PlaceRow) => void) => {
  if (typeof window === "undefined") return () => {}
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<PlaceCreatedDetail>).detail
    if (!detail?.place) return
    handler(detail.place)
  }
  window.addEventListener(PLACE_CREATED_EVENT, listener as EventListener)
  return () => {
    window.removeEventListener(PLACE_CREATED_EVENT, listener as EventListener)
  }
}

export const subscribeGymUpserted = (handler: (gym: GymRow) => void) => {
  if (typeof window === "undefined") return () => {}
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<GymUpsertedDetail>).detail
    if (!detail?.gym) return
    handler(detail.gym)
  }
  window.addEventListener(GYM_UPSERTED_EVENT, listener as EventListener)
  return () => {
    window.removeEventListener(GYM_UPSERTED_EVENT, listener as EventListener)
  }
}
