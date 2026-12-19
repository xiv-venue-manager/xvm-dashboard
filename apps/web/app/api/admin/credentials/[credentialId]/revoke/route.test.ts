import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

const m = vi.hoisted(() => ({ gate: vi.fn(), revoke: vi.fn() }))

vi.mock("@/lib/admin-access", () => ({ requirePlatformAdmin: m.gate }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  adminRevokeCredential: m.revoke,
}))

import { POST } from "./route"
import { XvmApiError } from "@/lib/api/xvm-api"

const call = (credentialId = "9") =>
  (POST as unknown as (r: Request, c: unknown) => Promise<Response>)(
    new Request("http://localhost/api", { method: "POST" }),
    { params: Promise.resolve({ credentialId }) }
  )

beforeEach(() => {
  vi.clearAllMocks()
  m.gate.mockResolvedValue({ error: null, userId: "u1", token: "tok" })
})

describe("POST /api/admin/credentials/[credentialId]/revoke", () => {
  it("returns the gate's response and calls nothing for a non-admin", async () => {
    m.gate.mockResolvedValue({ error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) })
    expect((await call()).status).toBe(403)
    expect(m.revoke).not.toHaveBeenCalled()
  })

  it("treats a credential id that is not a number as not found", async () => {
    expect((await call("abc")).status).toBe(404)
    expect(m.revoke).not.toHaveBeenCalled()
  })

  it("revokes the key with the admin's token", async () => {
    m.revoke.mockResolvedValue({ id: 9, revoked_at: "2026-12-19T12:00:00Z" })
    const res = await call("9")
    expect(res.status).toBe(200)
    expect(m.revoke).toHaveBeenCalledWith("tok", 9)
  })

  it("passes a key that is already revoked through as 409", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    m.revoke.mockRejectedValue(new XvmApiError(409, JSON.stringify({ detail: "This credential was already revoked." })))
    expect((await call("9")).status).toBe(409)
  })
})
