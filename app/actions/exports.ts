"use server"

import { createClient } from "@/lib/supabase-server"
import { EXPORT_DATASET_BY_KEY, type ExportDatasetKey } from "@/lib/exports"

export type ExportDatasetSelection = {
  selected: boolean
  fields: string[]
}

export type ExportRequest = {
  startDate: string
  endDate: string
  includeMissingWeedPurchaseDate: boolean
  includeFriendlyNames: boolean
  datasets: Record<ExportDatasetKey, ExportDatasetSelection>
}

export type ExportResponse = {
  datasets: Record<ExportDatasetKey, Record<string, unknown>[]>
}

const requireUser = async () => {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) {
    throw new Error("Not authenticated")
  }
  return { supabase, user }
}

const uniq = (values: Array<string | null | undefined>) =>
  Array.from(new Set(values.filter((value): value is string => Boolean(value))))

const buildSelect = (fields: string[]) => fields.join(",")

const pickFields = (row: Record<string, unknown>, fields: string[]) => {
  const next: Record<string, unknown> = {}
  fields.forEach((field) => {
    next[field] = row[field] ?? null
  })
  return next
}

const asRows = (data: unknown): Record<string, unknown>[] =>
  Array.isArray(data) ? (data as Record<string, unknown>[]) : []

export async function getExportData(input: ExportRequest): Promise<ExportResponse> {
  const { supabase, user } = await requireUser()
  const { startDate, endDate, includeMissingWeedPurchaseDate, includeFriendlyNames } = input

  if (!startDate || !endDate) {
    throw new Error("Select a start and end date.")
  }

  const selectedKeys = Object.entries(input.datasets)
    .filter(([, selection]) => selection?.selected)
    .map(([key]) => key as ExportDatasetKey)

  if (selectedKeys.length === 0) {
    throw new Error("Select at least one dataset.")
  }

  selectedKeys.forEach((key) => {
    if ((input.datasets[key]?.fields ?? []).length === 0) {
      throw new Error(`Select at least one field for ${EXPORT_DATASET_BY_KEY[key].label}.`)
    }
  })

  const datasets: Partial<Record<ExportDatasetKey, Record<string, unknown>[]>> = {}

  const placeIds = new Set<string>()
  const gymIds = new Set<string>()
  const strainIds = new Set<string>()
  const brandIds = new Set<string>()

  const dailyEntriesSelected = input.datasets.daily_entries?.selected
  const dailyEntryLocationsSelected = input.datasets.daily_entry_locations?.selected
  const workoutEntriesSelected = input.datasets.workout_entries?.selected
  const weedItemsSelected = input.datasets.weed_items?.selected

  if (dailyEntriesSelected) {
    const fields = EXPORT_DATASET_BY_KEY.daily_entries.fields.map((field) => field.key)
    const { data, error } = await supabase
      .from("daily_entries")
      .select(buildSelect(fields))
      .eq("user_id", user.id)
      .gte("date", startDate)
      .lte("date", endDate)
      .order("date", { ascending: true })

    if (error) throw error
    datasets.daily_entries = asRows(data)
  }

  if (dailyEntryLocationsSelected) {
    const { data, error } = await supabase
      .from("daily_entry_locations")
      .select("entry_id, place_id, daily_entries!inner(date, user_id)")
      .eq("daily_entries.user_id", user.id)
      .gte("daily_entries.date", startDate)
      .lte("daily_entries.date", endDate)

    if (error) throw error

    const rows = (data ?? []).map((row: any) => ({
      entry_id: row.entry_id as string,
      place_id: row.place_id as string,
      entry_date: row.daily_entries?.date ?? null,
    }))
    rows.forEach((row) => {
      if (row.place_id) placeIds.add(row.place_id)
    })
    datasets.daily_entry_locations = rows
  }

  if (workoutEntriesSelected) {
    const fields = EXPORT_DATASET_BY_KEY.workout_entries.fields.map((field) => field.key)
    const { data, error } = await supabase
      .from("workout_entries")
      .select(buildSelect(fields))
      .eq("user_id", user.id)
      .gte("date", startDate)
      .lte("date", endDate)
      .order("date", { ascending: true })

    if (error) throw error

    const rows = asRows(data)
    rows.forEach((row) => {
      const gymId = row.gym_id
      if (typeof gymId === "string") gymIds.add(gymId)
    })
    datasets.workout_entries = rows
  }

  if (weedItemsSelected) {
    const fields = EXPORT_DATASET_BY_KEY.weed_items.fields.map((field) => field.key)
    const baseQuery = () =>
      supabase
        .from("weed_items")
        .select(buildSelect(fields))
        .eq("user_id", user.id)
        .order("purchase_date", { ascending: false })

    const { data: dated, error: datedError } = await baseQuery()
      .gte("purchase_date", startDate)
      .lte("purchase_date", endDate)

    if (datedError) throw datedError

    let rows = asRows(dated)
    if (includeMissingWeedPurchaseDate) {
      const { data: missing, error: missingError } = await baseQuery().is("purchase_date", null)
      if (missingError) throw missingError
      rows = rows.concat(asRows(missing))
    }

    rows.forEach((row) => {
      const strainId = row.strain_id
      const brandId = row.brand_id
      const dispensaryId = row.dispensary_place_id
      if (typeof strainId === "string") strainIds.add(strainId)
      if (typeof brandId === "string") brandIds.add(brandId)
      if (typeof dispensaryId === "string") placeIds.add(dispensaryId)
    })
    datasets.weed_items = rows
  }

  const needsStrains = input.datasets.weed_strains?.selected || (includeFriendlyNames && weedItemsSelected)
  const needsBrands =
    input.datasets.weed_brands?.selected ||
    (includeFriendlyNames && (weedItemsSelected || input.datasets.weed_strains?.selected))
  const needsGyms = input.datasets.gyms?.selected || (includeFriendlyNames && workoutEntriesSelected)
  const needsPlaces =
    input.datasets.places?.selected ||
    (includeFriendlyNames && (dailyEntryLocationsSelected || weedItemsSelected || needsGyms))

  let strainRows: Record<string, unknown>[] = []
  if (needsStrains && strainIds.size > 0) {
    const fields = input.datasets.weed_strains?.selected
      ? EXPORT_DATASET_BY_KEY.weed_strains.fields.map((field) => field.key)
      : ["id", "brand_id", "name"]
    const { data, error } = await supabase
      .from("weed_strains")
      .select(buildSelect(fields))
      .eq("user_id", user.id)
      .in("id", Array.from(strainIds))
      .order("name", { ascending: true })

    if (error) throw error
    strainRows = asRows(data)
    strainRows.forEach((row) => {
      const brandId = row.brand_id
      if (typeof brandId === "string") brandIds.add(brandId)
    })
    if (input.datasets.weed_strains?.selected) {
      datasets.weed_strains = strainRows
    }
  } else if (input.datasets.weed_strains?.selected) {
    datasets.weed_strains = []
  }

  let brandRows: Record<string, unknown>[] = []
  if (needsBrands && brandIds.size > 0) {
    const fields = input.datasets.weed_brands?.selected
      ? EXPORT_DATASET_BY_KEY.weed_brands.fields.map((field) => field.key)
      : ["id", "name"]
    const { data, error } = await supabase
      .from("weed_brands")
      .select(buildSelect(fields))
      .eq("user_id", user.id)
      .in("id", Array.from(brandIds))
      .order("name", { ascending: true })

    if (error) throw error
    brandRows = asRows(data)
    if (input.datasets.weed_brands?.selected) {
      datasets.weed_brands = brandRows
    }
  } else if (input.datasets.weed_brands?.selected) {
    datasets.weed_brands = []
  }

  let gymRows: Record<string, unknown>[] = []
  if (needsGyms && gymIds.size > 0) {
    const fields = input.datasets.gyms?.selected
      ? EXPORT_DATASET_BY_KEY.gyms.fields.map((field) => field.key)
      : ["id", "name", "place_id"]
    const { data, error } = await supabase
      .from("gyms")
      .select(buildSelect(fields))
      .eq("user_id", user.id)
      .in("id", Array.from(gymIds))
      .order("name", { ascending: true })

    if (error) throw error
    gymRows = asRows(data)
    gymRows.forEach((row) => {
      const placeId = row.place_id
      if (typeof placeId === "string") placeIds.add(placeId)
    })
    if (input.datasets.gyms?.selected) {
      datasets.gyms = gymRows
    }
  } else if (input.datasets.gyms?.selected) {
    datasets.gyms = []
  }

  let placeRows: Record<string, unknown>[] = []
  if (needsPlaces && placeIds.size > 0) {
    const fields = input.datasets.places?.selected
      ? EXPORT_DATASET_BY_KEY.places.fields.map((field) => field.key)
      : ["id", "name", "parent_id"]
    const { data, error } = await supabase
      .from("places")
      .select(buildSelect(fields))
      .eq("user_id", user.id)
      .in("id", Array.from(placeIds))
      .order("name", { ascending: true })

    if (error) throw error
    placeRows = asRows(data)
    if (input.datasets.places?.selected) {
      datasets.places = placeRows
    }
  } else if (input.datasets.places?.selected) {
    datasets.places = []
  }

  const strainNameById = new Map<string, string>()
  const strainBrandIdById = new Map<string, string>()
  strainRows.forEach((row) => {
    if (typeof row.id === "string" && typeof row.name === "string") {
      strainNameById.set(row.id, row.name)
    }
    if (typeof row.id === "string" && typeof row.brand_id === "string") {
      strainBrandIdById.set(row.id, row.brand_id)
    }
  })

  const brandNameById = new Map<string, string>()
  brandRows.forEach((row) => {
    if (typeof row.id === "string" && typeof row.name === "string") {
      brandNameById.set(row.id, row.name)
    }
  })

  const placeNameById = new Map<string, string>()
  placeRows.forEach((row) => {
    if (typeof row.id === "string" && typeof row.name === "string") {
      placeNameById.set(row.id, row.name)
    }
  })

  const gymNameById = new Map<string, string>()
  gymRows.forEach((row) => {
    if (typeof row.id === "string" && typeof row.name === "string") {
      gymNameById.set(row.id, row.name)
    }
  })

  const addFriendly = (key: ExportDatasetKey, row: Record<string, unknown>) => {
    if (!includeFriendlyNames) return row
    if (key === "daily_entry_locations") {
      return {
        ...row,
        entry_date: row.entry_date ?? null,
        place_name: typeof row.place_id === "string" ? placeNameById.get(row.place_id) ?? null : null,
      }
    }
    if (key === "workout_entries") {
      return {
        ...row,
        gym_name: typeof row.gym_id === "string" ? gymNameById.get(row.gym_id) ?? null : null,
      }
    }
    if (key === "weed_items") {
      const strainBrandId =
        typeof row.strain_id === "string" ? strainBrandIdById.get(row.strain_id) ?? null : null
      const resolvedBrandId = typeof row.brand_id === "string" ? row.brand_id : strainBrandId
      return {
        ...row,
        strain_name: typeof row.strain_id === "string" ? strainNameById.get(row.strain_id) ?? null : null,
        brand_name: resolvedBrandId ? brandNameById.get(resolvedBrandId) ?? null : null,
        dispensary_name:
          typeof row.dispensary_place_id === "string" ? placeNameById.get(row.dispensary_place_id) ?? null : null,
      }
    }
    if (key === "weed_strains") {
      return {
        ...row,
        brand_name: typeof row.brand_id === "string" ? brandNameById.get(row.brand_id) ?? null : null,
      }
    }
    if (key === "places") {
      return {
        ...row,
        parent_name: typeof row.parent_id === "string" ? placeNameById.get(row.parent_id) ?? null : null,
      }
    }
    if (key === "gyms") {
      return {
        ...row,
        place_name: typeof row.place_id === "string" ? placeNameById.get(row.place_id) ?? null : null,
      }
    }
    return row
  }

  selectedKeys.forEach((key) => {
    const selection = input.datasets[key]
    const dataset = EXPORT_DATASET_BY_KEY[key]
    const baseFields = dataset.fields.map((field) => field.key)
    const selectedFields = baseFields.filter((field) => selection.fields.includes(field))
    const friendlyFields = includeFriendlyNames ? (dataset.friendlyFields ?? []).map((field) => field.key) : []
    const outputFields = selectedFields.concat(friendlyFields)
    const rows = (datasets[key] ?? []).map((row) => pickFields(addFriendly(key, row), outputFields))
    datasets[key] = rows
  })

  return { datasets: datasets as Record<ExportDatasetKey, Record<string, unknown>[]> }
}
