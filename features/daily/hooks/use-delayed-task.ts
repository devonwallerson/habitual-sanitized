"use client"

import { useCallback, useEffect, useRef } from "react"

export function useDelayedTask() {
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const cancel = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
  }, [])

  const schedule = useCallback(
    (task: () => void | Promise<void>, delay: number) => {
      cancel()
      timeoutRef.current = setTimeout(() => {
        void task()
      }, delay)
    },
    [cancel]
  )

  useEffect(() => cancel, [cancel])

  return { schedule, cancel }
}

