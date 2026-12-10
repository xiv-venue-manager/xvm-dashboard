import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextRequest } from "next/server"

const m = vi.hoisted(() => ({ headers: vi.fn(), fetch: vi.fn() }))

vi.mock("@/lib/help-reader", () => ({ helpReaderHeaders: m.headers }))

import { GET } from "./route"

const call = (url: string, path: string[]) =>
  GET(new NextRequest(url), { params: Promise.resolve({ path }) })

beforeEach(() => {
  vi.clearAllMocks()
  process.env.XVM_API_BASE_URL = "http://api.test"
  m.fetch.mockResolvedValue(new Response("{}", { status: 200, headers: { "content-type": "application/json" } }))
  vi.stubGlobal("fetch", m.fetch)
})

describe("public help proxy", () => {
  it("forwards the signed-in person's credential so restricted entries are readable", async () => {
    m.headers.mockResolvedValue({ authorization: "Bearer tok" })
    await call("http://localhost/api/help/entries?area=website", ["entries"])
    const [url, init] = m.fetch.mock.calls[0]
    expect(url).toBe("http://api.test/help/entries?area=website")
    expect(init.headers.authorization).toBe("Bearer tok")
  })

  it("sends no credential for an anonymous visitor", async () => {
    m.headers.mockResolvedValue({})
    await call("http://localhost/api/help/search?q=pot", ["search"])
    expect(m.fetch.mock.calls[0][1].headers.authorization).toBeUndefined()
  })

  it("refuses paths that are not on the list", async () => {
    m.headers.mockResolvedValue({})
    expect((await call("http://localhost/api/help/admin/entries", ["admin", "entries"])).status).toBe(404)
    expect(m.fetch).not.toHaveBeenCalled()
  })
})
