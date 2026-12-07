import { GLYPH_WIDTHS } from "@/lib/glyph-widths"

export const LINE_LIMIT = 430
export const MAX_LINES = 2

const SPACING = 0.667
const UNKNOWN_WIDTH = 13

function advance(char: string): number {
  return (GLYPH_WIDTHS[char.codePointAt(0)!] ?? UNKNOWN_WIDTH) + SPACING
}

function wordWidth(word: string): number {
  let total = 0
  for (const char of word) total += advance(char)
  return total
}

export function estimateLines(text: string): number {
  if (text === "") return 0
  let lines = 1
  let used = 0
  const paragraphs = text.split("\n")
  for (const [index, paragraph] of paragraphs.entries()) {
    if (index > 0) {
      lines += 1
      used = 0
    }
    for (const word of paragraph.split(" ")) {
      const gap = used === 0 ? 0 : advance(" ")
      const width = wordWidth(word)
      if (used + gap + width <= LINE_LIMIT) {
        used += gap + width
        continue
      }
      if (used > 0) {
        lines += 1
        used = 0
      }
      for (const char of word) {
        const step = advance(char)
        if (used + step > LINE_LIMIT) {
          lines += 1
          used = 0
        }
        used += step
      }
    }
  }
  return lines
}
