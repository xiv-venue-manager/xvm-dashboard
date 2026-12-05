import { describe, it, expect, vi, beforeEach } from "vitest"

const m = vi.hoisted(() => ({
  session: vi.fn(),
  token: vi.fn(),
  requireVenue: vi.fn(),
  list: vi.fn(),
  create: vi.fn(),
}))

vi.mock("next-auth", () => ({ getServerSession: m.session }))
vi.mock("@/lib/auth", () => ({ authOptions: {} }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/venue-access", () => ({ requireMyVenue: m.requireVenue }))
vi.mock("@/lib/api/xvm-api-store", () => ({
  getValidXvmApiToken: m.token,
  xvmApiErrorResponse: () => new Response(null, { status: 500 }),
}))
vi.mock("@/lib/api/xvm-api", () => ({ listGlyphMessages: m.list, createGlyphMessage: m.create }))

import { GET, POST } from "./route"

type Handler = (req: Request, ctx: { params: Promise<{ venueId: string }> }) => Promise<Response>
const ctx = { params: Promise.resolve({ venueId: "gilded-lily" }) }
const get = () => (GET as unknown as Handler)(new Request("http://localhost/api"), ctx)
const post = (body: unknown) =>
  (POST as unknown as Handler)(new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) }), ctx)

beforeEach(() => {
  vi.resetAllMocks()
  m.session.mockResolvedValue({ user: { id: "u1" } })
  m.token.mockResolvedValue("tok")
  m.requireVenue.mockResolvedValue({ ok: true, venue: { id: "ven_1" } })
  m.list.mockResolvedValue([{ id: 4, name: "Open night" }])
  m.create.mockResolvedValue({ id: 5, name: "Late shift" })
})

describe("glyph messages collection", () => {
  it("lists the messages of the venue resolved from the caller's venues", async () => {
    const res = await get()
    expect(res.status).toBe(200)
    expect(m.requireVenue).toHaveBeenCalledWith("u1", "gilded-lily", expect.any(String))
    expect(m.list).toHaveBeenCalledWith("tok", "ven_1")
  })

  it("creates a message with its tokens against the resolved venue", async () => {
    const tokens = [
      { type: "text", value: "Come " },
      { type: "symbol", value: "BoxedLetterA" },
    ]
    const res = await post({ name: "  Late shift ", tokens })
    expect(res.status).toBeLessThan(300)
    expect(m.create).toHaveBeenCalledWith("tok", "ven_1", { name: "Late shift", tokens })
  })

  it("creates a message with no tokens", async () => {
    expect((await post({ name: "Blank" })).status).toBeLessThan(300)
    expect(m.create).toHaveBeenCalledWith("tok", "ven_1", { name: "Blank" })
  })

  it("rejects a blank name before calling xvm-api", async () => {
    expect((await post({ name: "  " })).status).toBe(400)
    expect(m.create).not.toHaveBeenCalled()
  })

  it("rejects an empty token value and an unknown token type", async () => {
    expect((await post({ name: "x", tokens: [{ type: "text", value: "" }] })).status).toBe(400)
    expect((await post({ name: "x", tokens: [{ type: "image", value: "a" }] })).status).toBe(400)
    expect(m.create).not.toHaveBeenCalled()
  })

  it("counts a token's length in characters, not UTF-16 units", async () => {
    const ok = await post({ name: "x", tokens: [{ type: "text", value: "😀".repeat(100) }] })
    expect(ok.status).toBeLessThan(300)
    expect(m.create).toHaveBeenCalledTimes(1)
    const tooLong = await post({ name: "x", tokens: [{ type: "text", value: "😀".repeat(193) }] })
    expect(tooLong.status).toBe(400)
    expect(m.create).toHaveBeenCalledTimes(1)
  })

  it("answers 401 without a session", async () => {
    m.session.mockResolvedValue(null)
    expect((await get()).status).toBe(401)
    expect((await post({ name: "x" })).status).toBe(401)
  })

  it("answers 503 when the xvm-api link is missing", async () => {
    m.token.mockResolvedValue(null)
    expect((await get()).status).toBe(503)
    expect((await post({ name: "x" })).status).toBe(503)
  })

  it("answers 404 for a venue the caller cannot see, on list and create", async () => {
    m.requireVenue.mockResolvedValue({ ok: false, response: new Response(null, { status: 404 }) })
    expect((await get()).status).toBe(404)
    expect((await post({ name: "x" })).status).toBe(404)
    expect(m.list).not.toHaveBeenCalled()
    expect(m.create).not.toHaveBeenCalled()
  })
})
