import { describe, it, expect } from "vitest"
import { GLYPH_CATEGORIES, allGlyphSymbols, glyphSymbolByKey } from "./glyph-symbols"

const MAX_GLYPH_SYMBOL_KEY_LENGTH = 64

describe("glyph symbol catalog", () => {
  const symbols = allGlyphSymbols()
  const shared = GLYPH_CATEGORIES.filter((category) => category.shared).flatMap((category) => category.symbols)
  const extra = GLYPH_CATEGORIES.filter((category) => !category.shared).flatMap((category) => category.symbols)

  it("carries the bot's 127 shared symbols and the 52 extras", () => {
    expect(shared).toHaveLength(127)
    expect(extra).toHaveLength(52)
    expect(symbols).toHaveLength(179)
  })

  it("keeps every key unique and within the key length limit", () => {
    const keys = symbols.map((symbol) => symbol.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys.filter((key) => key.length > MAX_GLYPH_SYMBOL_KEY_LENGTH)).toEqual([])
  })

  it("gives every symbol its own codepoint", () => {
    const codepoints = symbols.map((symbol) => symbol.codepoint)
    expect(new Set(codepoints).size).toBe(codepoints.length)
  })

  it("keeps the shared symbols in the 11 categories the bot ships", () => {
    expect(GLYPH_CATEGORIES.filter((category) => category.shared)).toHaveLength(11)
  })

  it("finds a symbol by key", () => {
    expect(glyphSymbolByKey("BoxedLetterA")).toEqual({ key: "BoxedLetterA", name: "Boxed Letter A", codepoint: 0xe071 })
    expect(glyphSymbolByKey("NoSuchKey")).toBeUndefined()
  })
})
