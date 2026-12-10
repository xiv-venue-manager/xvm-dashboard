import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

const m = vi.hoisted(() => ({ gate: vi.fn(), order: vi.fn(), create: vi.fn(), update: vi.fn(), dismiss: vi.fn(), dismissQuestion: vi.fn() }))

vi.mock("@/lib/admin-access", () => ({ requirePlatformAdmin: m.gate }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  orderHelpEntries: m.order,
  createHelpEntry: m.create,
  updateHelpEntry: m.update,
  dismissHelpMiss: m.dismiss,
  dismissHelpQuestion: m.dismissQuestion,
}))

import { PUT } from "./order/route"
import { POST } from "./entries/route"
import { PATCH } from "./entries/[slug]/route"
import { DELETE as DISMISS } from "./search-misses/[id]/route"
import { DELETE as DISMISS_QUESTION } from "./questions/[id]/route"

const json = (body: unknown) =>
  new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) })
const call = (handler: unknown, req: Request, ctx?: unknown) =>
  (handler as (r: Request, c?: unknown) => Promise<Response>)(req, ctx)

beforeEach(() => {
  vi.clearAllMocks()
  m.gate.mockResolvedValue({ error: null, userId: "u1", token: "tok" })
})

describe("admin help routes", () => {
  it("returns the gate's response and calls nothing for a non-admin", async () => {
    m.gate.mockResolvedValue({ error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) })
    expect((await call(PUT, json({ slugs: ["a"] }))).status).toBe(403)
    expect(m.order).not.toHaveBeenCalled()
  })

  it("rejects an empty or malformed order", async () => {
    expect((await call(PUT, json({ slugs: [] }))).status).toBe(400)
    expect((await call(PUT, json({ slugs: ["Bad Slug"] }))).status).toBe(400)
  })

  it("passes a valid order through with the person's token", async () => {
    m.order.mockResolvedValue([])
    expect((await call(PUT, json({ slugs: ["a", "b"] }))).status).toBe(200)
    expect(m.order).toHaveBeenCalledWith("tok", ["a", "b"])
  })

  it("rejects a new entry with a bad slug or an over-long short answer", async () => {
    const ok = { slug: "a-b", title: "T", summary: "S", body: "B", area: "website", audiences: ["owner", "staff"], topics: [], published: false }
    expect((await call(POST, json({ ...ok, slug: "A B" }))).status).toBe(400)
    expect((await call(POST, json({ ...ok, summary: "x".repeat(281) }))).status).toBe(400)
    expect((await call(POST, json({ ...ok, audiences: [] }))).status).toBe(400)
    expect((await call(POST, json({ ...ok, audiences: ["everyone"] }))).status).toBe(400)
    m.create.mockResolvedValue({ slug: "a-b" })
    expect((await call(POST, json(ok))).status).toBe(201)
  })

  it("does not accept a slug change on edit", async () => {
    m.update.mockResolvedValue({ slug: "a-b" })
    const res = await call(PATCH, json({ title: "New" }), { params: Promise.resolve({ slug: "a-b" }) })
    expect(res.status).toBe(200)
    expect(m.update).toHaveBeenCalledWith("tok", "a-b", { title: "New" })
  })

  it("dismisses an empty search by numeric id only", async () => {
    m.dismiss.mockResolvedValue(undefined)
    const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
    expect((await call(DISMISS, new Request("http://localhost/api", { method: "DELETE" }), ctx("12"))).status).toBe(204)
    expect(m.dismiss).toHaveBeenCalledWith("tok", 12)
    expect((await call(DISMISS, new Request("http://localhost/api", { method: "DELETE" }), ctx("1x"))).status).toBe(404)
    m.gate.mockResolvedValue({ error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) })
    expect((await call(DISMISS, new Request("http://localhost/api", { method: "DELETE" }), ctx("12"))).status).toBe(403)
    expect(m.dismiss).toHaveBeenCalledTimes(1)
  })

  it("dismisses a question by numeric id only", async () => {
    m.dismissQuestion.mockResolvedValue(undefined)
    const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
    const del = () => new Request("http://localhost/api", { method: "DELETE" })
    expect((await call(DISMISS_QUESTION, del(), ctx("7"))).status).toBe(204)
    expect(m.dismissQuestion).toHaveBeenCalledWith("tok", 7)
    expect((await call(DISMISS_QUESTION, del(), ctx("7x"))).status).toBe(404)
    m.gate.mockResolvedValue({ error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) })
    expect((await call(DISMISS_QUESTION, del(), ctx("7"))).status).toBe(403)
    expect(m.dismissQuestion).toHaveBeenCalledTimes(1)
  })
})
