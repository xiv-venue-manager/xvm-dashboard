import { describe, it, expect, vi, beforeEach } from "vitest"

const m = vi.hoisted(() => ({
  getEvent: vi.fn(),
  getRoster: vi.fn(),
  addPosition: vi.fn(),
  addShift: vi.fn(),
  denied: false,
}))

vi.mock("@/lib/api/venue-action", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/venue-action")>()),
  withVenueAction: async (_venue: string, _label: string, run: (t: string, v: string) => Promise<Response>) =>
    m.denied ? new Response(null, { status: 401 }) : run("tok", "ven_1"),
}))
vi.mock("@/lib/api/xvm-api", () => ({
  getEvent: m.getEvent,
  getEventRoster: m.getRoster,
  addEventPosition: m.addPosition,
  addEventShift: m.addShift,
}))

import { POST } from "./route"

type Ctx = Parameters<typeof POST>[1]
const ctx = (eventId = "9"): Ctx => ({ params: Promise.resolve({ venueId: "gilded-lily", eventId }) })
const call = (body: unknown = { sourceEventId: 4 }, eventId?: string) =>
  POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) }), ctx(eventId))

const shift = (over = {}) => ({
  id: 1,
  event_position_id: 1,
  starts_at: "2026-11-14T18:00:00Z",
  ends_at: "2026-11-14T21:00:00Z",
  capacity: 2,
  cancelled_at: null,
  cancel_reason: null,
  taken: 0,
  pending: 0,
  people: [],
  ...over,
})
const rosterPosition = (over = {}) => ({
  id: 1,
  position_id: 10,
  name: "Greeter",
  archived_at: null,
  sort_order: 0,
  shifts: [shift()],
  ...over,
})
const eventRow = (id: number, startsAt: string, over = {}) => ({
  id,
  starts_at: startsAt,
  cancelled_at: null,
  archived_at: null,
  ...over,
})

let rosters: Record<number, unknown[]>
let events: Record<number, ReturnType<typeof eventRow>>

beforeEach(() => {
  vi.resetAllMocks()
  m.denied = false
  rosters = { 4: [rosterPosition()], 9: [] }
  events = { 4: eventRow(4, "2026-11-14T18:00:00Z"), 9: eventRow(9, "2026-11-28T18:00:00Z") }
  m.getEvent.mockImplementation(async (_t: string, _v: string, id: number) => events[id])
  m.getRoster.mockImplementation(async (_t: string, _v: string, id: number) => rosters[id])
  m.addPosition.mockResolvedValue({ id: 77 })
  m.addShift.mockResolvedValue(undefined)
})

describe("copy a roster from another event", () => {
  it("adds the positions and shifts moved by the gap between the two starts", async () => {
    const res = await call()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ positions: 1, shifts: 1, skipped: 0, failed: 0 })
    expect(m.addPosition).toHaveBeenCalledWith("tok", "ven_1", 9, 10)
    expect(m.addShift).toHaveBeenCalledWith("tok", "ven_1", 9, 77, {
      starts_at: "2026-11-28T18:00:00.000Z",
      ends_at: "2026-11-28T21:00:00.000Z",
      capacity: 2,
    })
  })

  it("reuses a position the target has without shifts and leaves a populated one alone", async () => {
    rosters[4] = [
      rosterPosition({ id: 1, position_id: 10 }),
      rosterPosition({ id: 2, position_id: 11, sort_order: 1 }),
    ]
    rosters[9] = [
      { id: 50, position_id: 10, name: "Greeter", archived_at: null, sort_order: 0, shifts: [] },
      { id: 51, position_id: 11, name: "Bar", archived_at: null, sort_order: 1, shifts: [shift({ id: 9 })] },
    ]
    const res = await call()
    expect(await res.json()).toEqual({ positions: 0, shifts: 1, skipped: 1, failed: 0 })
    expect(m.addPosition).not.toHaveBeenCalled()
    expect(m.addShift).toHaveBeenCalledTimes(1)
    expect(m.addShift.mock.calls[0][3]).toBe(50)
  })

  it("counts a failed position and carries on with the rest", async () => {
    rosters[4] = [
      rosterPosition({ id: 1, position_id: 10 }),
      rosterPosition({ id: 2, position_id: 11, sort_order: 1 }),
    ]
    m.addPosition.mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce({ id: 78 })
    const res = await call()
    expect(await res.json()).toEqual({ positions: 1, shifts: 1, skipped: 0, failed: 1 })
  })

  it("refuses to copy an event onto itself", async () => {
    expect((await call({ sourceEventId: 9 })).status).toBe(400)
    expect(m.addPosition).not.toHaveBeenCalled()
  })

  it("refuses a source with no roster", async () => {
    rosters[4] = []
    expect((await call()).status).toBe(400)
    expect(m.addPosition).not.toHaveBeenCalled()
  })

  it.each([["cancelled_at"], ["archived_at"]])("refuses a target that has %s set", async (field) => {
    events[9] = eventRow(9, "2026-11-28T18:00:00Z", { [field]: "2026-11-20T00:00:00Z" })
    expect((await call()).status).toBe(409)
    expect(m.addPosition).not.toHaveBeenCalled()
  })

  it("rejects a missing source", async () => {
    expect((await call({})).status).toBe(400)
    expect(m.getEvent).not.toHaveBeenCalled()
  })

  it("rejects a non-numeric event id", async () => {
    expect((await call({ sourceEventId: 4 }, "abc")).status).toBe(404)
    expect(m.getEvent).not.toHaveBeenCalled()
  })

  it("answers 401 before it judges the body", async () => {
    m.denied = true
    expect((await call({})).status).toBe(401)
    expect(m.getEvent).not.toHaveBeenCalled()
  })
})
