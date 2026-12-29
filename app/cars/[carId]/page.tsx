"use client"

import { useParams } from "next/navigation"
import CarEntryPage from "@/components/cars/car-entry-page"

export default function CarPage() {
  const params = useParams()
  const carId = typeof params.carId === "string" ? params.carId : ""

  return <CarEntryPage carId={carId} />
}
