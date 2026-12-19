import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

const m = vi.hoisted(() => ({ gate: vi.fn(), list: vi.fn() }))

vi.mock("@/lib/admin-access", () => ({ requirePlatformAdmin: m.gate }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  listHelperSessions: m.list,
}))

import { GET } from "./route"

beforeEach(() => {
  vi.clearAllMocks()
  m.gate.mockResolvedValue({ error: null, userId: "u1", token: "tok" })
})

describe("GET /api/admin/helper-sessions", () => {
  it("returns the gate's response and calls nothing for a non-admin", async () => {
    m.gate.mockResolvedValue({ error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) })
    expect((await (GET as unknown as () => Promise<Response>)()).status).toBe(403)
    expect(m.list).not.toHaveBeenCalled()
  })

  it("returns the live sessions", async () => {
    m.list.mockResolvedValue([{ id: 3, venue_id: "ven_1" }])
    const res = await (GET as unknown as () => Promise<Response>)()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual([{ id: 3, venue_id: "ven_1" }])
    expect(m.list).toHaveBeenCalledWith("tok")
  })
})
