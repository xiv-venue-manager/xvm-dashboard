import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextRequest } from "next/server"

const m = vi.hoisted(() => ({ session: vi.fn(), token: vi.fn(), fetch: vi.fn() }))

vi.mock("next-auth", () => ({ getServerSession: m.session }))
vi.mock("@/lib/auth", () => ({ authOptions: {} }))
vi.mock("@/lib/api/xvm-api-store", () => ({ getValidXvmApiToken: m.token }))

import { GET } from "./route"

const call = (url: string, path: string[]) =>
  GET(new NextRequest(url), { params: Promise.resolve({ path }) })
const reply = (status: number) => new Response("{}", { status, headers: { "content-type": "application/json" } })

beforeEach(() => {
  vi.clearAllMocks()
  process.env.XVM_API_BASE_URL = "http://api.test"
  delete process.env.XVM_HELP_API_URL
  m.session.mockResolvedValue({ user: { id: "u1" } })
  m.token.mockResolvedValue("tok")
  m.fetch.mockResolvedValue(reply(200))
  vi.stubGlobal("fetch", m.fetch)
})

describe("help proxy", () => {
  it("reads as the signed-in person so entries for their role are readable", async () => {
    await call("http://localhost/api/help/entries?area=website", ["entries"])
    const [url, init] = m.fetch.mock.calls[0]
    expect(url).toBe("http://api.test/help/entries?area=website")
    expect(init.headers.authorization).toBe("Bearer tok")
  })

  it("reads the public routes for a visitor who is not signed in", async () => {
    m.session.mockResolvedValue(null)
    await call("http://localhost/api/help/search?q=pot", ["search"])
    expect(m.fetch).toHaveBeenCalledTimes(1)
    const [url, init] = m.fetch.mock.calls[0]
    expect(url).toBe("http://api.test/public/help/search?q=pot")
    expect(init.headers.authorization).toBeUndefined()
  })

  it("falls back to the public routes when the credential is refused", async () => {
    m.fetch.mockResolvedValueOnce(reply(401)).mockResolvedValueOnce(reply(200))
    const res = await call("http://localhost/api/help/entries/pot-payroll-mode", ["entries", "pot-payroll-mode"])
    expect(res.status).toBe(200)
    expect(m.fetch.mock.calls[1][0]).toBe("http://api.test/public/help/entries/pot-payroll-mode")
    expect(m.fetch.mock.calls[1][1].headers.authorization).toBeUndefined()
  })

  it("passes a 404 through without trying the public routes", async () => {
    m.fetch.mockResolvedValue(reply(404))
    expect((await call("http://localhost/api/help/entries/nope", ["entries", "nope"])).status).toBe(404)
    expect(m.fetch).toHaveBeenCalledTimes(1)
  })

  it("refuses paths that are not on the list", async () => {
    expect((await call("http://localhost/api/help/admin/entries", ["admin", "entries"])).status).toBe(404)
    expect((await call("http://localhost/api/help/questions", ["questions"])).status).toBe(404)
    expect(m.fetch).not.toHaveBeenCalled()
  })
})
