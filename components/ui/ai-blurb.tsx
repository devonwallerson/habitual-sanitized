"use client"

import { cn } from "@/lib/utils"

type AiBlurbProps = {
  blurb: string
  className?: string
  label?: string
}

export function AiBlurb({ blurb, className, label = "AI take" }: AiBlurbProps) {
  return (
    <div className={cn("rounded-[18px] border border-white/8 bg-black/20 px-4 py-3", className)}>
      <div className="text-[10px] uppercase tracking-[0.22em] text-white/38">{label}</div>
      <p className="mt-2 text-sm leading-6 text-white/68">{blurb}</p>
    </div>
  )
}
