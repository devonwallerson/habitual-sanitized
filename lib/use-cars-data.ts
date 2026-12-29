"use client"

import { useCallback, useEffect, useState } from "react"
import { getCarBrands, getCars } from "@/app/actions/cars"
import { CAR_BRANDS, CARS, type Car, type CarBrand } from "@/lib/cars-mock"

type CarsDataState = {
  cars: Car[]
  brands: CarBrand[]
  isLoading: boolean
  error: string | null
  usingMock: boolean
  refresh: () => Promise<void>
}

export function useCarsData(fallbackToMock = false): CarsDataState {
  const [cars, setCars] = useState<Car[]>(fallbackToMock ? CARS : [])
  const [brands, setBrands] = useState<CarBrand[]>(fallbackToMock ? CAR_BRANDS : [])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [usingMock, setUsingMock] = useState(fallbackToMock)

  const refresh = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const [carsData, brandData] = await Promise.all([getCars(), getCarBrands()])
      setCars(carsData)
      setBrands(brandData)
      setUsingMock(false)
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to load cars"
      setError(message)
      if (!fallbackToMock) {
        setCars([])
        setBrands([])
        setUsingMock(false)
      }
    } finally {
      setIsLoading(false)
    }
  }, [fallbackToMock])

  useEffect(() => {
    refresh()
  }, [refresh])

  return { cars, brands, isLoading, error, usingMock, refresh }
}
