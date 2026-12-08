import { describe, it, expect, vi, beforeEach } from "vitest"

const m = vi.hoisted(() => ({ session: vi.fn(), token: vi.fn(), list: vi.fn() }))

vi.mock("next-auth", () => ({ getServerSession: m.session }))
vi.mock("@/lib/auth", () => ({ authOptions: {} }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/xvm-api-store", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/xvm-api-store")>("@/lib/api/xvm-api-store")
  return { ...actual, getValidXvmApiToken: m.token, invalidateXvmApiCredential: vi.fn() }
})
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  listContentReports: m.list,
}))

import { GET } from "./route"
import { XvmApiError, type ContentReportRow } from "@/lib/api/xvm-api"

const row: ContentReportRow = {
  id: 7,
  person_id: 3,
  venue_id: "ven_abc",
  venue_name: "The Velvet Lotus",
  image_kind: "banner",
  image_id: null,
  image_url: "/media/venues/ven_abc/a.webp",
  reason: "Not safe for work",
  status: "open",
  created_at: "2026-12-06T18:00:00Z",
}
const get = () => (GET as unknown as (req: Request) => Promise<Response>)(new Request("http://localhost/api"))

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, "error").mockImplementation(() => {})
  m.session.mockResolvedValue({ user: { id: "user-1" } })
  m.token.mockResolvedValue("tok")
})

describe("GET /api/admin/content-reports", () => {
  it("is 401 when signed out", async () => {
    m.session.mockResolvedValue(null)
    expect((await get()).status).toBe(401)
    expect(m.list).not.toHaveBeenCalled()
  })

  it("is 503 when there is no xvm-api link", async () => {
    m.token.mockResolvedValue(null)
    expect((await get()).status).toBe(503)
  })

  it("returns the queue as xvm-api sent it", async () => {
    m.list.mockResolvedValue([row])
    const res = await get()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual([row])
    expect(m.list).toHaveBeenCalledWith("tok")
  })

  it("passes a 403 from xvm-api through for a non-admin", async () => {
    m.list.mockRejectedValue(new XvmApiError(403, "This action requires the platform_admin scope."))
    expect((await get()).status).toBe(403)
  })
})
