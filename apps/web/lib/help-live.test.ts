import { describe, it, expect, vi, beforeEach } from "vitest"

const m = vi.hoisted(() => ({ fetchHelp: vi.fn(), getServerSession: vi.fn() }))
vi.mock("@/lib/help-reader", () => ({ fetchHelp: m.fetchHelp }))
vi.mock("next-auth", () => ({ getServerSession: m.getServerSession }))
vi.mock("@/lib/auth", () => ({ authOptions: {} }))

let helpIsLive: typeof import("./help-live").helpIsLive

function answer(body: unknown, ok = true) {
  return { ok, json: async () => body }
}

describe("helpIsLive", () => {
  beforeEach(async () => {
    vi.resetModules()
    ;({ helpIsLive } = await import("./help-live"))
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

  it("asks the API once for two checks inside half a minute, and again after", async () => {
    vi.useFakeTimers()
    try {
      m.fetchHelp.mockResolvedValue(answer({ entries: [{ slug: "pot-payroll-mode" }] }))
      expect(await helpIsLive()).toBe(true)
      await vi.advanceTimersByTimeAsync(29_000)
      expect(await helpIsLive()).toBe(true)
      expect(m.fetchHelp).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(2_000)
      expect(await helpIsLive()).toBe(true)
      expect(m.fetchHelp).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it("keeps each reader's answer apart", async () => {
    m.fetchHelp.mockResolvedValueOnce(answer({ entries: [{ slug: "manager-only" }] }))
    expect(await helpIsLive()).toBe(true)
    m.getServerSession.mockResolvedValue({ user: { id: "2" } })
    m.fetchHelp.mockResolvedValueOnce(answer({ entries: [] }))
    expect(await helpIsLive()).toBe(false)
    expect(m.fetchHelp).toHaveBeenCalledTimes(2)
  })

  it("does not keep a refusal", async () => {
    m.fetchHelp.mockResolvedValueOnce(answer({ detail: "no" }, false))
    expect(await helpIsLive()).toBe(false)
    m.fetchHelp.mockResolvedValueOnce(answer({ entries: [{ slug: "pot-payroll-mode" }] }))
    expect(await helpIsLive()).toBe(true)
  })
})
