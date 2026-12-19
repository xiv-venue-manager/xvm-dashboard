import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

const m = vi.hoisted(() => ({ gate: vi.fn(), remove: vi.fn() }))

vi.mock("@/lib/admin-access", () => ({ requirePlatformAdmin: m.gate }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  removeVenue: m.remove,
}))

import { DELETE } from "./route"
import { XvmApiError } from "@/lib/api/xvm-api"

const call = (venueId = "ven_1") =>
  (DELETE as unknown as (r: Request, c: unknown) => Promise<Response>)(
    new Request("http://localhost/api", { method: "DELETE" }),
    { params: Promise.resolve({ venueId }) }
  )

beforeEach(() => {
  vi.clearAllMocks()
  m.gate.mockResolvedValue({ error: null, userId: "u1", token: "tok" })
})

describe("DELETE /api/admin/venues/[venueId]", () => {
  it("returns the gate's response and calls nothing for a non-admin", async () => {
    m.gate.mockResolvedValue({ error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) })
    expect((await call()).status).toBe(403)
    expect(m.remove).not.toHaveBeenCalled()
  })

  it("treats a malformed venue id as not found", async () => {
    expect((await call("a/b")).status).toBe(404)
    expect(m.remove).not.toHaveBeenCalled()
  })

  it("removes the venue and answers 204", async () => {
    m.remove.mockResolvedValue(null)
    const res = await call()
    expect(res.status).toBe(204)
    expect(m.remove).toHaveBeenCalledWith("tok", "ven_1")
  })

  it("passes an active venue through as 409", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    m.remove.mockRejectedValue(new XvmApiError(409, JSON.stringify({ detail: "Deactivate or suspend this venue first." })))
    const res = await call()
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe("Deactivate or suspend this venue first.")
  })
})
