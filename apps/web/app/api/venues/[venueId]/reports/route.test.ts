import { describe, it, expect, vi, beforeEach } from "vitest"

const m = vi.hoisted(() => ({ session: vi.fn(), token: vi.fn(), report: vi.fn() }))

vi.mock("next-auth", () => ({ getServerSession: m.session }))
vi.mock("@/lib/auth", () => ({ authOptions: {} }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/xvm-api-store", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/xvm-api-store")>("@/lib/api/xvm-api-store")
  return { ...actual, getValidXvmApiToken: m.token, invalidateXvmApiCredential: vi.fn() }
})
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  reportVenueImage: m.report,
}))

import { POST } from "./route"
import { XvmApiError } from "@/lib/api/xvm-api"

type Handler = (req: Request, ctx: { params: Promise<{ venueId: string }> }) => Promise<Response>
const post = (body: unknown) =>
  (POST as unknown as Handler)(new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) }), {
    params: Promise.resolve({ venueId: "ven_abc" }),
  })

describe("POST /api/venues/[venueId]/reports", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    m.session.mockResolvedValue({ user: { id: "u1" } })
    m.token.mockResolvedValue("tok")
    m.report.mockResolvedValue(undefined)
  })

  it("files a gallery report with the person's own token", async () => {
    const body = { image_kind: "gallery", image_id: 7, reason: "Not safe for work" }
    const res = await post(body)
    expect(res.status).toBe(201)
    expect(m.report).toHaveBeenCalledWith("tok", "ven_abc", body)
  })

  it("requires a session and a linked token", async () => {
    m.session.mockResolvedValue(null)
    expect((await post({ image_kind: "banner", reason: "x" })).status).toBe(401)
    m.session.mockResolvedValue({ user: { id: "u1" } })
    m.token.mockResolvedValue(null)
    expect((await post({ image_kind: "banner", reason: "x" })).status).toBe(503)
    expect(m.report).not.toHaveBeenCalled()
  })

  it("rejects a bad body without calling xvm-api", async () => {
    expect((await post({ image_kind: "avatar", reason: "x" })).status).toBe(400)
    expect((await post({ image_kind: "banner", reason: "   " })).status).toBe(400)
    expect((await post({ image_kind: "gallery", image_id: 0, reason: "x" })).status).toBe(400)
    expect(m.report).not.toHaveBeenCalled()
  })

  it("passes xvm-api's refusal through, such as a repeat report", async () => {
    m.report.mockRejectedValue(new XvmApiError(409, "You already have an open report on this image."))
    const res = await post({ image_kind: "banner", reason: "x" })
    expect(res.status).toBe(409)
  })
})
