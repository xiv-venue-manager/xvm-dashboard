import { describe, it, expect, vi, beforeEach } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

const m = vi.hoisted(() => ({ fetchHelp: vi.fn() }))

vi.mock("@/lib/help-reader", () => ({ fetchHelp: m.fetchHelp }))
vi.mock("@/components/help-back-link", () => ({ HelpBackLink: () => null }))
vi.mock("@/components/site-footer", () => ({ SiteFooter: () => null }))

import HelpArticlePage from "./page"

const entry = (videoUrl: string | null) => ({
  slug: "pot-payroll-mode",
  title: "Pot payroll mode",
  summary: "How the pot is shared.",
  body: "First paragraph.\n\n## A heading\n\nSecond paragraph.",
  video_url: videoUrl,
})

const render = async () => renderToStaticMarkup(await HelpArticlePage({ params: Promise.resolve({ slug: "pot-payroll-mode" }) }))

beforeEach(() => {
  vi.clearAllMocks()
})

describe("help article page", () => {
  it("plays the entry's video above the article when it has one", async () => {
    m.fetchHelp.mockResolvedValue({ ok: true, json: async () => entry("https://media.example.com/help/1/a.mp4") })
    const html = await render()
    expect(html).toContain("<video")
    expect(html).toContain('src="https://media.example.com/help/1/a.mp4"')
    expect(html).toContain("controls")
    expect(html.indexOf("<video")).toBeLessThan(html.indexOf("First paragraph."))
  })

  it("shows no video element when the entry has none", async () => {
    m.fetchHelp.mockResolvedValue({ ok: true, json: async () => entry(null) })
    const html = await render()
    expect(html).not.toContain("<video")
    expect(html).toContain("First paragraph.")
  })

  it("still renders an entry from an older API that sends no video field", async () => {
    const legacy: Partial<ReturnType<typeof entry>> = entry(null)
    delete legacy.video_url
    m.fetchHelp.mockResolvedValue({ ok: true, json: async () => legacy })
    const html = await render()
    expect(html).not.toContain("<video")
    expect(html).toContain("Pot payroll mode")
  })
})
