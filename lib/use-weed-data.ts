"use client"

import { useCallback, useEffect, useState } from "react"
import {
  getWeedBootstrapData,
} from "@/app/actions/weed"
import { trackRouteAsync } from "@/lib/route-perf"
import type {
  WeedBrand,
  WeedContextTag,
  WeedItem,
  WeedItemContextTag,
  WeedItemTerpene,
  WeedStrain,
  WeedStrainTerpene,
  WeedTerpene,
} from "@/lib/weed"

type WeedDataState = {
  items: WeedItem[]
  brands: WeedBrand[]
  strains: WeedStrain[]
  terpenes: WeedTerpene[]
  tags: WeedContextTag[]
  itemTerpenes: WeedItemTerpene[]
  itemTags: WeedItemContextTag[]
  strainTerpenes: WeedStrainTerpene[]
  isLoading: boolean
  error: string | null
  refresh: () => Promise<void>
}

export function useWeedData(): WeedDataState {
  const [items, setItems] = useState<WeedItem[]>([])
  const [brands, setBrands] = useState<WeedBrand[]>([])
  const [strains, setStrains] = useState<WeedStrain[]>([])
  const [terpenes, setTerpenes] = useState<WeedTerpene[]>([])
  const [tags, setTags] = useState<WeedContextTag[]>([])
  const [itemTerpenes, setItemTerpenes] = useState<WeedItemTerpene[]>([])
  const [itemTags, setItemTags] = useState<WeedItemContextTag[]>([])
  const [strainTerpenes, setStrainTerpenes] = useState<WeedStrainTerpene[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const weedData = await trackRouteAsync(
        "weed",
        "bootstrap",
        () => getWeedBootstrapData(),
        { segmentCount: 1, tableCount: 8 }
      )
      setItems(weedData.items)
      setBrands(weedData.brands)
      setStrains(weedData.strains)
      setTerpenes(weedData.terpenes)
      setTags(weedData.tags)
      setItemTerpenes(weedData.itemTerpenes)
      setItemTags(weedData.itemTags)
      setStrainTerpenes(weedData.strainTerpenes)
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to load weed data"
      setError(message)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  return {
    items,
    brands,
    strains,
    terpenes,
    tags,
    itemTerpenes,
    itemTags,
    strainTerpenes,
    isLoading,
    error,
    refresh,
  }
}
