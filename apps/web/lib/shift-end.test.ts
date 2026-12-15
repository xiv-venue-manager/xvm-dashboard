import { describe, it, expect } from "vitest"
import { endAfterStart, formatWorked } from "./shift-end"

describe("endAfterStart", () => {
  it("puts a later time on the same local day", () => {
    expect(endAfterStart("2026-01-15T20:00:00Z", "23:30", "UTC")?.toISOString()).toBe("2026-01-15T23:30:00.000Z")
  })

  it("rolls to the next day when the time has already passed", () => {
    expect(endAfterStart("2026-01-15T22:00:00Z", "02:15", "UTC")?.toISOString()).toBe("2026-01-16T02:15:00.000Z")
  })

  it("rolls a full day when the time equals the clock-in", () => {
    expect(endAfterStart("2026-01-15T22:00:00Z", "22:00", "UTC")?.toISOString()).toBe("2026-01-16T22:00:00.000Z")
  })

  it("reads the time in the given zone, not UTC", () => {
    expect(endAfterStart("2026-01-16T03:00:00Z", "23:30", "America/Los_Angeles")?.toISOString()).toBe("2026-01-16T07:30:00.000Z")
  })

  it("handles a zone with a half-hour offset", () => {
    expect(endAfterStart("2026-01-15T16:00:00Z", "23:00", "Asia/Kolkata")?.toISOString()).toBe("2026-01-15T17:30:00.000Z")
  })

  it("follows summer time", () => {
    expect(endAfterStart("2026-07-10T19:00:00Z", "23:00", "Europe/London")?.toISOString()).toBe("2026-07-10T22:00:00.000Z")
  })

  it("refuses text that is not an hour and minute", () => {
    for (const bad of ["", "24:00", "7:5", "12:60", "noon"]) expect(endAfterStart("2026-01-15T20:00:00Z", bad, "UTC")).toBeNull()
  })

  it("refuses a clock-in that is not a date", () => {
    expect(endAfterStart("not a date", "10:00", "UTC")).toBeNull()
  })
})

describe("formatWorked", () => {
  it("writes hours and zero-padded minutes", () => {
    expect(formatWorked("2026-01-15T19:00:00Z", "2026-01-15T23:00:00Z")).toBe("4h 00m")
    expect(formatWorked("2026-01-15T19:00:00Z", "2026-01-16T00:30:00Z")).toBe("5h 30m")
  })

  it("rounds down to whole minutes", () => {
    expect(formatWorked("2026-01-15T19:00:00Z", "2026-01-15T19:45:59Z")).toBe("0h 45m")
  })
})
