import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

type PlaceDetailSectionProps = {
  title?: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
  className?: string
  contentClassName?: string
}

export default function PlaceDetailSection({
  title,
  subtitle,
  action,
  children,
  className,
  contentClassName,
}: PlaceDetailSectionProps) {
  return (
    <section className={cn("px-4 py-4 sm:px-5 sm:py-5", className)}>
      {title ? (
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-[0.22em] text-zinc-500">{title}</div>
            {subtitle ? <p className="mt-1 max-w-3xl text-sm leading-6 text-zinc-400">{subtitle}</p> : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}
      <div className={cn(title ? "mt-3" : "", contentClassName)}>{children}</div>
    </section>
  )
}
