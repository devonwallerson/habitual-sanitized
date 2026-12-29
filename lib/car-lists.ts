import type { Car } from "@/lib/cars-mock"

export type CarListType = "general" | "hot" | "comparison"

export type CarList = {
  id: string
  name: string
  notes?: string
  listType: CarListType
  pinnedFlag: boolean
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export type CarListItem = {
  id: string
  listId: string
  carId: string
  notes?: string
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export type CarListItemWithCar = CarListItem & {
  car: Car
}

export type CarListWithItems = CarList & {
  items: CarListItemWithCar[]
}
