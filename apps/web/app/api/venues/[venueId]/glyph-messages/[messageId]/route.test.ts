import { describe, it, expect, vi, beforeEach } from "vitest"

const m = vi.hoisted(() => ({
  session: vi.fn(),
  token: vi.fn(),
  requireVenue: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}))

vi.mock("next-auth", () => ({ getServerSession: m.session }))
vi.mock("@/lib/auth", () => ({ authOptions: {} }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/venue-access", () => ({ requireMyVenue: m.requireVenue }))
vi.mock("@/lib/api/xvm-api-store", () => ({
  getValidXvmApiToken: m.token,
  xvmApiErrorResponse: () => new Response(null, { status: 500 }),
}))
vi.mock("@/lib/api/xvm-api", () => ({ updateGlyphMessage: m.update, deleteGlyphMessage: m.remove }))

import { PATCH, DELETE } from "./route"

type Handler = (req: Request, ctx: { params: Promise<{ venueId: string; messageId: string }> }) => Promise<Response>
const ctxFor = (messageId: string) => ({ params: Promise.resolve({ venueId: "gilded-lily", messageId }) })
const patch = (body: unknown, messageId = "7") =>
  (PATCH as unknown as Handler)(
    new Request("http://localhost/api", { method: "PATCH", body: JSON.stringify(body) }),
    ctxFor(messageId)
  )
const del = (messageId = "7") =>
  (DELETE as unknown as Handler)(new Request("http://localhost/api", { method: "DELETE" }), ctxFor(messageId))

beforeEach(() => {
  vi.resetAllMocks()
  m.session.mockResolvedValue({ user: { id: "u1" } })
  m.token.mockResolvedValue("tok")
  m.requireVenue.mockResolvedValue({ ok: true, venue: { id: "ven_1" } })
  m.update.mockResolvedValue({ id: 7, name: "Open night" })
  m.remove.mockResolvedValue(undefined)
})

describe("glyph message item", () => {
  it("replaces the name and tokens of the addressed message", async () => {
    const tokens = [{ type: "text", value: "hi" }]
    const res = await patch({ name: " Open night ", tokens })
    expect(res.status).toBe(200)
    expect(m.update).toHaveBeenCalledWith("tok", "ven_1", 7, { name: "Open night", tokens })
  })

  it("sends only the fields that were given", async () => {
    expect((await patch({ name: "Renamed" })).status).toBe(200)
    expect(m.update).toHaveBeenCalledWith("tok", "ven_1", 7, { name: "Renamed" })
  })

  it("rejects a blank name and a bad token before calling xvm-api", async () => {
    expect((await patch({ name: " " })).status).toBe(400)
    expect((await patch({ tokens: [{ type: "text", value: "" }] })).status).toBe(400)
    expect(m.update).not.toHaveBeenCalled()
  })

  it("rejects a message id that is not an integer", async () => {
    expect((await patch({ name: "x" }, "abc")).status).toBe(400)
    expect((await del("abc")).status).toBe(400)
    expect(m.update).not.toHaveBeenCalled()
    expect(m.remove).not.toHaveBeenCalled()
  })

  it("deletes the addressed message", async () => {
    const res = await del()
    expect(res.status).toBe(200)
    expect(m.remove).toHaveBeenCalledWith("tok", "ven_1", 7)
  })

  it("answers 401 without a session", async () => {
    m.session.mockResolvedValue(null)
    expect((await patch({ name: "x" })).status).toBe(401)
    expect((await del()).status).toBe(401)
  })

  it("answers 404 for a venue the caller cannot see", async () => {
    m.requireVenue.mockResolvedValue({ ok: false, response: new Response(null, { status: 404 }) })
    expect((await patch({ name: "x" })).status).toBe(404)
    expect((await del()).status).toBe(404)
    expect(m.update).not.toHaveBeenCalled()
    expect(m.remove).not.toHaveBeenCalled()
  })
})
