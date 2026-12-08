import { describe, it, expect, vi, beforeEach } from "vitest"

const m = vi.hoisted(() => ({ session: vi.fn(), token: vi.fn(), decide: vi.fn() }))

vi.mock("next-auth", () => ({ getServerSession: m.session }))
vi.mock("@/lib/auth", () => ({ authOptions: {} }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/xvm-api-store", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/xvm-api-store")>("@/lib/api/xvm-api-store")
  return { ...actual, getValidXvmApiToken: m.token, invalidateXvmApiCredential: vi.fn() }
})
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  decideContentReport: m.decide,
}))

import { POST } from "./route"
import { XvmApiError } from "@/lib/api/xvm-api"

type Handler = (req: Request, ctx: { params: Promise<{ reportId: string }> }) => Promise<Response>
const post = (id: string, body: unknown) =>
  (POST as unknown as Handler)(new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) }), {
    params: Promise.resolve({ reportId: id }),
  })

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, "error").mockImplementation(() => {})
  m.session.mockResolvedValue({ user: { id: "user-1" } })
  m.token.mockResolvedValue("tok")
  m.decide.mockResolvedValue({ id: 7, status: "wont_fix" })
})

describe("POST /api/admin/content-reports/:reportId", () => {
  it("is 401 when signed out", async () => {
    m.session.mockResolvedValue(null)
    expect((await post("7", { decision: "approve" })).status).toBe(401)
    expect(m.decide).not.toHaveBeenCalled()
  })

  it("is 404 for an id that is not a number", async () => {
    expect((await post("abc", { decision: "approve" })).status).toBe(404)
    expect(m.decide).not.toHaveBeenCalled()
  })

  it("is 400 for a decision that is neither approve nor decline", async () => {
    expect((await post("7", { decision: "delete" })).status).toBe(400)
    expect((await post("7", {})).status).toBe(400)
    expect(m.decide).not.toHaveBeenCalled()
  })

  it("is 503 when there is no xvm-api link", async () => {
    m.token.mockResolvedValue(null)
    expect((await post("7", { decision: "approve" })).status).toBe(503)
  })

  it.each(["approve", "decline"] as const)("sends %s to xvm-api", async (decision) => {
    const res = await post("7", { decision })
    expect(res.status).toBe(200)
    expect(m.decide).toHaveBeenCalledWith("tok", 7, decision)
  })

  it("passes a 409 for an already decided report through", async () => {
    m.decide.mockRejectedValue(new XvmApiError(409, "That report is already decided."))
    expect((await post("7", { decision: "decline" })).status).toBe(409)
  })
})
