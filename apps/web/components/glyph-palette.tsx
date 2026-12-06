"use client"

import { useState } from "react"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { GlyphIcon } from "@/components/glyph-icon"
import { GLYPH_GROUPS } from "@/lib/glyph-groups"
import { searchGlyphSymbols, type GlyphSymbol } from "@/lib/glyph-symbols"

export function GlyphPalette({ onInsert }: { onInsert: (symbol: GlyphSymbol) => void }) {
  const [category, setCategory] = useState(GLYPH_GROUPS[0].name)
  const [query, setQuery] = useState("")
  const searching = query.trim() !== ""
  const symbols = searching
    ? searchGlyphSymbols(query)
    : (GLYPH_GROUPS.find((entry) => entry.name === category)?.symbols ?? [])

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Select value={category} onValueChange={setCategory} disabled={searching}>
          <SelectTrigger aria-label="Symbol category" className="sm:w-60">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {GLYPH_GROUPS.map((entry) => (
              <SelectItem key={entry.name} value={entry.name}>
                {entry.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search symbols by name"
          aria-label="Search symbols by name"
        />
      </div>

      {symbols.length === 0 ? (
        <p className="text-sm text-muted-foreground">No symbols match.</p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1.5">
          {symbols.map((symbol) => (
            <button
              key={symbol.key}
              type="button"
              title={symbol.name}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onInsert(symbol)}
              className="flex h-11 items-center justify-center rounded-md border border-[var(--blue-015)] bg-[var(--card)] text-2xl hover:bg-[var(--blue-007)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--xiv-blue)]"
            >
              <GlyphIcon codepoint={symbol.codepoint} label={symbol.name} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
