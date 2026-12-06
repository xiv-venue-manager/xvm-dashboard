import { GLYPH_CATEGORIES, type GlyphSymbol } from "@/lib/glyph-symbols"

export type GlyphGroup = { name: string; categories: string[]; symbols: GlyphSymbol[] }

const GROUP_DEFINITIONS: { name: string; categories: string[] }[] = [
  { name: "Boxed Letters", categories: ["Boxed Letters 1", "Boxed Letters 2"] },
  { name: "Boxed Numbers", categories: ["Boxed Numbers", "Boxed Numbers 11-31"] },
  { name: "Roman Numerals", categories: ["Boxed Roman Numerals"] },
  { name: "Number Symbols", categories: ["Number Symbols"] },
  { name: "Octagonal Numerals", categories: ["Octagonal Numerals"] },
  { name: "Markers", categories: ["Markers"] },
  { name: "Mouse Symbols", categories: ["Mouse Symbols"] },
  { name: "Regular Symbols", categories: ["Regular Symbols"] },
  { name: "Box Drawing", categories: ["Unicode Box Drawing"] },
  { name: "Tags", categories: ["IME Mode Tags", "Level Tags", "Clock Tags"] },
  { name: "Unique Glyphs", categories: ["Unique Glyphs"] },
  { name: "Other", categories: ["More Symbols", "Other Symbols"] },
]

export const GLYPH_GROUPS: GlyphGroup[] = GROUP_DEFINITIONS.map((definition) => ({
  ...definition,
  symbols: definition.categories.flatMap(
    (name) => GLYPH_CATEGORIES.find((category) => category.name === name)?.symbols ?? []
  ),
}))
