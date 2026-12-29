"use server"

import { createClient } from "@/lib/supabase-server"
import type { CarList, CarListItemWithCar, CarListType, CarListWithItems } from "@/lib/car-lists"
import { CAR_SELECT_COLUMNS, mapCarRow, type CarRow } from "@/lib/car-records"

interface CarListRow {
  id: string
  user_id: string
  name: string
  notes: string | null
  list_type: CarListType
  pinned_flag: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

interface CarListItemRow {
  id: string
  user_id: string
  list_id: string
  car_id: string
  notes: string | null
  sort_order: number
  created_at: string
  updated_at: string
  car: CarRow[] | CarRow | null
}

const LIST_SELECT_COLUMNS = "id, user_id, name, notes, list_type, pinned_flag, sort_order, created_at, updated_at"
const LIST_ITEM_SELECT_COLUMNS =
  `id, user_id, list_id, car_id, notes, sort_order, created_at, updated_at, car:cars(${CAR_SELECT_COLUMNS})`

const mapCarListRow = (row: CarListRow): CarList => ({
  id: row.id,
  name: row.name,
  notes: row.notes ?? undefined,
  listType: row.list_type,
  pinnedFlag: row.pinned_flag,
  sortOrder: row.sort_order,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const mapCarListItemRow = (row: CarListItemRow): CarListItemWithCar | null => {
  const carRow = Array.isArray(row.car) ? row.car[0] : row.car
  if (!carRow) return null
  return {
    id: row.id,
    listId: row.list_id,
    carId: row.car_id,
    notes: row.notes ?? undefined,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    car: mapCarRow(carRow),
  }
}

async function requireUser() {
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  if (error || !user) {
    throw new Error("Not authenticated")
  }
  return { supabase, user }
}

async function getNextListSortOrder(userId: string) {
  const { supabase } = await requireUser()
  const { data, error } = await supabase
    .from("car_lists")
    .select("sort_order")
    .eq("user_id", userId)
    .order("sort_order", { ascending: false })
    .limit(1)

  if (error) throw error
  return typeof data?.[0]?.sort_order === "number" ? data[0].sort_order + 1 : 0
}

async function getNextListItemSortOrder(userId: string, listId: string) {
  const { supabase } = await requireUser()
  const { data, error } = await supabase
    .from("car_list_items")
    .select("sort_order")
    .eq("user_id", userId)
    .eq("list_id", listId)
    .order("sort_order", { ascending: false })
    .limit(1)

  if (error) throw error
  return typeof data?.[0]?.sort_order === "number" ? data[0].sort_order + 1 : 0
}

export async function getCarLists(): Promise<CarListWithItems[]> {
  const { supabase, user } = await requireUser()
  const [{ data: listData, error: listError }, { data: itemData, error: itemError }] = await Promise.all([
    supabase
      .from("car_lists")
      .select(LIST_SELECT_COLUMNS)
      .eq("user_id", user.id)
      .order("pinned_flag", { ascending: false })
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("car_list_items")
      .select(LIST_ITEM_SELECT_COLUMNS)
      .eq("user_id", user.id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ])

  if (listError) throw listError
  if (itemError) throw itemError

  const itemsByListId = new Map<string, CarListItemWithCar[]>()
  ;((itemData as unknown as CarListItemRow[] | null) ?? []).forEach((row) => {
    const mapped = mapCarListItemRow(row)
    if (!mapped) return
    const items = itemsByListId.get(row.list_id) ?? []
    items.push(mapped)
    itemsByListId.set(row.list_id, items)
  })

  return ((listData as CarListRow[] | null) ?? []).map((row) => ({
    ...mapCarListRow(row),
    items: itemsByListId.get(row.id) ?? [],
  }))
}

export async function getCarListById(id: string): Promise<CarListWithItems | null> {
  const lists = await getCarLists()
  return lists.find((list) => list.id === id) ?? null
}

export async function createCarList(input: {
  name: string
  notes?: string | null
  listType?: CarListType
  pinnedFlag?: boolean
  sortOrder?: number | null
}): Promise<CarList> {
  const { supabase, user } = await requireUser()
  const normalizedName = input.name.trim()
  if (!normalizedName) {
    throw new Error("List name is required.")
  }
  const sortOrder = typeof input.sortOrder === "number" ? input.sortOrder : await getNextListSortOrder(user.id)
  const { data, error } = await supabase
    .from("car_lists")
    .insert({
      user_id: user.id,
      name: normalizedName,
      notes: input.notes?.trim() || null,
      list_type: input.listType ?? "general",
      pinned_flag: input.pinnedFlag ?? false,
      sort_order: sortOrder,
    })
    .select(LIST_SELECT_COLUMNS)
    .single()

  if (error) throw error
  return mapCarListRow(data as CarListRow)
}

export async function updateCarList(input: {
  id: string
  name: string
  notes?: string | null
  listType: CarListType
  pinnedFlag: boolean
  sortOrder: number
}): Promise<CarList> {
  const { supabase, user } = await requireUser()
  const normalizedName = input.name.trim()
  if (!normalizedName) {
    throw new Error("List name is required.")
  }
  const { data, error } = await supabase
    .from("car_lists")
    .update({
      name: normalizedName,
      notes: input.notes?.trim() || null,
      list_type: input.listType,
      pinned_flag: input.pinnedFlag,
      sort_order: input.sortOrder,
    })
    .eq("user_id", user.id)
    .eq("id", input.id)
    .select(LIST_SELECT_COLUMNS)
    .single()

  if (error) throw error
  return mapCarListRow(data as CarListRow)
}

export async function deleteCarList(id: string) {
  const { supabase, user } = await requireUser()
  const { error } = await supabase.from("car_lists").delete().eq("user_id", user.id).eq("id", id)
  if (error) throw error
  return { success: true }
}

export async function addCarToList(input: {
  listId: string
  carId: string
  notes?: string | null
  sortOrder?: number | null
}): Promise<CarListItemWithCar> {
  const { supabase, user } = await requireUser()
  if (!input.listId.trim()) {
    throw new Error("List is required.")
  }
  if (!input.carId.trim()) {
    throw new Error("Car is required.")
  }
  const sortOrder = typeof input.sortOrder === "number" ? input.sortOrder : await getNextListItemSortOrder(user.id, input.listId)
  const payload = {
    user_id: user.id,
    list_id: input.listId,
    car_id: input.carId,
    notes: input.notes?.trim() || null,
    sort_order: sortOrder,
  }

  const { data, error } = await supabase
    .from("car_list_items")
    .insert(payload)
    .select(LIST_ITEM_SELECT_COLUMNS)
    .single()

  if (error) {
    if (error.code === "23505") {
      const { data: existing, error: existingError } = await supabase
        .from("car_list_items")
        .select(LIST_ITEM_SELECT_COLUMNS)
        .eq("user_id", user.id)
        .eq("list_id", input.listId)
        .eq("car_id", input.carId)
        .single()
      if (existingError) throw existingError
      const mapped = mapCarListItemRow(existing as unknown as CarListItemRow)
      if (!mapped) throw new Error("Failed to load existing list item.")
      return mapped
    }
    throw error
  }

  const mapped = mapCarListItemRow(data as unknown as CarListItemRow)
  if (!mapped) {
    throw new Error("Failed to map added list item.")
  }
  return mapped
}

export async function updateCarListItem(input: {
  id: string
  listId: string
  carId: string
  notes?: string | null
  sortOrder: number
}): Promise<CarListItemWithCar> {
  const { supabase, user } = await requireUser()
  if (!input.id.trim()) {
    throw new Error("List item is required.")
  }
  if (!input.listId.trim()) {
    throw new Error("List is required.")
  }
  if (!input.carId.trim()) {
    throw new Error("Car is required.")
  }
  const { data, error } = await supabase
    .from("car_list_items")
    .update({
      list_id: input.listId,
      car_id: input.carId,
      notes: input.notes?.trim() || null,
      sort_order: input.sortOrder,
    })
    .eq("user_id", user.id)
    .eq("id", input.id)
    .select(LIST_ITEM_SELECT_COLUMNS)
    .single()

  if (error) throw error
  const mapped = mapCarListItemRow(data as unknown as CarListItemRow)
  if (!mapped) {
    throw new Error("Failed to map updated list item.")
  }
  return mapped
}

export async function deleteCarListItem(id: string) {
  const { supabase, user } = await requireUser()
  if (!id.trim()) {
    throw new Error("List item is required.")
  }
  const { error } = await supabase.from("car_list_items").delete().eq("user_id", user.id).eq("id", id)
  if (error) throw error
  return { success: true }
}
