import { describe, it, expect } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { GlyphIcon } from "./glyph-icon"

const render = (codepoint: number, label = "Boxed A", className?: string) =>
  renderToStaticMarkup(createElement(GlyphIcon, { codepoint, label, className }))

describe("GlyphIcon", () => {
  it("renders the private-use character in the glyph font", () => {
    const html = render(0xe071)
    expect(html).toContain(String.fromCodePoint(0xe071))
    expect(html).toContain("var(--font-ffxiv-glyphs)")
  })

  it("labels the symbol for screen readers", () => {
    const html = render(0xe071, "Boxed A")
    expect(html).toContain('role="img"')
    expect(html).toContain('aria-label="Boxed A"')
  })

  it("passes the class name through", () => {
    expect(render(0xe071, "Boxed A", "text-2xl")).toContain('class="text-2xl"')
  })
})
