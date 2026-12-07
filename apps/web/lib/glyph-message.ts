import type { GlyphToken } from "@/lib/api/xvm-api"
import { allGlyphSymbols } from "@/lib/glyph-symbols"

export const GLYPH_MESSAGE_LIMIT = 192

const keyByCodepoint = new Map(allGlyphSymbols().map((symbol) => [symbol.codepoint, symbol.key]))
const codepointByKey = new Map(allGlyphSymbols().map((symbol) => [symbol.key, symbol.codepoint]))

export function textToTokens(text: string): GlyphToken[] {
  const tokens: GlyphToken[] = []
  let run = ""
  for (const char of text) {
    const key = keyByCodepoint.get(char.codePointAt(0)!)
    if (key === undefined) {
      run += char
      continue
    }
    if (run) {
      tokens.push({ type: "text", value: run })
      run = ""
    }
    tokens.push({ type: "symbol", value: key })
  }
  if (run) tokens.push({ type: "text", value: run })
  return tokens
}

export function tokensToText(tokens: GlyphToken[]): string {
  return tokens
    .map((token) => {
      if (token.type === "text") return token.value
      const codepoint = codepointByKey.get(token.value)
      return codepoint === undefined ? "" : String.fromCodePoint(codepoint)
    })
    .join("")
}

const utf8 = new TextEncoder()

export function glyphLength(text: string): number {
  return utf8.encode(text).length
}

export function insertAt(text: string, start: number, end: number, insert: string) {
  return { text: text.slice(0, start) + insert + text.slice(end), caret: start + insert.length }
}

export function counterTone(length: number): "ok" | "warn" | "over" {
  if (length > GLYPH_MESSAGE_LIMIT) return "over"
  return length >= Math.ceil(GLYPH_MESSAGE_LIMIT * 0.9) ? "warn" : "ok"
}

export function hasEmoji(text: string): boolean {
  for (const char of text) {
    if (char.codePointAt(0)! > 0xffff) return true
  }
  return false
}
