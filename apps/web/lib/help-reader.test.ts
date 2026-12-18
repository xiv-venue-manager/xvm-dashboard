import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"

const m = vi.hoisted(() => ({ headers: vi.fn(), getServerSession: vi.fn(), getValidXvmApiToken: vi.fn() }))
vi.mock("next/headers", () => ({ headers: m.headers }))
vi.mock("next-auth", () => ({ getServerSession: m.getServerSession }))
vi.mock("@/lib/auth", () => ({ authOptions: {} }))
vi.mock("@/lib/api/xvm-api-store", () => ({ getValidXvmApiToken: m.getValidXvmApiToken }))

import { fetchHelp } from "./help-reader"

const upstream = vi.fn()

describe("fetchHelp", () => {
  beforeEach(() => {
    upstream.mockReset()
    upstream.mockImplementation(async () => new Response("{}"))
    vi.stubGlobal("fetch", upstream)
    vi.stubEnv("XVM_API_BASE_URL", "http://api")
    m.headers.mockReset()
    m.headers.mockResolvedValue(new Headers({ "x-forwarded-for": "1.2.3.4" }))
    m.getServerSession.mockReset()
    m.getServerSession.mockResolvedValue(null)
    m.getValidXvmApiToken.mockReset()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it("passes a signed-out visitor's address on to the public read", async () => {
    await fetchHelp("entries/pot-payroll-mode")
    expect(upstream).toHaveBeenCalledWith("http://api/public/help/entries/pot-payroll-mode", {
      headers: { "x-forwarded-for": "1.2.3.4" },
      cache: "no-store",
    })
  })

  it("passes the address on to a signed-in read too", async () => {
    m.getServerSession.mockResolvedValue({ user: { id: "7" } })
    m.getValidXvmApiToken.mockResolvedValue("token")
    await fetchHelp("entries")
    expect(upstream).toHaveBeenCalledWith("http://api/help/entries", {
      headers: { "x-forwarded-for": "1.2.3.4", authorization: "Bearer token" },
      cache: "no-store",
    })
  })

  it("reads without an address when the request has none, or cannot be read", async () => {
    m.headers.mockResolvedValue(new Headers())
    await fetchHelp("entries")
    m.headers.mockRejectedValue(new Error("outside a request"))
    await fetchHelp("entries")
    expect(upstream).toHaveBeenNthCalledWith(1, "http://api/public/help/entries", { headers: {}, cache: "no-store" })
    expect(upstream).toHaveBeenNthCalledWith(2, "http://api/public/help/entries", { headers: {}, cache: "no-store" })
  })

  it("keeps an address the caller sends itself", async () => {
    await fetchHelp("entries", { "x-forwarded-for": "9.9.9.9" })
    expect(upstream).toHaveBeenCalledWith("http://api/public/help/entries", {
      headers: { "x-forwarded-for": "9.9.9.9" },
      cache: "no-store",
    })
  })
})
