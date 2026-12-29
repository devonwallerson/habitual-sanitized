"use server"

import { createClient } from "@/lib/supabase-server"
import type {
  WeedBrand,
  WeedContextTag,
  WeedEnjoymentGrade,
  WeedExtractionType,
  WeedItem,
  WeedItemContextTag,
  WeedItemTerpene,
  WeedProductType,
  WeedRatings,
  WeedStrain,
  WeedStrainTerpene,
  WeedTerpene,
} from "@/lib/weed"

export interface WeedBrandRow {
  id: string
  name: string
  notes: string | null
  photo_url: string | null
}

export interface WeedStrainRow {
  id: string
  brand_id: string | null
  name: string
  strain_type: string
  notes: string | null
}

export interface WeedItemRow {
  id: string
  strain_id: string
  brand_id: string | null
  product_name: string
  product_type: string
  extraction_type: string | null
  dispensary_place_id: string | null
  amount_grams: number | null
  edible_mg_each: number | null
  edible_count: number | null
  thc_percent: number | null
  hardware_quality: number | null
  clogging_rate: number | null
  burn_quality: number | null
  edible_duration: number | null
  enjoyment_grade: string | null
  track_stash: boolean | null
  price: number | null
  purchase_date: string | null
  end_date: string | null
  notes: string | null
  photo_url: string | null
  rating_effects: number | null
  rating_flavor: number | null
  rating_comfort_side_effects: number | null
  rating_potency_control: number | null
  rating_value: number | null
  method_ratings: Record<string, WeedRatings> | null
}

export interface WeedTerpeneRow {
  id: string
  name: string
}

export interface WeedContextTagRow {
  id: string
  name: string
}

export interface WeedItemTerpeneRow {
  item_id: string
  terpene_id: string
}

export interface WeedItemContextTagRow {
  item_id: string
  tag_id: string
}

export interface WeedStrainTerpeneRow {
  strain_id: string
  terpene_id: string
}

const mapBrandRow = (row: WeedBrandRow): WeedBrand => ({
  id: row.id,
  name: row.name,
  notes: row.notes ?? undefined,
  photoUrl: row.photo_url ?? undefined,
})

const mapStrainRow = (row: WeedStrainRow): WeedStrain => ({
  id: row.id,
  brandId: row.brand_id,
  name: row.name,
  strainType: row.strain_type as WeedStrain["strainType"],
  notes: row.notes ?? undefined,
})

const mapRatings = (row: WeedItemRow): WeedRatings => ({
  effects: row.rating_effects ?? undefined,
  flavor: row.rating_flavor ?? undefined,
  comfortSideEffects: row.rating_comfort_side_effects ?? undefined,
  potencyControl: row.rating_potency_control ?? undefined,
  value: row.rating_value ?? undefined,
})

const mapItemRow = (row: WeedItemRow): WeedItem => ({
  id: row.id,
  strainId: row.strain_id,
  brandId: row.brand_id,
  productName: row.product_name,
  productType: row.product_type as WeedProductType,
  extractionType: row.extraction_type as WeedExtractionType | null,
  dispensaryPlaceId: row.dispensary_place_id,
  amountGrams: row.amount_grams ?? undefined,
  edibleMgEach: row.edible_mg_each ?? undefined,
  edibleCount: row.edible_count ?? undefined,
  thcPercent: row.thc_percent ?? undefined,
  hardwareQuality: row.hardware_quality ?? undefined,
  cloggingRate: row.clogging_rate ?? undefined,
  burnQuality: row.burn_quality ?? undefined,
  edibleDuration: row.edible_duration ?? undefined,
  enjoymentGrade: row.enjoyment_grade as WeedEnjoymentGrade | null,
  trackStash: row.track_stash ?? undefined,
  price: row.price ?? undefined,
  purchaseDate: row.purchase_date ?? undefined,
  endDate: row.end_date ?? undefined,
  notes: row.notes ?? undefined,
  photoUrl: row.photo_url ?? undefined,
  ratings: mapRatings(row),
  methodRatings: row.method_ratings ?? undefined,
})

const mapTerpeneRow = (row: WeedTerpeneRow): WeedTerpene => ({
  id: row.id,
  name: row.name,
})

const mapTagRow = (row: WeedContextTagRow): WeedContextTag => ({
  id: row.id,
  name: row.name,
})

const mapItemTerpeneRow = (row: WeedItemTerpeneRow): WeedItemTerpene => ({
  itemId: row.item_id,
  terpeneId: row.terpene_id,
})

const mapItemContextTagRow = (row: WeedItemContextTagRow): WeedItemContextTag => ({
  itemId: row.item_id,
  tagId: row.tag_id,
})

const mapStrainTerpeneRow = (row: WeedStrainTerpeneRow): WeedStrainTerpene => ({
  strainId: row.strain_id,
  terpeneId: row.terpene_id,
})

const buildWeedItemPayload = (input: WeedItemInput) => {
  const isEdible = input.productType === "edible"
  const allowsExtraction =
    input.productType === "cartridge" || input.productType === "disposable" || input.productType === "concentrate"
  const methodRatings =
    input.methodRatings && Object.keys(input.methodRatings).length > 0 ? input.methodRatings : null
  return {
    strain_id: input.strainId,
    brand_id: input.brandId ?? null,
    product_name: input.productName.trim(),
    product_type: input.productType,
    extraction_type: allowsExtraction ? input.extractionType ?? null : null,
    dispensary_place_id: input.dispensaryPlaceId ?? null,
    amount_grams: isEdible ? null : typeof input.amountGrams === "number" ? input.amountGrams : null,
    edible_mg_each: isEdible ? (typeof input.edibleMgEach === "number" ? input.edibleMgEach : null) : null,
    edible_count: isEdible ? (typeof input.edibleCount === "number" ? input.edibleCount : null) : null,
    thc_percent: typeof input.thcPercent === "number" ? input.thcPercent : null,
    hardware_quality: typeof input.hardwareQuality === "number" ? input.hardwareQuality : null,
    clogging_rate: typeof input.cloggingRate === "number" ? input.cloggingRate : null,
    burn_quality: typeof input.burnQuality === "number" ? input.burnQuality : null,
    edible_duration: typeof input.edibleDuration === "number" ? input.edibleDuration : null,
    enjoyment_grade: input.enjoymentGrade ?? null,
    track_stash: typeof input.trackStash === "boolean" ? input.trackStash : null,
    price: typeof input.price === "number" ? input.price : null,
    purchase_date: input.purchaseDate ?? null,
    end_date: input.endDate ?? null,
    notes: input.notes?.trim() || null,
    photo_url: input.photoUrl?.trim() || null,
    rating_effects: input.ratings.effects ?? null,
    rating_flavor: input.ratings.flavor ?? null,
    rating_comfort_side_effects: input.ratings.comfortSideEffects ?? null,
    rating_potency_control: input.ratings.potencyControl ?? null,
    rating_value: input.ratings.value ?? null,
    method_ratings: methodRatings,
  }
}

async function requireUser() {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) {
    throw new Error("Not authenticated")
  }
  return { supabase, user }
}

export type WeedBrandInput = {
  name: string
  notes?: string | null
  photoUrl?: string | null
}

export type WeedStrainInput = {
  brandId?: string | null
  name: string
  strainType: WeedStrain["strainType"]
  notes?: string | null
}

export type WeedItemInput = {
  strainId: string
  brandId?: string | null
  productName: string
  productType: WeedProductType
  extractionType?: WeedExtractionType | null
  dispensaryPlaceId?: string | null
  amountGrams?: number | null
  edibleMgEach?: number | null
  edibleCount?: number | null
  thcPercent?: number | null
  hardwareQuality?: number | null
  cloggingRate?: number | null
  burnQuality?: number | null
  edibleDuration?: number | null
  enjoymentGrade?: WeedEnjoymentGrade | null
  trackStash?: boolean | null
  price?: number | null
  purchaseDate?: string | null
  endDate?: string | null
  notes?: string | null
  photoUrl?: string | null
  ratings: WeedRatings
  methodRatings?: WeedItem["methodRatings"] | null
}

export type WeedTerpeneInput = {
  name: string
}

export type WeedContextTagInput = {
  name: string
}

export interface WeedBootstrapPayload {
  items: WeedItem[]
  brands: WeedBrand[]
  strains: WeedStrain[]
  terpenes: WeedTerpene[]
  tags: WeedContextTag[]
  itemTerpenes: WeedItemTerpene[]
  itemTags: WeedItemContextTag[]
  strainTerpenes: WeedStrainTerpene[]
}

export async function getWeedBootstrapData(): Promise<WeedBootstrapPayload> {
  const { supabase, user } = await requireUser()
  const [
    brandsResult,
    strainsResult,
    itemsResult,
    terpenesResult,
    tagsResult,
    itemTerpenesResult,
    itemTagsResult,
    strainTerpenesResult,
  ] = await Promise.all([
    supabase
      .from("weed_brands")
      .select("id, name, notes, photo_url")
      .eq("user_id", user.id)
      .order("name", { ascending: true }),
    supabase
      .from("weed_strains")
      .select("id, brand_id, name, strain_type, notes")
      .eq("user_id", user.id)
      .order("name", { ascending: true }),
    supabase
      .from("weed_items")
      .select(`id, strain_id, brand_id, product_name, product_type, extraction_type, dispensary_place_id,
      amount_grams, edible_mg_each, edible_count, thc_percent, hardware_quality, clogging_rate, burn_quality, edible_duration,
      enjoyment_grade, track_stash,
      price, purchase_date, end_date, notes, photo_url,
      rating_effects, rating_flavor, rating_comfort_side_effects, rating_potency_control, rating_value, method_ratings`)
      .eq("user_id", user.id)
      .order("purchase_date", { ascending: false }),
    supabase
      .from("weed_terpenes")
      .select("id, name")
      .eq("user_id", user.id)
      .order("name", { ascending: true }),
    supabase
      .from("weed_context_tags")
      .select("id, name")
      .eq("user_id", user.id)
      .order("name", { ascending: true }),
    supabase.from("weed_item_terpenes").select("item_id, terpene_id"),
    supabase.from("weed_item_context_tags").select("item_id, tag_id"),
    supabase.from("weed_strain_terpenes").select("strain_id, terpene_id"),
  ])

  if (brandsResult.error) throw brandsResult.error
  if (strainsResult.error) throw strainsResult.error
  if (itemsResult.error) throw itemsResult.error
  if (terpenesResult.error) throw terpenesResult.error
  if (tagsResult.error) throw tagsResult.error
  if (itemTerpenesResult.error) throw itemTerpenesResult.error
  if (itemTagsResult.error) throw itemTagsResult.error
  if (strainTerpenesResult.error) throw strainTerpenesResult.error

  return {
    items: (itemsResult.data as WeedItemRow[] | null)?.map(mapItemRow) ?? [],
    brands: (brandsResult.data as WeedBrandRow[] | null)?.map(mapBrandRow) ?? [],
    strains: (strainsResult.data as WeedStrainRow[] | null)?.map(mapStrainRow) ?? [],
    terpenes: (terpenesResult.data as WeedTerpeneRow[] | null)?.map(mapTerpeneRow) ?? [],
    tags: (tagsResult.data as WeedContextTagRow[] | null)?.map(mapTagRow) ?? [],
    itemTerpenes:
      (itemTerpenesResult.data as WeedItemTerpeneRow[] | null)?.map(mapItemTerpeneRow) ?? [],
    itemTags:
      (itemTagsResult.data as WeedItemContextTagRow[] | null)?.map(mapItemContextTagRow) ?? [],
    strainTerpenes:
      (strainTerpenesResult.data as WeedStrainTerpeneRow[] | null)?.map(mapStrainTerpeneRow) ?? [],
  }
}

export async function getWeedBrands(): Promise<WeedBrand[]> {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("weed_brands")
    .select("id, name, notes, photo_url")
    .eq("user_id", user.id)
    .order("name", { ascending: true })

  if (error) throw error
  return (data as WeedBrandRow[])?.map(mapBrandRow) ?? []
}

export async function createWeedBrand(input: WeedBrandInput) {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("weed_brands")
    .insert({
      user_id: user.id,
      name: input.name.trim(),
      notes: input.notes?.trim() || null,
      photo_url: input.photoUrl?.trim() || null,
    })
    .select("id, name, notes, photo_url")
    .single()

  if (error) throw error
  return mapBrandRow(data as WeedBrandRow)
}

export async function updateWeedBrand(input: WeedBrandInput & { id: string }) {
  const { supabase, user } = await requireUser()
  const { error } = await supabase
    .from("weed_brands")
    .update({
      name: input.name.trim(),
      notes: input.notes?.trim() || null,
      photo_url: input.photoUrl?.trim() || null,
    })
    .eq("user_id", user.id)
    .eq("id", input.id)

  if (error) throw error
  return { success: true }
}

export async function deleteWeedBrand(id: string) {
  const { supabase, user } = await requireUser()
  const { error } = await supabase
    .from("weed_brands")
    .delete()
    .eq("user_id", user.id)
    .eq("id", id)

  if (error) throw error
  return { success: true }
}

export async function getWeedStrains(): Promise<WeedStrain[]> {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("weed_strains")
    .select("id, brand_id, name, strain_type, notes")
    .eq("user_id", user.id)
    .order("name", { ascending: true })

  if (error) throw error
  return (data as WeedStrainRow[])?.map(mapStrainRow) ?? []
}

export async function createWeedStrain(input: WeedStrainInput) {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("weed_strains")
    .insert({
      user_id: user.id,
      brand_id: input.brandId ?? null,
      name: input.name.trim(),
      strain_type: input.strainType,
      notes: input.notes?.trim() || null,
    })
    .select("id, brand_id, name, strain_type, notes")
    .single()

  if (error) throw error
  return mapStrainRow(data as WeedStrainRow)
}

export async function updateWeedStrain(input: WeedStrainInput & { id: string }) {
  const { supabase, user } = await requireUser()
  const { error } = await supabase
    .from("weed_strains")
    .update({
      brand_id: input.brandId ?? null,
      name: input.name.trim(),
      strain_type: input.strainType,
      notes: input.notes?.trim() || null,
    })
    .eq("user_id", user.id)
    .eq("id", input.id)

  if (error) throw error
  return { success: true }
}

export async function deleteWeedStrain(id: string) {
  const { supabase, user } = await requireUser()
  const { error } = await supabase
    .from("weed_strains")
    .delete()
    .eq("user_id", user.id)
    .eq("id", id)

  if (error) throw error
  return { success: true }
}

export async function getWeedItems(): Promise<WeedItem[]> {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("weed_items")
    .select(`id, strain_id, brand_id, product_name, product_type, extraction_type, dispensary_place_id,
      amount_grams, edible_mg_each, edible_count, thc_percent, hardware_quality, clogging_rate, burn_quality, edible_duration,
      enjoyment_grade, track_stash,
      price, purchase_date, end_date, notes, photo_url,
      rating_effects, rating_flavor, rating_comfort_side_effects, rating_potency_control, rating_value, method_ratings`)
    .eq("user_id", user.id)
    .order("purchase_date", { ascending: false })

  if (error) throw error
  return (data as WeedItemRow[])?.map(mapItemRow) ?? []
}

export async function createWeedItem(input: WeedItemInput) {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("weed_items")
    .insert({
      user_id: user.id,
      ...buildWeedItemPayload(input),
    })
    .select(`id, strain_id, brand_id, product_name, product_type, extraction_type, dispensary_place_id,
      amount_grams, edible_mg_each, edible_count, thc_percent, hardware_quality, clogging_rate, burn_quality, edible_duration,
      enjoyment_grade, track_stash,
      price, purchase_date, end_date, notes, photo_url,
      rating_effects, rating_flavor, rating_comfort_side_effects, rating_potency_control, rating_value, method_ratings`)
    .single()

  if (error) throw error
  return mapItemRow(data as WeedItemRow)
}

export async function updateWeedItem(input: WeedItemInput & { id: string }) {
  const { supabase, user } = await requireUser()
  const { error } = await supabase
    .from("weed_items")
    .update(buildWeedItemPayload(input))
    .eq("user_id", user.id)
    .eq("id", input.id)

  if (error) throw error
  return { success: true }
}

export async function deleteWeedItem(id: string) {
  const { supabase, user } = await requireUser()
  const { error } = await supabase
    .from("weed_items")
    .delete()
    .eq("user_id", user.id)
    .eq("id", id)

  if (error) throw error
  return { success: true }
}

export async function getWeedTerpenes(): Promise<WeedTerpene[]> {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("weed_terpenes")
    .select("id, name")
    .eq("user_id", user.id)
    .order("name", { ascending: true })

  if (error) throw error
  return (data as WeedTerpeneRow[])?.map(mapTerpeneRow) ?? []
}

export async function createWeedTerpene(input: WeedTerpeneInput) {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("weed_terpenes")
    .insert({ user_id: user.id, name: input.name.trim() })
    .select("id, name")
    .single()

  if (error) throw error
  return mapTerpeneRow(data as WeedTerpeneRow)
}

export async function deleteWeedTerpene(id: string) {
  const { supabase, user } = await requireUser()
  const { error } = await supabase
    .from("weed_terpenes")
    .delete()
    .eq("user_id", user.id)
    .eq("id", id)

  if (error) throw error
  return { success: true }
}

export async function updateWeedTerpene(id: string, name: string) {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("weed_terpenes")
    .update({ name: name.trim() })
    .eq("user_id", user.id)
    .eq("id", id)
    .select("id, name")
    .single()

  if (error) throw error
  return mapTerpeneRow(data as WeedTerpeneRow)
}

export async function getWeedContextTags(): Promise<WeedContextTag[]> {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("weed_context_tags")
    .select("id, name")
    .eq("user_id", user.id)
    .order("name", { ascending: true })

  if (error) throw error
  return (data as WeedContextTagRow[])?.map(mapTagRow) ?? []
}

export async function createWeedContextTag(input: WeedContextTagInput) {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("weed_context_tags")
    .insert({ user_id: user.id, name: input.name.trim() })
    .select("id, name")
    .single()

  if (error) throw error
  return mapTagRow(data as WeedContextTagRow)
}

export async function deleteWeedContextTag(id: string) {
  const { supabase, user } = await requireUser()
  const { error } = await supabase
    .from("weed_context_tags")
    .delete()
    .eq("user_id", user.id)
    .eq("id", id)

  if (error) throw error
  return { success: true }
}

export async function updateWeedContextTag(id: string, name: string) {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from("weed_context_tags")
    .update({ name: name.trim() })
    .eq("user_id", user.id)
    .eq("id", id)
    .select("id, name")
    .single()

  if (error) throw error
  return mapTagRow(data as WeedContextTagRow)
}

export async function getWeedItemTerpenes(): Promise<WeedItemTerpene[]> {
  const { supabase } = await requireUser()
  const { data, error } = await supabase
    .from("weed_item_terpenes")
    .select("item_id, terpene_id")

  if (error) throw error
  return (data as WeedItemTerpeneRow[])?.map(mapItemTerpeneRow) ?? []
}

export async function setWeedItemTerpenes(itemId: string, terpeneIds: string[]) {
  const { supabase } = await requireUser()
  await supabase
    .from("weed_item_terpenes")
    .delete()
    .eq("item_id", itemId)

  if (terpeneIds.length === 0) return { success: true }

  const { error } = await supabase
    .from("weed_item_terpenes")
    .insert(terpeneIds.map((terpeneId) => ({ item_id: itemId, terpene_id: terpeneId })))

  if (error) throw error
  return { success: true }
}

export async function getWeedItemContextTags(): Promise<WeedItemContextTag[]> {
  const { supabase } = await requireUser()
  const { data, error } = await supabase
    .from("weed_item_context_tags")
    .select("item_id, tag_id")

  if (error) throw error
  return (data as WeedItemContextTagRow[])?.map(mapItemContextTagRow) ?? []
}

export async function setWeedItemContextTags(itemId: string, tagIds: string[]) {
  const { supabase } = await requireUser()
  await supabase
    .from("weed_item_context_tags")
    .delete()
    .eq("item_id", itemId)

  if (tagIds.length === 0) return { success: true }

  const { error } = await supabase
    .from("weed_item_context_tags")
    .insert(tagIds.map((tagId) => ({ item_id: itemId, tag_id: tagId })))

  if (error) throw error
  return { success: true }
}

export async function getWeedStrainTerpenes(): Promise<WeedStrainTerpene[]> {
  const { supabase } = await requireUser()
  const { data, error } = await supabase
    .from("weed_strain_terpenes")
    .select("strain_id, terpene_id")

  if (error) throw error
  return (data as WeedStrainTerpeneRow[])?.map(mapStrainTerpeneRow) ?? []
}

export async function setWeedStrainTerpenes(strainId: string, terpeneIds: string[]) {
  const { supabase } = await requireUser()
  await supabase
    .from("weed_strain_terpenes")
    .delete()
    .eq("strain_id", strainId)

  if (terpeneIds.length === 0) return { success: true }

  const { error } = await supabase
    .from("weed_strain_terpenes")
    .insert(terpeneIds.map((terpeneId) => ({ strain_id: strainId, terpene_id: terpeneId })))

  if (error) throw error
  return { success: true }
}
