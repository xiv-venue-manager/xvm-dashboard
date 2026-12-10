"use client"

import { useSyncExternalStore } from "react"

export type Density = "comfortable" | "compact"

const KEY = "xvm-density"
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}

const read = (): Density => (window.localStorage.getItem(KEY) === "compact" ? "compact" : "comfortable")

function choose(next: Density) {
  window.localStorage.setItem(KEY, next)
  listeners.forEach((listener) => listener())
}

export function useDensity(): [Density, (next: Density) => void] {
  return [useSyncExternalStore(subscribe, read, () => "comfortable"), choose]
}
