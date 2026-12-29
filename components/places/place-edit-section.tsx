import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

type PlaceEditSectionProps = {
  title: string
  description?: string
  children: ReactNode
  className?: string
}

export default function PlaceEditSection({ title, description, children, className }: PlaceEditSectionProps) {
  return (
    <section className={cn("overflow-hidden rounded-[22px] border border-white/8 bg-black/30 backdrop-blur-sm", className)}>
      <div className="space-y-5 p-4 sm:p-5">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight text-white">{title}</h2>
          {description ? <p className="text-sm leading-6 text-white/52">{description}</p> : null}
        </div>
        {children}
      </div>
    </section>
  )
}
