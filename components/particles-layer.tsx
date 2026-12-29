"use client"

import { useCallback } from "react"
import Particles from "react-tsparticles"
import { loadSlim } from "tsparticles-slim"
import type { Engine } from "tsparticles-engine"
import { particlesConfig } from "@/lib/tsparticles-config"

export function ParticlesLayer() {
  const particlesInit = useCallback(async (engine: Engine) => {
    await loadSlim(engine)
  }, [])

  return (
    <div className="fixed inset-0 z-0 pointer-events-none">
      <Particles id="life-hq-particles" init={particlesInit} options={particlesConfig} className="absolute inset-0" />
    </div>
  )
}
