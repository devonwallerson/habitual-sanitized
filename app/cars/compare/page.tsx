import { Suspense } from "react"
import { CARS_PAGE_BACKGROUND_CLASS } from "@/lib/cars-ui"
import { CompareClient } from "./compare-client"

export default function CarsComparePage() {
  return (
    <Suspense
      fallback={
        <div className={`min-h-[100svh] ${CARS_PAGE_BACKGROUND_CLASS} text-sm text-muted-foreground`}>
          <div className="container mx-auto px-4 sm:px-6 py-6 sm:py-8">
            Loading compare...
          </div>
        </div>
      }
    >
      <CompareClient />
    </Suspense>
  )
}
