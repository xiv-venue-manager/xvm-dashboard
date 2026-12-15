import { describe, it, expect } from "vitest"
import { patronLogQuery, PATRON_LOG_RESET_QUERY, type PatronLogFilters } from "./patron-log-query"

const empty: PatronLogFilters = { eventId: "", from: "", to: "", character: "", classification: "all" }

describe("patronLogQuery", () => {
  it("keeps the log tab when no filter is set", () => {
    expect(patronLogQuery(empty)).toBe("?tab=log")
  })

  it("keeps the log tab beside a date range", () => {
    expect(patronLogQuery({ ...empty, from: "2026-12-05", to: "2026-12-12" })).toBe("?tab=log&from=2026-12-05&to=2026-12-12")
  })

  it("leaves the dates out when an event is chosen", () => {
    expect(patronLogQuery({ ...empty, eventId: "38", from: "2026-12-05", to: "2026-12-12" })).toBe("?tab=log&eventId=38")
  })

  it("adds a character and a classification", () => {
    expect(patronLogQuery({ ...empty, character: "Test Patron", classification: "staff" })).toBe(
      "?tab=log&character=Test+Patron&classification=staff"
    )
  })

  it("resets to the log tab, not to the profiles tab", () => {
    expect(PATRON_LOG_RESET_QUERY).toBe("?tab=log")
  })
})
