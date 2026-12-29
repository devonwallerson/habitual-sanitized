import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

type StickyActionBarProps = {
  children: ReactNode
  className?: string
}

export function StickyActionBar({ children, className }: StickyActionBarProps) {
  return (
    <div
      className={cn(
        "sticky bottom-[calc(env(safe-area-inset-bottom)+0.5rem)] z-20",
        "rounded-xl border border-white/10 bg-black/80 backdrop-blur p-2 shadow-[0_14px_32px_rgba(0,0,0,0.35)]",
        className
      )}
    >
      {children}
    </div>
  )
}
