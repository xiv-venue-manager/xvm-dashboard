import { describe, it, expect } from "vitest"
import {
  GLYPH_MESSAGE_LIMIT,
  counterTone,
  hasEmoji,
  glyphLength,
  insertAt,
  textToTokens,
  tokensToText,
} from "./glyph-message"
import { glyphSymbolByKey } from "./glyph-symbols"

const sym = (key: string) => String.fromCodePoint(glyphSymbolByKey(key)!.codepoint)
const A = sym("BoxedLetterA")
const B = sym("BoxedLetterB")
const LINE = sym("HorizontalLine")

describe("constants", () => {
  it("match the game's measured Party Finder rules", () => {
    expect(GLYPH_MESSAGE_LIMIT).toBe(192)
  })
})

describe("textToTokens", () => {
  it("returns no tokens for an empty string", () => {
    expect(textToTokens("")).toEqual([])
  })

  it("keeps plain text as one text token", () => {
    expect(textToTokens("Come visit")).toEqual([{ type: "text", value: "Come visit" }])
  })

  it("splits text around a symbol", () => {
    expect(textToTokens(`Come ${A} tonight`)).toEqual([
      { type: "text", value: "Come " },
      { type: "symbol", value: "BoxedLetterA" },
      { type: "text", value: " tonight" },
    ])
  })

  it("puts adjacent symbols side by side with no empty text between them", () => {
    expect(textToTokens(`${A}${B}`)).toEqual([
      { type: "symbol", value: "BoxedLetterA" },
      { type: "symbol", value: "BoxedLetterB" },
    ])
  })

  it("handles a symbol at the start and at the end", () => {
    expect(textToTokens(`${A}hi${B}`)).toEqual([
      { type: "symbol", value: "BoxedLetterA" },
      { type: "text", value: "hi" },
      { type: "symbol", value: "BoxedLetterB" },
    ])
  })

  it("turns a box-drawing character into a symbol token", () => {
    expect(textToTokens(`a${LINE}b`)).toEqual([
      { type: "text", value: "a" },
      { type: "symbol", value: "HorizontalLine" },
      { type: "text", value: "b" },
    ])
  })
})

describe("tokensToText", () => {
  it("joins text and symbol codepoints", () => {
    expect(
      tokensToText([
        { type: "text", value: "Come " },
        { type: "symbol", value: "BoxedLetterA" },
      ])
    ).toBe(`Come ${A}`)
  })

  it("skips a symbol key that is not in the catalog", () => {
    expect(
      tokensToText([
        { type: "text", value: "a" },
        { type: "symbol", value: "NoSuchKey" },
        { type: "text", value: "b" },
      ])
    ).toBe("ab")
  })

  it("is the inverse of textToTokens", () => {
    for (const text of ["", "plain", `${A}`, `${A}${B}`, `x${A}y${LINE}z`, "emoji 😀 stays text"]) {
      expect(tokensToText(textToTokens(text))).toBe(text)
    }
  })
})

describe("glyphLength", () => {
  it("is 0 for an empty string", () => {
    expect(glyphLength("")).toBe(0)
  })

  it("counts text at face length, matching the in-game 172 left for 20 letters", () => {
    expect(GLYPH_MESSAGE_LIMIT - glyphLength("x".repeat(20))).toBe(172)
  })

  it("counts each symbol as 3, matching the in-game 132 left for 20 symbols", () => {
    expect(GLYPH_MESSAGE_LIMIT - glyphLength(A.repeat(20))).toBe(132)
  })

  it("charges a mix by kind", () => {
    expect(glyphLength(`Hi${A}!`)).toBe(6)
  })

  it("charges a box-drawing symbol 3", () => {
    expect(glyphLength(LINE)).toBe(3)
  })

  it("counts UTF-8 bytes, matching the in-game 187 left after pasting é★", () => {
    expect(GLYPH_MESSAGE_LIMIT - glyphLength("é★")).toBe(187)
  })

  it("counts a character outside the BMP as 4", () => {
    expect(glyphLength("😀")).toBe(4)
  })

  it("reaches exactly the limit at 64 symbols and at 189 letters plus one symbol", () => {
    expect(glyphLength(A.repeat(64))).toBe(GLYPH_MESSAGE_LIMIT)
    expect(glyphLength(`${"x".repeat(189)}${A}`)).toBe(GLYPH_MESSAGE_LIMIT)
  })
})

describe("insertAt", () => {
  it("inserts at the caret and returns the caret after it", () => {
    expect(insertAt("abcd", 2, 2, A)).toEqual({ text: `ab${A}cd`, caret: 3 })
  })

  it("replaces a selection", () => {
    expect(insertAt("abcd", 1, 3, A)).toEqual({ text: `a${A}d`, caret: 2 })
  })

  it("appends at the end", () => {
    expect(insertAt("ab", 2, 2, A)).toEqual({ text: `ab${A}`, caret: 3 })
  })
})

describe("counterTone", () => {
  it("is ok below 90 percent, warn from 90 percent to the limit, over past it", () => {
    expect(counterTone(172)).toBe("ok")
    expect(counterTone(173)).toBe("warn")
    expect(counterTone(192)).toBe("warn")
    expect(counterTone(193)).toBe("over")
  })
})

describe("hasEmoji", () => {
  it("is false for plain text, accents and symbols", () => {
    expect(hasEmoji(`Hi é ★ ${A}`)).toBe(false)
  })

  it("is true for an emoji, which the Party Finder box cannot take", () => {
    expect(hasEmoji("Party 😀")).toBe(true)
  })
})

describe("line breaks", () => {
  it("cost 1 byte, matching the in-game 189 left for a, a line break, b", () => {
    expect(GLYPH_MESSAGE_LIMIT - glyphLength("a\nb")).toBe(189)
  })
})
