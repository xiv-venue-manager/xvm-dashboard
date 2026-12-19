import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

const m = vi.hoisted(() => ({ gate: vi.fn(), close: vi.fn() }))

vi.mock("@/lib/admin-access", () => ({ requirePlatformAdmin: m.gate }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  closeHelperSession: m.close,
}))

import { POST } from "./route"
import { XvmApiError } from "@/lib/api/xvm-api"

const call = (sessionId = "3") =>
  (POST as unknown as (r: Request, c: unknown) => Promise<Response>)(
    new Request("http://localhost/api", { method: "POST" }),
    { params: Promise.resolve({ sessionId }) }
  )

beforeEach(() => {
  vi.clearAllMocks()
  m.gate.mockResolvedValue({ error: null, userId: "u1", token: "tok" })
})

describe("POST /api/admin/helper-sessions/[sessionId]/close", () => {
  it("returns the gate's response and calls nothing for a non-admin", async () => {
    m.gate.mockResolvedValue({ error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) })
    expect((await call()).status).toBe(403)
    expect(m.close).not.toHaveBeenCalled()
  })

  it("treats a session id that is not a number as not found", async () => {
    expect((await call("abc")).status).toBe(404)
    expect(m.close).not.toHaveBeenCalled()
  })

  it("closes the session with the admin's token", async () => {
    m.close.mockResolvedValue({ id: 3, closed_at: "2026-12-19T12:00:00Z" })
    const res = await call("3")
    expect(res.status).toBe(200)
    expect(m.close).toHaveBeenCalledWith("tok", 3)
  })

  it("passes a session that has already ended through as 409", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    m.close.mockRejectedValue(new XvmApiError(409, JSON.stringify({ detail: "This helper session has already ended." })))
    const res = await call("3")
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe("This helper session has already ended.")
  })
})
