import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

const m = vi.hoisted(() => ({
  session: vi.fn(),
  token: vi.fn(),
  lookup: vi.fn(),
  list: vi.fn(),
  me: vi.fn(),
  members: vi.fn(),
}))

vi.mock("next-auth", () => ({ getServerSession: m.session }))
vi.mock("@/lib/auth", () => ({ authOptions: {} }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/venue-access", () => ({ requireMyVenueRole: m.lookup }))
vi.mock("@/lib/api/xvm-api-store", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/xvm-api-store")>("@/lib/api/xvm-api-store")
  return { ...actual, getValidXvmApiToken: m.token, invalidateXvmApiCredential: vi.fn() }
})
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  listServices: m.list,
  getMe: m.me,
  listMemberships: m.members,
}))

beforeEach(() => {
  vi.clearAllMocks()
  m.session.mockResolvedValue({ user: { id: "user-1" } })
  m.token.mockResolvedValue("tok")
  m.lookup.mockResolvedValue({ ok: true, venue: { id: "xv-1", role: "STAFF" } })
  m.list.mockResolvedValue([
    { id: 1, name: "Swamp Sour", position_ids: [1] },
    { id: 2, name: "Opening Set", position_ids: [2] },
  ])
  m.me.mockResolvedValue({ person: { id: 4 } })
  m.members.mockResolvedValue([
    { person: { id: 3 }, position_ids: [] },
    { person: { id: 4 }, position_ids: [1] },
  ])
})

import { GET } from "./route"

const context = { params: Promise.resolve({ venueId: "my-venue" }) }
const get = () => GET(new Request("http://localhost/api") as never, context as never)

describe("GET /api/venues/[venueId]/services/sellable", () => {
  it("returns only the services the caller's own roles are granted", async () => {
    const res = await get()
    expect((await res.json()).map((s: { id: number }) => s.id)).toEqual([1])
    expect(m.list).toHaveBeenCalledWith("tok", "xv-1")
    expect(m.members).toHaveBeenCalledWith("tok", "xv-1")
  })

  it.each(["MANAGER", "OWNER"])("returns every service to a %s without checking roles", async (role) => {
    m.lookup.mockResolvedValue({ ok: true, venue: { id: "xv-1", role } })
    expect((await (await get()).json()).map((s: { id: number }) => s.id)).toEqual([1, 2])
    expect(m.me).not.toHaveBeenCalled()
    expect(m.members).not.toHaveBeenCalled()
  })

  it("returns nothing for a staff caller with no roles", async () => {
    m.me.mockResolvedValue({ person: { id: 3 } })
    expect(await (await get()).json()).toEqual([])
  })

  it("returns nothing when the caller is not in the member list", async () => {
    m.me.mockResolvedValue({ person: { id: 99 } })
    expect(await (await get()).json()).toEqual([])
  })

  it("refuses a venue the caller is not in without calling xvm-api", async () => {
    m.lookup.mockResolvedValue({ ok: false, response: NextResponse.json({ error: "Venue not found" }, { status: 404 }) })
    expect((await get()).status).toBe(404)
    expect(m.list).not.toHaveBeenCalled()
  })
})
