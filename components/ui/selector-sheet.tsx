"use client"

import type { ReactNode } from "react"
import { SelectorShell } from "@/components/selector-shell"

type SelectorSheetProps = {
  isOpen: boolean
  onClose: () => void
  title: string
  subtitle?: string
  toolbar?: ReactNode
  search?: ReactNode
  children: ReactNode
  footer?: ReactNode
}

export function SelectorSheet(props: SelectorSheetProps) {
  return <SelectorShell {...props} />
}
