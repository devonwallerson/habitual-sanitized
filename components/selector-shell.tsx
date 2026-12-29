"use client"

import type { ReactNode } from "react"
import { X } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

interface SelectorShellProps {
  isOpen: boolean
  onClose: () => void
  title: string
  subtitle?: string
  variant?: "default" | "immersive"
  toolbar?: ReactNode
  search?: ReactNode
  headerActions?: ReactNode
  children: ReactNode
  footer?: ReactNode
  contentClassName?: string
}

export function SelectorShell({
  isOpen,
  onClose,
  title,
  subtitle,
  variant = "default",
  toolbar,
  search,
  headerActions,
  children,
  footer,
  contentClassName,
}: SelectorShellProps) {
  if (!isOpen) return null

  if (variant === "immersive") {
    return (
      <>
        <div className="fixed inset-0 z-40 bg-black/55 backdrop-blur-md" onClick={onClose} />

        <div className="fixed inset-0 z-50 bg-[#050505] shadow-2xl sm:inset-x-auto sm:left-1/2 sm:top-1/2 sm:h-[92vh] sm:max-h-[92vh] sm:w-[min(97vw,1040px)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:overflow-hidden sm:rounded-[1.75rem]">
          <div className="flex h-full flex-col">
            <div className="sticky top-0 z-10 bg-[#050505]/96 px-3 pb-3 pt-[max(0.9rem,env(safe-area-inset-top))] backdrop-blur sm:px-5 sm:pt-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-semibold text-foreground">{title}</h2>
                  {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {headerActions ?? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={onClose}
                      className="rounded-2xl border-0 bg-white/[0.08] px-4 text-foreground hover:bg-white/[0.12]"
                    >
                      Done
                    </Button>
                  )}
                </div>
              </div>

              {toolbar ? <div className="mt-3">{toolbar}</div> : null}
              {search ? <div className="mt-3">{search}</div> : null}
            </div>

            <div
              className={cn(
                "overflow-y-auto px-2 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-1 sm:px-5 sm:pb-5 sm:pt-2",
                contentClassName
              )}
            >
              {children}
            </div>

            {footer ? <div className="border-t border-white/5 bg-[#050505]/96 px-3 py-3 backdrop-blur sm:px-5 sm:py-4">{footer}</div> : null}
          </div>
        </div>
      </>
    )
  }

  return (
    <>
      <div
        className={cn(
          "fixed inset-0 z-50 bg-black/50 backdrop-blur-sm transition-opacity duration-300",
          isOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
        onClick={onClose}
      />

      <div
        className={cn(
          "fixed z-50 bg-black/90 border border-white/10 shadow-[0_20px_60px_rgba(0,0,0,0.5)]",
          "w-full h-full sm:w-[90vw] sm:max-w-2xl sm:h-auto sm:max-h-[92vh] sm:min-h-[70vh]",
          "sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-lg",
          "flex flex-col",
          "transition-all duration-300 ease-out",
          isOpen ? "opacity-100 scale-100 top-0 left-0" : "opacity-0 scale-95 pointer-events-none"
        )}
      >
        <div className="flex items-center justify-between border-b border-white/10 p-3 sm:p-6">
          <div>
            <h2 className="text-lg font-semibold sm:text-xl">{title}</h2>
            {subtitle && <p className="text-[11px] text-muted-foreground sm:text-xs">{subtitle}</p>}
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} className="h-7 w-7 sm:h-8 sm:w-8">
            <X className="h-4 w-4" />
          </Button>
        </div>

        {toolbar && (
          <div className="border-b border-white/10 px-3 pb-2 pt-2 sm:px-6 sm:pt-4 overflow-x-auto flex-shrink-0">
            {toolbar}
          </div>
        )}

        {search && <div className="px-3 pt-2 sm:px-6 sm:pt-3 flex-shrink-0">{search}</div>}

        <div className={cn("flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6", contentClassName)}>{children}</div>

        {footer && <div className="border-t border-white/10 p-3 sm:p-6">{footer}</div>}
      </div>
    </>
  )
}
