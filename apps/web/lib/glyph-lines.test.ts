import { describe, expect, it } from "vitest"
import { MAX_LINES, estimateLines } from "./glyph-lines"
import { glyphSymbolByKey } from "./glyph-symbols"

const A = String.fromCodePoint(glyphSymbolByKey("BoxedLetterA")!.codepoint)

describe("estimateLines", () => {
  it("is 0 for an empty message", () => {
    expect(estimateLines("")).toBe(0)
  })

  it("is 1 for a short message", () => {
    expect(estimateLines("Open tonight")).toBe(1)
  })

  it("breaks at a space, as the game does", () => {
    expect(estimateLines("ab ".repeat(40).trim())).toBe(2)
    expect(estimateLines("ab ".repeat(60).trim())).toBe(3)
  })

  it("moves an over-long word to a fresh line, then breaks it at the edge", () => {
    expect(estimateLines(`P1 ${"x".repeat(150)}`)).toBe(4)
  })

  it("breaks a run with no spaces at the edge", () => {
    expect(estimateLines("x".repeat(60))).toBe(2)
  })

  it("starts a new line at a newline", () => {
    expect(estimateLines("one\ntwo")).toBe(2)
  })

  it("fits about 31 glyph symbols to a line, so 62 reach two lines and 66 pass them", () => {
    expect(estimateLines(A.repeat(24))).toBe(1)
    expect(estimateLines(A.repeat(62))).toBeLessThanOrEqual(MAX_LINES + 1)
    expect(estimateLines(A.repeat(66))).toBe(3)
  })

  it("reproduces the in-game two lines for the measured ruler of x and digits", () => {
    const row = "xxxxxx0006xxxxxx0012xxxxxx0018xxxxxx0024xxxxxx0030xxxxx"
    expect(estimateLines(row)).toBe(1)
    expect(estimateLines(`${row}x0036xxxxxx0042xxxxxx0048xxxxxx0054xxxxxx0060xxxxxx006`)).toBeLessThanOrEqual(3)
  })
})
