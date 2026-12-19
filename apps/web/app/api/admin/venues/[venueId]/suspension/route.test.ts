import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

const m = vi.hoisted(() => ({ gate: vi.fn(), suspend: vi.fn(), lift: vi.fn() }))

vi.mock("@/lib/admin-access", () => ({ requirePlatformAdmin: m.gate }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  suspendVenue: m.suspend,
  liftVenueSuspension: m.lift,
}))

import { PUT, DELETE } from "./route"
import { XvmApiError } from "@/lib/api/xvm-api"

type Handler = (r: Request, c: unknown) => Promise<Response>
const ctx = (venueId: string) => ({ params: Promise.resolve({ venueId }) })
const put = (body: unknown, venueId = "ven_1") =>
  (PUT as unknown as Handler)(new Request("http://localhost/api", { method: "PUT", body: JSON.stringify(body) }), ctx(venueId))
const del = (venueId = "ven_1") =>
  (DELETE as unknown as Handler)(new Request("http://localhost/api", { method: "DELETE" }), ctx(venueId))

beforeEach(() => {
  vi.clearAllMocks()
  m.gate.mockResolvedValue({ error: null, userId: "u1", token: "tok" })
})

describe("PUT /api/admin/venues/[venueId]/suspension", () => {
  it("returns the gate's response and calls nothing for a non-admin", async () => {
    m.gate.mockResolvedValue({ error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) })
    expect((await put({ reason: "Abuse" })).status).toBe(403)
    expect(m.suspend).not.toHaveBeenCalled()
  })

  it("treats a malformed venue id as not found", async () => {
    expect((await put({ reason: "Abuse" }, "a/b")).status).toBe(404)
    expect(m.suspend).not.toHaveBeenCalled()
  })

  it("rejects a missing or oversized reason without calling the API", async () => {
    for (const body of [{}, { reason: "" }, { reason: "  " }, { reason: "x".repeat(501) }, { reason: "ok", extra: 1 }]) {
      expect((await put(body)).status).toBe(400)
    }
    expect(m.suspend).not.toHaveBeenCalled()
  })

  it("suspends with the trimmed reason and answers 204", async () => {
    m.suspend.mockResolvedValue(null)
    const res = await put({ reason: "  Harassment reports  " })
    expect(res.status).toBe(204)
    expect(m.suspend).toHaveBeenCalledWith("tok", "ven_1", { reason: "Harassment reports" })
  })

  it("passes a venue that is already suspended through as 409", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    m.suspend.mockRejectedValue(new XvmApiError(409, JSON.stringify({ detail: "This venue is already suspended." })))
    const res = await put({ reason: "Abuse" })
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe("This venue is already suspended.")
  })
})

describe("DELETE /api/admin/venues/[venueId]/suspension", () => {
  it("returns the gate's response and calls nothing for a non-admin", async () => {
    m.gate.mockResolvedValue({ error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) })
    expect((await del()).status).toBe(403)
    expect(m.lift).not.toHaveBeenCalled()
  })

  it("lifts the suspension and answers 204", async () => {
    m.lift.mockResolvedValue(null)
    const res = await del()
    expect(res.status).toBe(204)
    expect(m.lift).toHaveBeenCalledWith("tok", "ven_1")
  })

  it("passes a venue that is not suspended through as 409", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    m.lift.mockRejectedValue(new XvmApiError(409, JSON.stringify({ detail: "This venue isn't suspended." })))
    expect((await del()).status).toBe(409)
  })
})
