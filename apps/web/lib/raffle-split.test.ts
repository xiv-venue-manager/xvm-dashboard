import { describe, expect, it } from "vitest"
import { formatGilExact, raffleSplit } from "./raffle-split"

describe("raffleSplit", () => {
  it("splits the pot by the winners' share", () => {
    expect(raffleSplit(4, 100_000, 5_000)).toEqual({ pot: 400_000, winnersTake: 200_000, venueTake: 200_000 })
  })

  it("rounds the winners' take down and gives the remainder to the venue, as the API does", () => {
    expect(raffleSplit(1, 101, 3_333)).toEqual({ pot: 101, winnersTake: 33, venueTake: 68 })
  })

  it("is empty with no tickets", () => {
    expect(raffleSplit(0, 100_000, 5_000)).toEqual({ pot: 0, winnersTake: 0, venueTake: 0 })
  })

  it("gives everything to the winners at 100%", () => {
    expect(raffleSplit(3, 50_000, 10_000)).toEqual({ pot: 150_000, winnersTake: 150_000, venueTake: 0 })
  })
})

describe("formatGilExact", () => {
  it("writes the whole amount with separators", () => {
    expect(formatGilExact(3_350_000)).toBe("3,350,000 gil")
  })
})
