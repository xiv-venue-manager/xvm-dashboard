import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

const m = vi.hoisted(() => ({ gate: vi.fn(), byId: vi.fn(), bySlug: vi.fn() }))

vi.mock("@/lib/admin-access", () => ({ requirePlatformAdmin: m.gate }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  getPublicVenue: m.byId,
  getPublicVenueBySlug: m.bySlug,
}))

import { GET } from "./route"
import { XvmApiError } from "@/lib/api/xvm-api"

const call = (ref: string) =>
  (GET as unknown as (r: Request) => Promise<Response>)(
    new Request(`http://localhost/api/admin/venues/lookup?ref=${encodeURIComponent(ref)}`)
  )
const venue = { id: "ven_1", slug: "velvet-chord", name: "The Velvet Chord" }
const missing = () => new XvmApiError(404, JSON.stringify({ detail: "No such venue." }))

beforeEach(() => {
  vi.clearAllMocks()
  m.gate.mockResolvedValue({ error: null, userId: "u1", token: "tok" })
})

describe("GET /api/admin/venues/lookup", () => {
  it("returns the gate's response and looks nothing up for a non-admin", async () => {
    m.gate.mockResolvedValue({ error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) })
    expect((await call("ven_1")).status).toBe(403)
    expect(m.byId).not.toHaveBeenCalled()
  })

  it("rejects a value that is neither an id nor a slug", async () => {
    expect((await call("a b")).status).toBe(400)
    expect(m.byId).not.toHaveBeenCalled()
  })

  it("finds a venue by id", async () => {
    m.byId.mockResolvedValue(venue)
    const res = await call("ven_1")
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ id: "ven_1", slug: "velvet-chord", name: "The Velvet Chord" })
    expect(m.bySlug).not.toHaveBeenCalled()
  })

  it("falls back to the slug when the id is unknown", async () => {
    m.byId.mockRejectedValue(missing())
    m.bySlug.mockResolvedValue(venue)
    const res = await call("velvet-chord")
    expect(res.status).toBe(200)
    expect((await res.json()).id).toBe("ven_1")
  })

  it("answers 404 when neither matches", async () => {
    m.byId.mockRejectedValue(missing())
    m.bySlug.mockRejectedValue(missing())
    const res = await call("nowhere")
    expect(res.status).toBe(404)
    expect((await res.json()).error).toMatch(/No active venue/)
  })

  it("passes any other failure through instead of reading it as not found", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    m.byId.mockRejectedValue(new XvmApiError(429, JSON.stringify({ detail: "Slow down." })))
    expect((await call("ven_1")).status).toBe(429)
  })
})
