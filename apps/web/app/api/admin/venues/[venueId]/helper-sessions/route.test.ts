import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

const m = vi.hoisted(() => ({ gate: vi.fn(), open: vi.fn() }))

vi.mock("@/lib/admin-access", () => ({ requirePlatformAdmin: m.gate }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  openHelperSession: m.open,
}))

import { POST } from "./route"
import { XvmApiError } from "@/lib/api/xvm-api"

const call = (body: unknown, venueId = "ven_1") =>
  (POST as unknown as (r: Request, c: unknown) => Promise<Response>)(
    new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ venueId }) }
  )
const valid = { standing: "manager", reason: "Stuck shift at close" }
const opened = { session: { id: 3, venue_id: "ven_1" }, secret: "xvm_secret" }

beforeEach(() => {
  vi.clearAllMocks()
  m.gate.mockResolvedValue({ error: null, userId: "u1", token: "tok" })
})

describe("POST /api/admin/venues/[venueId]/helper-sessions", () => {
  it("returns the gate's response and calls nothing for a non-admin", async () => {
    m.gate.mockResolvedValue({ error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) })
    expect((await call(valid)).status).toBe(403)
    expect(m.open).not.toHaveBeenCalled()
  })

  it("treats a malformed venue id as not found", async () => {
    expect((await call(valid, "a/b")).status).toBe(404)
    expect(m.open).not.toHaveBeenCalled()
  })

  it("rejects a bad body without calling the API", async () => {
    for (const body of [
      { ...valid, standing: "owner" },
      { ...valid, reason: "" },
      { ...valid, reason: "   " },
      { ...valid, reason: "x".repeat(501) },
      { ...valid, extra: 1 },
    ]) {
      expect((await call(body)).status).toBe(400)
    }
    expect(m.open).not.toHaveBeenCalled()
  })

  it("opens the session with the admin's token and never lets the key be cached", async () => {
    m.open.mockResolvedValue(opened)
    const res = await call({ standing: "view", reason: "  Showing a new owner around  " })
    expect(res.status).toBe(201)
    expect(res.headers.get("Cache-Control")).toBe("no-store")
    expect(await res.json()).toEqual(opened)
    expect(m.open).toHaveBeenCalledWith("tok", "ven_1", { standing: "view", reason: "Showing a new owner around" })
  })

  it("passes xvm-api's refusal through with its status", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    m.open.mockRejectedValue(new XvmApiError(404, JSON.stringify({ detail: "No such venue." })))
    const res = await call(valid)
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe("No such venue.")
  })
})
