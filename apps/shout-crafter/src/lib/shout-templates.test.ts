import { describe, expect, it } from "vitest"
import { SHOUT_BYTE_LIMIT, SHOUT_COMMAND, buildShout, shoutBytes } from "./shout-templates"

describe("shoutBytes", () => {
  it("is 0 for an empty shout, which copies nothing", () => {
    expect(shoutBytes("")).toBe(0)
  })

  it("counts the /sh command the Copy button adds", () => {
    expect(shoutBytes("hello")).toBe(SHOUT_COMMAND.length + 5)
  })

  it("counts UTF-8 bytes, as the game does: é is 2, ★ is 3", () => {
    expect(shoutBytes("é★")).toBe(SHOUT_COMMAND.length + 5)
  })

  it("reaches the in-game cut: 496 plain characters after /sh fills the 500", () => {
    expect(shoutBytes("x".repeat(496))).toBe(SHOUT_BYTE_LIMIT)
  })

  it("counts more than the string length for the default decor and separator", () => {
    const shout = buildShout(
      { venueName: "The Velvet Lotus", tagline: "Ladies Night", server: "Crystal Balmung", location: "W12 P34", openTime: "20:00-23:00 ST", isAdult: true, djs: "Aria, Kenji", cta: "", extras: "", links: "" },
      "open",
    )
    expect(shoutBytes(shout)).toBeGreaterThan(SHOUT_COMMAND.length + shout.length)
  })
})
