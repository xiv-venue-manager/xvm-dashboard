import { afterEach, describe, expect, it, vi } from "vitest"
import { fetchPartakeEvent } from "./partake"

function partakeReturns(description: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          event: {
            id: 1,
            title: "Night",
            description,
            startsAt: "2026-12-01T19:00:00Z",
            endsAt: "2026-12-01T21:00:00Z",
            team: { name: "Velvet Room" },
          },
        },
      }),
    })
  )
}

describe("fetchPartakeEvent", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("reads DJ lines that start with a music emoji", async () => {
    partakeReturns("🎵 DJ Aria\n🎵 DJ Sol")
    expect((await fetchPartakeEvent(1)).djs).toBe("DJ Aria, DJ Sol")
  })

  it("reads plain DJ lines", async () => {
    partakeReturns("DJ Aria\nDJ Sol")
    expect((await fetchPartakeEvent(1)).djs).toBe("DJ Aria, DJ Sol")
  })
})
