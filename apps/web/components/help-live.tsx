"use client"

import { createContext, useContext } from "react"

const HelpLive = createContext(false)

export function HelpLiveProvider({ live, children }: { live: boolean; children: React.ReactNode }) {
  return <HelpLive.Provider value={live}>{children}</HelpLive.Provider>
}

export function useHelpLive() {
  return useContext(HelpLive)
}
