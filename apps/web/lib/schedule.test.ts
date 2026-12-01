import { describe, expect, it } from "vitest"
import { buildWeek, weekStartOf } from "@/lib/schedule"
import type { BoardShift, EventItem, ShiftRow, TaskRow } from "@/lib/api/xvm-api"

const MONDAY = new Date("2026-11-23T00:00:00Z")
const NOW = new Date("2026-11-25T12:00:00Z")

function event(over: Partial<EventItem> & { id: number | null; starts_at: string }): EventItem {
  return {
    materialized: over.id !== null,
    recurrence_rule_id: null,
    scheduled_at: null,
    title: "Night",
    description: null,
    event_type: null,
    location: null,
    image_url: null,
    ends_at: over.starts_at,
    published_at: "2026-11-01T00:00:00Z",
    cancelled_at: null,
    cancel_reason: null,
    ...over,
  }
}

function shift(over: Partial<ShiftRow> & { id: number }): ShiftRow {
  return {
    membership_id: 1,
    position_id: null,
    event_id: null,
    event_shift_id: null,
    scheduled_start: "2026-11-26T20:00:00Z",
    scheduled_end: "2026-11-26T23:00:00Z",
    actual_start: null,
    actual_end: null,
    auto_closed_at: null,
    claimed_at: null,
    approved_at: null,
    approved_by_person_id: null,
    cancelled_at: null,
    cancel_reason: null,
    notes: null,
    payroll_entry_id: null,
    worked_minutes: null,
    status: "scheduled",
    created_at: "2026-11-01T00:00:00Z",
    updated_at: "2026-11-01T00:00:00Z",
    ...over,
  } as ShiftRow
}

function slot(over: Partial<BoardShift> & { id: number; event_id: number }): BoardShift {
  return {
    event_position_id: 1,
    starts_at: "2026-11-26T20:00:00Z",
    ends_at: "2026-11-26T23:00:00Z",
    capacity: 1,
    cancelled_at: null,
    cancel_reason: null,
    taken: 0,
    pending: 0,
    event_title: "Night",
    position_id: 1,
    position_name: "Dancer",
    ...over,
  }
}

function task(over: Partial<TaskRow> & { id: number }): TaskRow {
  return {
    title: "Order dyes",
    description: null,
    priority: 2,
    due_at: "2026-11-24T18:00:00Z",
    category_id: null,
    assigned_membership_id: null,
    assigned_position_id: null,
    started_at: null,
    completed_at: null,
    completed_by_person_id: null,
    cancelled_at: null,
    cancel_reason: null,
    created_by_person_id: null,
    created_at: "2026-11-01T00:00:00Z",
    updated_at: "2026-11-01T00:00:00Z",
    ...over,
  }
}

const base = {
  weekStart: MONDAY,
  now: NOW,
  events: [] as EventItem[],
  shifts: [] as ShiftRow[],
  board: [] as BoardShift[],
  tasks: [] as TaskRow[],
  names: new Map([[1, "Kiri"], [2, "Ava"]]),
  roles: new Map([[1, "Bar"]]),
  currentMembershipId: 1,
}

describe("weekStartOf", () => {
  it("is the Monday of the week, in UTC", () => {
    expect(weekStartOf(new Date("2026-11-25T12:00:00Z")).toISOString()).toBe("2026-11-23T00:00:00.000Z")
    expect(weekStartOf(new Date("2026-11-29T23:59:00Z")).toISOString()).toBe("2026-11-23T00:00:00.000Z")
    expect(weekStartOf(new Date("2026-11-23T00:00:00Z")).toISOString()).toBe("2026-11-23T00:00:00.000Z")
  })
})

describe("buildWeek", () => {
  it("returns seven days from Monday and marks today", () => {
    const days = buildWeek(base)
    expect(days.map((d) => d.key)).toEqual([
      "2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29",
    ])
    expect(days.filter((d) => d.today).map((d) => d.key)).toEqual(["2026-11-25"])
  })

  it("puts an event on its day with its shifts nested and counts the open seats", () => {
    const days = buildWeek({
      ...base,
      events: [event({ id: 10, title: "Masquerade", starts_at: "2026-11-28T20:00:00Z", ends_at: "2026-11-28T23:00:00Z" })],
      shifts: [
        shift({ id: 1, event_id: 10, membership_id: 1, position_id: 1, scheduled_start: "2026-11-28T20:00:00Z", scheduled_end: "2026-11-28T23:00:00Z" }),
        shift({ id: 2, event_id: 10, membership_id: 2, scheduled_start: "2026-11-28T20:00:00Z", scheduled_end: "2026-11-28T23:00:00Z" }),
      ],
      board: [
        slot({
          id: 7,
          event_id: 10,
          capacity: 3,
          taken: 2,
          pending: 0,
          position_name: "Dancer",
          starts_at: "2026-11-28T20:00:00Z",
          ends_at: "2026-11-28T23:00:00Z",
        }),
      ],
    })
    const saturday = days[5]
    expect(saturday.events).toHaveLength(1)
    const e = saturday.events[0]
    expect(e.title).toBe("Masquerade")
    expect(e.filled).toBe(2)
    expect(e.total).toBe(3)
    expect(e.shifts.map((s) => [s.who, s.role])).toEqual([["Kiri", "Bar"], ["Ava", null], [null, "Dancer"]])
  })

  it("counts every free seat of an open slot, minus pending claims", () => {
    const days = buildWeek({
      ...base,
      events: [event({ id: 10, starts_at: "2026-11-26T20:00:00Z" })],
      board: [slot({ id: 7, event_id: 10, capacity: 4, taken: 1, pending: 1 })],
    })
    const e = days[3].events[0]
    expect(e.filled).toBe(0)
    expect(e.total).toBe(2)
    expect(e.shifts[0]).toMatchObject({ who: null, seats: 2 })
  })

  it("shows a shift with no event as a plain opening on its day", () => {
    const days = buildWeek({
      ...base,
      shifts: [shift({ id: 3, event_id: null, membership_id: 2, scheduled_start: "2026-11-27T21:00:00Z", scheduled_end: "2026-11-28T00:00:00Z" })],
    })
    expect(days[4].openings.map((s) => s.who)).toEqual(["Ava"])
    expect(days[4].events).toEqual([])
  })

  it("leaves out a cancelled shift", () => {
    const days = buildWeek({
      ...base,
      shifts: [shift({ id: 3, cancelled_at: "2026-11-20T00:00:00Z" })],
    })
    expect(days.flatMap((d) => d.openings)).toEqual([])
  })

  it("marks the signed-in member's own shifts", () => {
    const days = buildWeek({
      ...base,
      shifts: [shift({ id: 1, membership_id: 1 }), shift({ id: 2, membership_id: 2 })],
    })
    expect(days[3].openings.map((s) => [s.who, s.mine])).toEqual([["Kiri", true], ["Ava", false]])
  })

  it("names a member it does not know instead of dropping the shift", () => {
    const days = buildWeek({ ...base, shifts: [shift({ id: 1, membership_id: 99 })] })
    expect(days[3].openings[0].who).toBe("Someone")
  })

  it("shows a cancelled event as cancelled and a draft as a draft", () => {
    const days = buildWeek({
      ...base,
      events: [
        event({ id: 1, starts_at: "2026-11-24T20:00:00Z", cancelled_at: "2026-11-20T00:00:00Z" }),
        event({ id: 2, starts_at: "2026-11-24T21:00:00Z", published_at: null }),
        event({ id: 3, starts_at: "2026-11-24T22:00:00Z" }),
      ],
    })
    expect(days[1].events.map((e) => e.state)).toEqual(["cancelled", "draft", "published"])
  })

  it("orders a day's events and shifts by start time", () => {
    const days = buildWeek({
      ...base,
      events: [
        event({ id: 2, title: "Late", starts_at: "2026-11-24T22:00:00Z" }),
        event({ id: 1, title: "Early", starts_at: "2026-11-24T18:00:00Z" }),
      ],
    })
    expect(days[1].events.map((e) => e.title)).toEqual(["Early", "Late"])
  })

  it("lists tasks on the day they are due, done or not, and skips cancelled and undated ones", () => {
    const days = buildWeek({
      ...base,
      tasks: [
        task({ id: 1, title: "Order dyes", due_at: "2026-11-24T18:00:00Z" }),
        task({ id: 2, title: "Restock bar", due_at: "2026-11-24T19:00:00Z", completed_at: "2026-11-24T20:00:00Z" }),
        task({ id: 3, title: "Cancelled", due_at: "2026-11-24T19:00:00Z", cancelled_at: "2026-11-23T00:00:00Z" }),
        task({ id: 4, title: "No date", due_at: null }),
        task({ id: 5, title: "Next week", due_at: "2026-12-02T00:00:00Z" }),
      ],
    })
    expect(days[1].tasks.map((t) => [t.title, t.done])).toEqual([["Order dyes", false], ["Restock bar", true]])
    expect(days.flatMap((d) => d.tasks)).toHaveLength(2)
  })

  it("ignores anything outside the week", () => {
    const days = buildWeek({
      ...base,
      events: [event({ id: 1, starts_at: "2026-11-30T20:00:00Z" })],
      shifts: [shift({ id: 1, scheduled_start: "2026-11-22T20:00:00Z", scheduled_end: "2026-11-22T23:00:00Z" })],
    })
    expect(days.flatMap((d) => d.events)).toEqual([])
    expect(days.flatMap((d) => d.openings)).toEqual([])
  })
})
