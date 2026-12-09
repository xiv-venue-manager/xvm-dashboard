import { describe, expect, it } from "vitest"
import type { TimelineItem } from "@/components/timeline-feed"
import { formatServerTime } from "@/lib/server-time"
import {
  browserDateOrder,
  dateFormatHint,
  filterByDates,
  formatPickedDates,
  parseTypedDates,
  rangeBounds,
  searchItems,
  timelineQuery,
  type DateOrder,
  type PickedRange,
} from "./timeline-search"

const sale: TimelineItem = {
  id: "s1",
  type: "sale",
  timestamp: "2026-12-09T12:29:00Z",
  data: {
    amount: 100000,
    customerName: "Wren Willow",
    notes: null,
    service: { id: "1", name: "Swamp Sour" },
    event: { id: "e1", title: "Frog Night" },
    staff: {
      name: "Moss Bank",
      displayName: null,
      image: null,
      characters: [],
      memberships: [],
    },
  },
}

const shift: TimelineItem = {
  id: "h1",
  type: "shift_start",
  timestamp: "2026-12-08T20:00:00Z",
  data: { staffName: "Tad Pole", roleName: "DJ", shiftId: "9" },
}

const patron: TimelineItem = {
  id: "p1",
  type: "patron_exit",
  timestamp: "2026-12-07T22:00:00Z",
  data: {
    characterName: "Wren Willow",
    world: "Sargatanas",
    action: "exit",
    countChange: null,
    event: null,
    loggedBy: null,
  },
}

const all = [sale, shift, patron]
const ids = (items: TimelineItem[]) => items.map((item) => item.id)

describe("searchItems", () => {
  it("returns everything when the query is empty", () => {
    expect(ids(searchItems(all, "  "))).toEqual(["s1", "h1", "p1"])
  })

  it("finds a sale by service, customer, staff, event and amount", () => {
    for (const q of ["swamp", "moss", "frog night", "100,000", "100000"]) {
      expect(ids(searchItems(all, q))).toEqual(["s1"])
    }
  })

  it("finds shifts by person and role, and patrons by name, world and direction", () => {
    expect(ids(searchItems(all, "tad dj"))).toEqual(["h1"])
    expect(ids(searchItems(all, "sargatanas"))).toEqual(["p1"])
    expect(ids(searchItems(all, "left"))).toEqual(["p1"])
    expect(ids(searchItems(all, "wren"))).toEqual(["s1", "p1"])
  })

  it("prefers entries containing the query as typed, then falls back to every word matching", () => {
    expect(ids(searchItems(all, "moss bank"))).toEqual(["s1"])
    expect(ids(searchItems(all, "swamp wren"))).toEqual(["s1"])
    expect(ids(searchItems(all, "swamp tad"))).toEqual([])
  })
})

describe("filterByDates", () => {
  const on = (iso: string) => new Date(`${iso}T12:00:00`)
  const days = (range?: PickedRange) => ids(filterByDates(all, range, formatServerTime))

  it("keeps everything when no date is picked", () => {
    expect(days(undefined)).toEqual(["s1", "h1", "p1"])
    expect(days({ from: undefined })).toEqual(["s1", "h1", "p1"])
  })

  it("treats a single picked day as that whole day", () => {
    expect(days({ from: on("2026-12-09") })).toEqual(["s1"])
    expect(days({ from: on("2026-12-08"), to: on("2026-12-08") })).toEqual(["h1"])
  })

  it("covers every day of a range, both ends included", () => {
    expect(days({ from: on("2026-12-07"), to: on("2026-12-09") })).toEqual(["s1", "h1", "p1"])
    expect(days({ from: on("2026-12-08"), to: on("2026-12-09") })).toEqual(["s1", "h1"])
  })

  it("finds nothing outside the range", () => {
    expect(days({ from: on("2026-11-01"), to: on("2026-11-30") })).toEqual([])
  })
})

describe("timelineQuery", () => {
  it("asks for 50 entries, adding the type filter and the period only when set", () => {
    expect(timelineQuery("all", null)).toBe("limit=50")
    expect(timelineQuery("sales", null)).toBe("limit=50&type=sales")
    expect(timelineQuery("all", { from: "2026-12-07T00:00:00.000Z", to: "2026-12-09T00:00:00.000Z" })).toBe(
      "limit=50&from=2026-12-07T00%3A00%3A00.000Z&to=2026-12-09T00%3A00%3A00.000Z"
    )
  })
})

describe("rangeBounds", () => {
  it("is null without a picked day", () => {
    expect(rangeBounds(undefined)).toBeNull()
    expect(rangeBounds({ from: undefined })).toBeNull()
  })

  it("runs from the start of the first day to the start of the day after the last", () => {
    const bounds = rangeBounds({ from: new Date(2026, 11, 7, 15), to: new Date(2026, 11, 9, 3) })
    expect(bounds).toEqual({
      from: new Date(2026, 11, 7).toISOString(),
      to: new Date(2026, 11, 10).toISOString(),
    })
  })

  it("covers just the one day when only a start is picked", () => {
    expect(rangeBounds({ from: new Date(2026, 11, 31) })).toEqual({
      from: new Date(2026, 11, 31).toISOString(),
      to: new Date(2027, 0, 1).toISOString(),
    })
  })
})

describe("parseTypedDates", () => {
  const today = new Date(2026, 11, 9, 15)
  const day = (y: number, m: number, d: number) => new Date(y, m - 1, d)
  const parse = (text: string, order: DateOrder = "dayFirst") => parseTypedDates(text, order, today)

  it("reads a single numeric date in the browser's order", () => {
    for (const q of ["9/12/26", "09/12/2026", "9.12.26", "9-12-26"]) {
      expect(parse(q)?.range).toEqual({ from: day(2026, 12, 9), to: day(2026, 12, 9) })
    }
    expect(parse("9/12/26", "monthFirst")?.range).toEqual({ from: day(2026, 9, 12), to: day(2026, 9, 12) })
  })

  it("uses the latest occurrence that is not in the future when there is no year", () => {
    expect(parse("9/12")?.range.from).toEqual(day(2026, 12, 9))
    expect(parse("25/12")?.range.from).toEqual(day(2025, 12, 25))
    expect(parse("12/25", "monthFirst")?.range.from).toEqual(day(2025, 12, 25))
  })

  it("uses the only valid reading when the browser's order cannot be a real date", () => {
    expect(parse("25/12/26", "monthFirst")?.range.from).toEqual(day(2026, 12, 25))
    expect(parse("12/25/26", "dayFirst")?.range.from).toEqual(day(2026, 12, 25))
  })

  it("reads written dates in either order, with an optional year", () => {
    expect(parse("dec 7")?.range.from).toEqual(day(2026, 12, 7))
    expect(parse("7 dec")?.range.from).toEqual(day(2026, 12, 7))
    expect(parse("7 December 2025")?.range.from).toEqual(day(2025, 12, 7))
    expect(parse("sept 3 2026")?.range.from).toEqual(day(2026, 9, 3))
  })

  it("reads ranges joined by a spaced dash, to or until", () => {
    const week = { from: day(2026, 12, 7), to: day(2026, 12, 9) }
    for (const q of ["7/12 - 9/12", "7/12 to 9/12", "7/12 until 9/12", "dec 7 - dec 9", "7 dec – 9 dec"]) {
      expect(parse(q)?.range).toEqual(week)
    }
  })

  it("swaps a backwards range and shares a year given on either end", () => {
    expect(parse("9/12 - 7/12")?.range).toEqual({ from: day(2026, 12, 7), to: day(2026, 12, 9) })
    expect(parse("7/12 - 8/12/25")?.range).toEqual({ from: day(2025, 12, 7), to: day(2025, 12, 8) })
  })

  it("carries a range with no year across new year", () => {
    expect(parse("28/12 - 3/1")?.range).toEqual({ from: day(2025, 12, 28), to: day(2026, 1, 3) })
  })

  it("leaves anything that is not a date to keyword search", () => {
    for (const q of ["swamp", "dec", "7/12-8/12", "7/12 - 8/12 - 9/12", "32/1", "30/2/26", "moss bank", ""]) {
      expect(parse(q)).toBeNull()
    }
  })
})

describe("formatPickedDates", () => {
  const day = (m: number, d: number) => new Date(2026, m - 1, d)

  it("writes picked days in the browser's order, and parses back to the same days", () => {
    const range = { from: day(12, 7), to: day(12, 9) }
    expect(formatPickedDates(range, "dayFirst")).toBe("07/12/26 – 09/12/26")
    expect(formatPickedDates(range, "monthFirst")).toBe("12/07/26 – 12/09/26")
    for (const order of ["dayFirst", "monthFirst"] as const) {
      expect(parseTypedDates(formatPickedDates(range, order), order)?.range).toEqual(range)
    }
  })

  it("writes one day once, and nothing when no day is picked", () => {
    expect(formatPickedDates({ from: day(12, 7) }, "dayFirst")).toBe("07/12/26")
    expect(formatPickedDates({ from: day(12, 7), to: day(12, 7) }, "dayFirst")).toBe("07/12/26")
    expect(formatPickedDates(undefined, "dayFirst")).toBe("")
    expect(formatPickedDates({ from: undefined }, "dayFirst")).toBe("")
  })
})

describe("dateFormatHint", () => {
  it("shows the pattern in the browser's order", () => {
    expect(dateFormatHint("dayFirst")).toBe("dd/mm/yy – dd/mm/yy")
    expect(dateFormatHint("monthFirst")).toBe("mm/dd/yy – mm/dd/yy")
  })
})

describe("browserDateOrder", () => {
  it("tells day-first and month-first locales apart", () => {
    expect(browserDateOrder("en-US")).toBe("monthFirst")
    expect(browserDateOrder("en-GB")).toBe("dayFirst")
    expect(browserDateOrder("de-DE")).toBe("dayFirst")
  })
})
