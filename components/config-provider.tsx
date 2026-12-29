"use client"

import { createContext, useContext } from "react"
import type { HabitualConfig } from "@/lib/config/types"

const ConfigContext = createContext<HabitualConfig | null>(null)

export function ConfigProvider({
  config,
  children,
}: {
  config: HabitualConfig
  children: React.ReactNode
}) {
  return <ConfigContext.Provider value={config}>{children}</ConfigContext.Provider>
}

export function useConfig() {
  const config = useContext(ConfigContext)
  if (!config) {
    throw new Error("ConfigProvider is missing")
  }
  return config
}
