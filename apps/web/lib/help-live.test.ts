import { describe, it, expect, vi, beforeEach } from "vitest"

const m = vi.hoisted(() => ({ fetchHelp: vi.fn(), getServerSession: vi.fn() }))
vi.mock("@/lib/help-reader", () => ({ fetchHelp: m.fetchHelp }))
vi.mock("next-auth", () => ({ getServerSession: m.getServerSession }))
vi.mock("@/lib/auth", () => ({ authOptions: {} }))

import { helpIsLive } from "./help-live"

function answer(body: unknown, ok = true) {
  return { ok, json: async () => body }
}

describe("helpIsLive", () => {
  beforeEach(() => {
    m.fetchHelp.mockReset()
    m.getServerSession.mockReset()
    m.getServerSession.mockResolvedValue({ user: { id: "1" } })
  })

  it("is dark, without asking the API, when nobody is signed in", async () => {
    m.getServerSession.mockResolvedValue(null)
    expect(await helpIsLive()).toBe(false)
    expect(m.fetchHelp).not.toHaveBeenCalled()
  })

  it("is live once the website has an entry the reader can see", async () => {
    m.fetchHelp.mockResolvedValue(answer({ entries: [{ slug: "pot-payroll-mode" }] }))
    expect(await helpIsLive()).toBe(true)
    expect(m.fetchHelp).toHaveBeenCalledWith("entries?area=website")
  })

  it("is dark while nothing is published", async () => {
    m.fetchHelp.mockResolvedValue(answer({ entries: [] }))
    expect(await helpIsLive()).toBe(false)
  })

  it("is dark when the API is not configured", async () => {
    m.fetchHelp.mockResolvedValue(null)
    expect(await helpIsLive()).toBe(false)
  })

  it("is dark when the API refuses", async () => {
    m.fetchHelp.mockResolvedValue(answer({ detail: "no" }, false))
    expect(await helpIsLive()).toBe(false)
  })

  it("is dark when the request fails", async () => {
    m.fetchHelp.mockImplementation(async () => {
      throw new Error("down")
    })
    expect(await helpIsLive()).toBe(false)
  })

  it("is dark when the API does not answer in time", async () => {
    vi.useFakeTimers()
    try {
      m.fetchHelp.mockReturnValue(new Promise(() => {}))
      const result = helpIsLive()
      await vi.advanceTimersByTimeAsync(2000)
      expect(await result).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })
})
