import { describe, it, expect } from "vitest"
import { GLYPH_GROUPS } from "./glyph-groups"
import { GLYPH_CATEGORIES, allGlyphSymbols } from "./glyph-symbols"

describe("glyph palette groups", () => {
  it("puts every catalog category in exactly one group", () => {
    const grouped = GLYPH_GROUPS.flatMap((group) => group.categories).sort()
    const catalog = GLYPH_CATEGORIES.map((category) => category.name).sort()
    expect(grouped).toEqual(catalog)
  })

  it("shows every catalog symbol once", () => {
    const keys = GLYPH_GROUPS.flatMap((group) => group.symbols.map((symbol) => symbol.key)).sort()
    expect(keys).toEqual(allGlyphSymbols().map((symbol) => symbol.key).sort())
    expect(keys).toHaveLength(179)
  })

  it("has unique, non-empty group names", () => {
    const names = GLYPH_GROUPS.map((group) => group.name)
    expect(new Set(names).size).toBe(names.length)
    expect(GLYPH_GROUPS.filter((group) => group.symbols.length === 0)).toEqual([])
  })

  it("merges the bot's Discord-sized splits into one group each", () => {
    const size = (name: string) => GLYPH_GROUPS.find((group) => group.name === name)?.symbols.length
    expect(size("Boxed Letters")).toBe(26)
    expect(size("Boxed Numbers")).toBe(32)
    expect(size("Tags")).toBe(23)
    expect(size("Symbols")).toBe(38)
  })

  it("has 10 groups", () => {
    expect(GLYPH_GROUPS).toHaveLength(10)
  })
})
