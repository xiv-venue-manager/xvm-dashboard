import { GLYPH_CATEGORIES, type GlyphSymbol } from "@/lib/glyph-symbols"

export type GlyphGroup = { name: string; categories: string[]; symbols: GlyphSymbol[] }

const GROUP_DEFINITIONS: { name: string; categories: string[] }[] = [
  { name: "Boxed Letters", categories: ["Boxed Letters 1", "Boxed Letters 2"] },
  {
    name: "Numbers",
    categories: [
      "Boxed Numbers",
      "Boxed Numbers 11-31",
      "Boxed Roman Numerals",
      "Number Symbols",
      "Octagonal Numerals",
    ],
  },
  {
    name: "Symbols",
    categories: [
      "Regular Symbols",
      "Unique Glyphs",
      "More Symbols",
      "Other Symbols",
      "Markers",
      "Mouse Symbols",
      "Unicode Box Drawing",
      "IME Mode Tags",
      "Level Tags",
      "Clock Tags",
    ],
  },
]

export const GLYPH_GROUPS: GlyphGroup[] = GROUP_DEFINITIONS.map((definition) => ({
  ...definition,
  symbols: definition.categories.flatMap(
    (name) => GLYPH_CATEGORIES.find((category) => category.name === name)?.symbols ?? []
  ),
}))
