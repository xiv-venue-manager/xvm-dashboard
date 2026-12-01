import { describe, expect, it } from "vitest"
import { buildDays, buildWeek, filterDay, formatRange, formatViewerRange, monthRange, todayIn, weekStartOf } from "@/lib/schedule"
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
  base: "/dashboard/v",
  timeZone: "UTC",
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

describe("links", () => {
  const withEverything = () =>
    buildWeek({
      ...base,
      events: [
        event({ id: 10, title: "Masquerade", starts_at: "2026-11-28T20:00:00Z", ends_at: "2026-11-28T23:00:00Z" }),
        event({ id: null, title: "Weekly night", starts_at: "2026-11-24T20:00:00Z" }),
      ],
      shifts: [
        shift({ id: 1, event_id: 10, scheduled_start: "2026-11-28T20:00:00Z", scheduled_end: "2026-11-28T23:00:00Z" }),
        shift({ id: 2, event_id: null, scheduled_start: "2026-11-27T21:00:00Z", scheduled_end: "2026-11-28T00:00:00Z" }),
      ],
      board: [slot({ id: 7, event_id: 10, capacity: 2, taken: 0, starts_at: "2026-11-28T20:00:00Z" })],
      tasks: [task({ id: 5, due_at: "2026-11-24T18:00:00Z" })],
    })

  it("links an event to its page, and a not-yet-created night to the events list", () => {
    const days = withEverything()
    expect(days[5].events[0].href).toBe("/dashboard/v/events/10")
    expect(days[1].events[0].href).toBe("/dashboard/v/events")
  })

  it("links a shift on an event, and an open seat, to that event's page", () => {
    const e = withEverything()[5].events[0]
    expect(e.shifts.map((s) => s.href)).toEqual(["/dashboard/v/events/10", "/dashboard/v/events/10"])
  })

  it("keeps the shift id of an open seat so it can be claimed", () => {
    const open = withEverything()[5].events[0].shifts.find((s) => s.who === null)
    expect(open?.eventShiftId).toBe(7)
  })

  it("links a walk-in opening to the Shifts page for its week", () => {
    expect(withEverything()[4].openings[0].href).toBe("/dashboard/v/shifts?w=2026-11-23")
  })

  it("links a task to the Tasks page", () => {
    expect(withEverything()[1].tasks[0].href).toBe("/dashboard/v/tasks")
  })

  it("links a day to the week that holds it", () => {
    const days = withEverything()
    expect(days[0].href).toBe("/dashboard/v/schedule?w=2026-11-23")
    expect(days[6].href).toBe("/dashboard/v/schedule?w=2026-11-23")
  })
})

describe("in a venue timezone", () => {
  const NY = "America/New_York"
  const keysWithEvents = (days: ReturnType<typeof buildWeek>) => days.filter((d) => d.events.length > 0).map((d) => d.key)

  it("keeps a New York evening event on its own day, not the next UTC day", () => {
    const days = buildWeek({
      ...base,
      timeZone: NY,
      events: [event({ id: 1, starts_at: "2026-11-29T02:00:00Z", ends_at: "2026-11-29T05:00:00Z" })],
    })
    expect(keysWithEvents(days)).toEqual(["2026-11-28"])
    expect(keysWithEvents(buildWeek({ ...base, events: [event({ id: 1, starts_at: "2026-11-29T02:00:00Z" })] }))).toEqual(["2026-11-29"])
  })

  it("puts a Tokyo early morning on the local day, which is later than the UTC day", () => {
    const days = buildWeek({
      ...base,
      timeZone: "Asia/Tokyo",
      events: [event({ id: 1, starts_at: "2026-11-24T16:00:00Z" })],
    })
    expect(keysWithEvents(days)).toEqual(["2026-11-25"])
  })

  it("follows the daylight saving change in New York", () => {
    const days = buildDays({
      ...base,
      timeZone: NY,
      start: new Date("2026-10-26T00:00:00Z"),
      count: 14,
      events: [
        event({ id: 1, starts_at: "2026-11-01T03:30:00Z" }),
        event({ id: 2, starts_at: "2026-11-02T01:30:00Z" }),
      ],
    })
    expect(keysWithEvents(days)).toEqual(["2026-10-31", "2026-11-01"])
  })

  it("marks today by the venue's date, not UTC's", () => {
    const days = buildWeek({ ...base, timeZone: NY, now: new Date("2026-11-30T02:00:00Z") })
    expect(days.filter((d) => d.today).map((d) => d.key)).toEqual(["2026-11-29"])
  })

  it("finds the venue's today and its week", () => {
    const today = todayIn(new Date("2026-11-30T02:00:00Z"), NY)
    expect(today.toISOString()).toBe("2026-11-29T00:00:00.000Z")
    expect(weekStartOf(today).toISOString()).toBe("2026-11-23T00:00:00.000Z")
  })

  it("puts a task due late in the evening on the venue's day", () => {
    const days = buildWeek({
      ...base,
      timeZone: NY,
      tasks: [task({ id: 1, due_at: "2026-11-25T03:00:00Z" })],
    })
    expect(days[1].tasks).toHaveLength(1)
    expect(days[2].tasks).toHaveLength(0)
  })

  it("links a late-evening walk-in to the week of its venue date", () => {
    const days = buildWeek({
      ...base,
      timeZone: NY,
      shifts: [
        shift({ id: 1, scheduled_start: null, actual_start: "2026-11-30T03:00:00Z", actual_end: "2026-11-30T05:00:00Z", scheduled_end: null }),
      ],
    })
    const sunday = days[6]
    expect(sunday.key).toBe("2026-11-29")
    expect(sunday.openings[0].href).toBe("/dashboard/v/shifts?w=2026-11-23")
  })
})

describe("formatRange", () => {
  it("reads a same-day range in the venue timezone", () => {
    expect(formatRange("2026-12-02T19:00:00Z", "2026-12-02T22:00:00Z", "America/New_York")).toBe("2PM–5PM")
    expect(formatRange("2026-12-02T19:00:00Z", "2026-12-02T22:00:00Z", "UTC")).toBe("7PM–10PM")
  })

  it("marks a range that ends on a later day", () => {
    expect(formatRange("2026-12-07T00:00:00Z", "2026-12-07T22:00:00Z", "America/New_York")).toBe("7PM–5PM +1")
    expect(formatRange("2026-12-05T20:00:00Z", "2026-12-07T01:00:00Z", "UTC")).toBe("8PM–1AM +2")
  })

  it("does not mark a range that ends exactly at midnight, because that closes the same day", () => {
    expect(formatRange("2026-12-03T21:00:00Z", "2026-12-04T00:00:00Z", "UTC")).toBe("9PM–12AM")
    expect(formatRange("2026-12-03T02:00:00Z", "2026-12-03T05:00:00Z", "America/New_York")).toBe("9PM–12AM")
  })

  it("still marks a range that runs past midnight", () => {
    expect(formatRange("2026-12-03T21:00:00Z", "2026-12-04T00:30:00Z", "UTC")).toBe("9PM–12:30AM +1")
  })

  it("shows a midnight end the same way for the viewer", () => {
    expect(formatViewerRange("2026-12-03T21:00:00Z", "2026-12-04T00:00:00Z", "Europe/London", "2026-12-03")).toBe("9PM–12AM")
  })

  it("does not mark a range that stays on one local day even when UTC crosses midnight", () => {
    expect(formatRange("2026-12-05T20:00:00Z", "2026-12-06T03:00:00Z", "America/Los_Angeles")).toBe("12PM–7PM")
  })
})

describe("formatViewerRange", () => {
  it("reads the viewer's clock for an event on the same day", () => {
    expect(formatViewerRange("2026-12-02T19:00:00Z", "2026-12-02T22:00:00Z", "Europe/Paris", "2026-12-02")).toBe("8PM–11PM")
  })

  it("names the weekday when the viewer's day differs from the column's day", () => {
    expect(formatViewerRange("2026-11-29T02:00:00Z", "2026-11-29T05:00:00Z", "Asia/Tokyo", "2026-11-28")).toBe("Sun 11AM–2PM")
  })

  it("marks an end on a later viewer day", () => {
    expect(formatViewerRange("2026-12-05T20:00:00Z", "2026-12-06T03:00:00Z", "UTC", "2026-12-05")).toBe("8PM–3AM +1")
  })

  it("matches the venue range when the viewer is in the same timezone", () => {
    const venue = formatRange("2026-12-02T19:00:00Z", "2026-12-02T22:00:00Z", "America/New_York")
    expect(formatViewerRange("2026-12-02T19:00:00Z", "2026-12-02T22:00:00Z", "America/Toronto", "2026-12-02")).toBe(venue)
  })
})

describe("filterDay", () => {
  const all = { events: true, shifts: true, tasks: true }
  const day = () =>
    buildWeek({
      ...base,
      events: [event({ id: 10, title: "Night", starts_at: "2026-11-26T20:00:00Z" })],
      shifts: [
        shift({ id: 1, event_id: 10, membership_id: 1 }),
        shift({ id: 2, event_id: 10, membership_id: 2 }),
        shift({ id: 3, event_id: null, membership_id: 2, scheduled_start: "2026-11-26T21:00:00Z" }),
        shift({ id: 4, event_id: null, membership_id: 1, scheduled_start: "2026-11-26T22:00:00Z" }),
      ],
      tasks: [task({ id: 5, due_at: "2026-11-26T12:00:00Z" })],
    })[3]

  it("shows everything when every filter is on", () => {
    const v = filterDay(day(), all, false)
    expect([v.events.length, v.flatEvents.length, v.openings.length, v.tasks.length]).toEqual([1, 0, 2, 1])
  })

  it("hides tasks when the Tasks filter is off", () => {
    expect(filterDay(day(), { ...all, tasks: false }, false).tasks).toEqual([])
  })

  it("hides walk-ins when the Shifts filter is off but keeps the events", () => {
    const v = filterDay(day(), { ...all, shifts: false }, false)
    expect(v.openings).toEqual([])
    expect(v.events).toHaveLength(1)
  })

  it("keeps an event's shifts, flat, when only the Shifts filter is on", () => {
    const v = filterDay(day(), { events: false, shifts: true, tasks: false }, false)
    expect(v.events).toEqual([])
    expect(v.flatEvents.map((e) => e.title)).toEqual(["Night"])
    expect(v.openings).toHaveLength(2)
  })

  it("narrows to the signed-in member's shifts, and drops tasks, under My shifts", () => {
    const v = filterDay(day(), all, true)
    expect(v.events).toHaveLength(1)
    expect(v.openings.map((s) => s.who)).toEqual(["Kiri"])
    expect(v.tasks).toEqual([])
  })

  it("shows nothing for a day with nothing of the chosen kind", () => {
    const v = filterDay(day(), { events: false, shifts: false, tasks: false }, false)
    expect([v.events, v.flatEvents, v.openings, v.tasks].every((x) => x.length === 0)).toBe(true)
  })
})

describe("monthRange", () => {
  it("starts on the Monday on or before the 1st and covers every week the month touches", () => {
    const nov = monthRange(new Date("2026-11-15T00:00:00Z"))
    expect(nov.start.toISOString()).toBe("2026-10-26T00:00:00.000Z")
    expect(nov.count).toBe(42)
    expect(nov.month).toBe(10)
    const dec = monthRange(new Date("2026-12-20T00:00:00Z"))
    expect(dec.start.toISOString()).toBe("2026-11-30T00:00:00.000Z")
    expect(dec.count).toBe(35)
  })

  it("needs only four weeks for a February that starts on a Monday", () => {
    const feb = monthRange(new Date("2027-02-10T00:00:00Z"))
    expect(feb.start.toISOString()).toBe("2027-02-01T00:00:00.000Z")
    expect(feb.count).toBe(28)
  })
})

describe("buildDays for a month", () => {
  it("marks the days outside the month so the grid can dim them", () => {
    const { start, count, month } = monthRange(new Date("2026-12-10T00:00:00Z"))
    const { weekStart, ...rest } = base
    void weekStart
    const days = buildDays({ ...rest, start, count, month })
    expect(days).toHaveLength(35)
    expect(days[0].key).toBe("2026-11-30")
    expect(days[0].inMonth).toBe(false)
    expect(days[1].inMonth).toBe(true)
    expect(days[31].key).toBe("2026-12-31")
    expect(days[31].inMonth).toBe(true)
    expect(days[32].inMonth).toBe(false)
  })

  it("treats every day as in the month when no month is given", () => {
    expect(buildWeek(base).every((d) => d.inMonth)).toBe(true)
  })

  it("places an event on its day within a month window", () => {
    const { start, count, month } = monthRange(new Date("2026-11-15T00:00:00Z"))
    const { weekStart, ...rest } = base
    void weekStart
    const days = buildDays({
      ...rest,
      start,
      count,
      month,
      events: [event({ id: 3, title: "Late month", starts_at: "2026-11-27T20:00:00Z" })],
    })
    expect(days.find((d) => d.events.length > 0)?.key).toBe("2026-11-27")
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
