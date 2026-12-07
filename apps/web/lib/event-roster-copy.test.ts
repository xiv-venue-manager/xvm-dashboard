import { describe, it, expect } from "vitest"
import { planRosterCopy } from "./event-roster-copy"
import type { RosterPosition, RosterShift } from "@/lib/api/xvm-api"

const shift = (id: number, startsAt: string, endsAt: string, over: Partial<RosterShift> = {}): RosterShift => ({
  id,
  event_position_id: 1,
  starts_at: startsAt,
  ends_at: endsAt,
  capacity: 1,
  cancelled_at: null,
  cancel_reason: null,
  taken: 0,
  pending: 0,
  people: [],
  ...over,
})

const position = (over: Partial<RosterPosition> & { shifts: RosterShift[] }): RosterPosition => ({
  id: 1,
  position_id: 10,
  name: "Greeter",
  archived_at: null,
  sort_order: 0,
  ...over,
})

const DAY = 24 * 60 * 60 * 1000

describe("plan a roster copy", () => {
  it("moves each shift by the gap between the two event starts", () => {
    const source = [position({ shifts: [shift(1, "2026-11-14T18:00:00Z", "2026-11-14T21:00:00Z", { capacity: 2 })] })]
    expect(planRosterCopy(source, 14 * DAY)).toEqual([
      {
        positionId: 10,
        shifts: [{ starts_at: "2026-11-28T18:00:00.000Z", ends_at: "2026-11-28T21:00:00.000Z", capacity: 2 }],
      },
    ])
  })

  it("moves backwards when the target is earlier", () => {
    const source = [position({ shifts: [shift(1, "2026-11-28T18:00:00Z", "2026-11-28T21:00:00Z")] })]
    expect(planRosterCopy(source, -14 * DAY)[0].shifts[0].starts_at).toBe("2026-11-14T18:00:00.000Z")
  })

  it("leaves out archived positions and cancelled shifts", () => {
    const source = [
      position({
        id: 1,
        position_id: 10,
        shifts: [
          shift(1, "2026-11-14T18:00:00Z", "2026-11-14T21:00:00Z"),
          shift(2, "2026-11-14T21:00:00Z", "2026-11-15T00:00:00Z", { cancelled_at: "2026-11-10T00:00:00Z" }),
        ],
      }),
      position({
        id: 2,
        position_id: 11,
        archived_at: "2026-11-01T00:00:00Z",
        shifts: [shift(3, "2026-11-14T18:00:00Z", "2026-11-14T21:00:00Z")],
      }),
    ]
    const plan = planRosterCopy(source, DAY)
    expect(plan.map((p) => p.positionId)).toEqual([10])
    expect(plan[0].shifts).toHaveLength(1)
  })

  it("keeps a position that has no shifts", () => {
    expect(planRosterCopy([position({ shifts: [] })], DAY)).toEqual([{ positionId: 10, shifts: [] }])
  })

  it("keeps the source's position order", () => {
    const source = [
      position({ id: 1, position_id: 10, sort_order: 2, shifts: [] }),
      position({ id: 2, position_id: 11, sort_order: 1, shifts: [] }),
    ]
    expect(planRosterCopy(source, DAY).map((p) => p.positionId)).toEqual([11, 10])
  })

  it("plans nothing for an empty source", () => {
    expect(planRosterCopy([], DAY)).toEqual([])
  })
})
