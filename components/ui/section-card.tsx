import type { ReactNode } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"

type SectionCardProps = {
  title?: string
  description?: string
  children: ReactNode
  className?: string
  contentClassName?: string
}

export function SectionCard({
  title,
  description,
  children,
  className,
  contentClassName,
}: SectionCardProps) {
  return (
    <Card className={cn("border shadow-sm rounded-lg", className)}>
      <CardContent className={cn("p-4 sm:p-6 space-y-3", contentClassName)}>
        {title ? (
          <div>
            <h2 className="text-base font-semibold">{title}</h2>
            {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
          </div>
        ) : null}
        {children}
      </CardContent>
    </Card>
  )
}
