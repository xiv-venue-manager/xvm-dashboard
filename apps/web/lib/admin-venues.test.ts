import { describe, it, expect } from "vitest"
import { isVenueRef, minutesLeft, removalConfirmed } from "./admin-venues"

describe("isVenueRef", () => {
  it("accepts an id or a slug", () => {
    expect(isVenueRef("ven_a1b2c3d4e5f6g7h8")).toBe(true)
    expect(isVenueRef("velvet-chord")).toBe(true)
  })

  it("refuses an empty value, spaces, slashes and anything too long", () => {
    for (const value of ["", " ", "a b", "a/b", "../x", "a".repeat(65)]) expect(isVenueRef(value)).toBe(false)
  })
})

describe("removalConfirmed", () => {
  it("needs the exact id, ignoring surrounding spaces", () => {
    expect(removalConfirmed("ven_1", "ven_1")).toBe(true)
    expect(removalConfirmed("  ven_1 ", "ven_1")).toBe(true)
  })

  it("refuses anything else, and refuses when there is no id", () => {
    expect(removalConfirmed("ven_2", "ven_1")).toBe(false)
    expect(removalConfirmed("", "ven_1")).toBe(false)
    expect(removalConfirmed("", "")).toBe(false)
  })
})

describe("minutesLeft", () => {
  const now = Date.parse("2026-12-19T12:00:00Z")

  it("rounds a part minute up", () => {
    expect(minutesLeft("2026-12-19T12:41:10Z", now)).toBe(42)
  })

  it("is zero once the session has ended", () => {
    expect(minutesLeft("2026-12-19T11:59:00Z", now)).toBe(0)
  })
})
