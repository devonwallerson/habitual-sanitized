"use client"

import Link from "next/link"
import { ChevronLeft, Home, Settings } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type PageHeaderProps = {
  title: string
  subtitle?: string
  backHref?: string
  settingsHref?: string
  rightAction?: React.ReactNode
  className?: string
  titleClassName?: string
  tone?: "default" | "quiet"
}

export function PageHeader({
  title,
  subtitle,
  backHref = "/",
  settingsHref,
  rightAction,
  className,
  titleClassName,
  tone = "default",
}: PageHeaderProps) {
  const backIsHome = backHref === "/" || backHref.startsWith("/?")
  const isQuiet = tone === "quiet"

  return (
    <div className={cn("mb-4 flex items-center justify-between gap-3", isQuiet && "mb-3", className)}>
      <div className={cn("flex items-center min-w-0", isQuiet ? "gap-2.5" : "gap-3")}>
        <Button
          variant="ghost"
          size="icon"
          asChild
          className={cn(
            "group",
            isQuiet
              ? "h-9 w-9 rounded-xl border border-white/8 bg-black/60 text-white/68 hover:bg-white/[0.06]"
              : "h-10 w-10 rounded-full border border-[hsl(var(--magenta))] bg-black/80 text-[hsl(var(--magenta))] shadow-[0_0_10px_rgba(192,38,211,0.3)] hover:bg-black/90"
          )}
        >
          <Link href={backHref} aria-label={backIsHome ? "Go home" : "Go back"}>
            {backIsHome ? (
              <Home className={cn("h-4 w-4", isQuiet ? "" : "drop-shadow-[0_0_6px_hsl(var(--magenta))]")} />
            ) : (
              <ChevronLeft
                className={cn(
                  "h-5 w-5 transition-transform duration-200 group-hover:-translate-x-0.5",
                  isQuiet ? "" : "drop-shadow-[0_0_6px_hsl(var(--magenta))]"
                )}
              />
            )}
          </Link>
        </Button>

        <div className="min-w-0">
          {subtitle ? (
            <div className={cn("truncate uppercase tracking-[0.2em]", isQuiet ? "text-[10px] text-zinc-500" : "text-[11px] text-muted-foreground")}>
              {subtitle}
            </div>
          ) : null}
          <h1 className={cn(isQuiet ? "truncate text-lg font-semibold text-zinc-100 sm:text-[1.65rem]" : "truncate text-xl font-bold sm:text-2xl", titleClassName)}>
            {title}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {rightAction}
        {settingsHref ? (
          <Button variant="ghost" size="icon" asChild className="h-9 w-9 border border-white/10 bg-black/70">
            <Link href={settingsHref} aria-label="Open settings">
              <Settings className="h-4 w-4 text-[hsl(var(--magenta))]" />
            </Link>
          </Button>
        ) : null}
      </div>
    </div>
  )
}
