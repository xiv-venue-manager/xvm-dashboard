import { describe, it, expect, vi, beforeEach } from "vitest"

const m = vi.hoisted(() => ({ listEvents: vi.fn(), getRoster: vi.fn() }))

vi.mock("@/lib/api/xvm-api", () => ({
  EVENT_LIST_WINDOW_MS: 59 * 24 * 60 * 60 * 1000,
  listEvents: m.listEvents,
  getEventRoster: m.getRoster,
}))

import { listCopySources } from "./event-copy-sources"

const item = (id: number | null, startsAt: string, over = {}) => ({
  id,
  title: `Event ${id}`,
  starts_at: startsAt,
  cancelled_at: null,
  ...over,
})
const shift = (over = {}) => ({ cancelled_at: null, ...over })
const position = (shifts: unknown[], over = {}) => ({ archived_at: null, shifts, ...over })

let rosters: Record<number, unknown[]>

beforeEach(() => {
  vi.resetAllMocks()
  rosters = {}
  m.getRoster.mockImplementation(async (_t: string, _v: string, id: number) => rosters[id] ?? [])
})

describe("list the events a roster can be copied from", () => {
  it("keeps events that have a live roster and counts positions and shifts, newest first", async () => {
    m.listEvents.mockResolvedValue([
      item(1, "2026-11-14T18:00:00Z"),
      item(2, "2026-11-28T18:00:00Z"),
    ])
    rosters[1] = [position([shift(), shift()]), position([shift()])]
    rosters[2] = [position([shift()])]
    expect(await listCopySources("tok", "ven_1", 9)).toEqual([
      { id: 2, title: "Event 2", startsAt: "2026-11-28T18:00:00Z", positions: 1, shifts: 1 },
      { id: 1, title: "Event 1", startsAt: "2026-11-14T18:00:00Z", positions: 2, shifts: 3 },
    ])
  })

  it("leaves out the event itself, cancelled and not-yet-created occurrences, and empty rosters", async () => {
    m.listEvents.mockResolvedValue([
      item(9, "2026-12-12T18:00:00Z"),
      item(3, "2026-11-14T18:00:00Z", { cancelled_at: "2026-11-10T00:00:00Z" }),
      item(null, "2026-11-21T18:00:00Z"),
      item(4, "2026-11-28T18:00:00Z"),
    ])
    rosters[9] = [position([shift()])]
    rosters[3] = [position([shift()])]
    rosters[4] = []
    expect(await listCopySources("tok", "ven_1", 9)).toEqual([])
    expect(m.getRoster).not.toHaveBeenCalledWith("tok", "ven_1", 9)
    expect(m.getRoster).not.toHaveBeenCalledWith("tok", "ven_1", 3)
  })

  it("does not count archived positions or cancelled shifts", async () => {
    m.listEvents.mockResolvedValue([item(1, "2026-11-14T18:00:00Z")])
    rosters[1] = [
      position([shift(), shift({ cancelled_at: "2026-11-10T00:00:00Z" })]),
      position([shift()], { archived_at: "2026-11-01T00:00:00Z" }),
    ]
    expect(await listCopySources("tok", "ven_1", 9)).toEqual([
      { id: 1, title: "Event 1", startsAt: "2026-11-14T18:00:00Z", positions: 1, shifts: 1 },
    ])
  })

  it("reads at most the ten most recent events", async () => {
    m.listEvents.mockResolvedValue(
      Array.from({ length: 14 }, (_, i) => item(i + 1, `2026-11-${String(i + 1).padStart(2, "0")}T18:00:00Z`))
    )
    await listCopySources("tok", "ven_1", 99)
    expect(m.getRoster).toHaveBeenCalledTimes(10)
    expect(m.getRoster).toHaveBeenCalledWith("tok", "ven_1", 14)
    expect(m.getRoster).not.toHaveBeenCalledWith("tok", "ven_1", 4)
  })
})
