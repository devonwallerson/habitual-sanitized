import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

type AppShellProps = {
  children: ReactNode
  className?: string
  containerClassName?: string
  backgroundClassName?: string
}

export function AppShell({
  children,
  className,
  containerClassName,
  backgroundClassName = "bg-background",
}: AppShellProps) {
  return (
    <main className={cn("min-h-[100svh]", backgroundClassName, className)}>
      <div
        className={cn(
          "container mx-auto px-3 sm:px-4 py-4 sm:py-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]",
          containerClassName
        )}
      >
        {children}
      </div>
    </main>
  )
}
