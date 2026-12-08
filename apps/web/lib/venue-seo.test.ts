import { describe, it, expect } from "vitest"
import { venueSeo } from "./venue-seo"

describe("venueSeo", () => {
  it("indexes an ordinary venue and previews its banner", () => {
    expect(venueSeo({ is_adult: false, banner_url: "https://cdn.example/banner.webp" })).toEqual({
      robots: undefined,
      ogImage: "https://cdn.example/banner.webp",
    })
  })

  it("falls back to the site image when an ordinary venue has no banner", () => {
    expect(venueSeo({ is_adult: false, banner_url: null })).toEqual({
      robots: undefined,
      ogImage: "/og-image.png",
    })
  })

  it("keeps an adult venue out of search and never previews its banner", () => {
    expect(venueSeo({ is_adult: true, banner_url: "https://cdn.example/banner.webp" })).toEqual({
      robots: { index: false, follow: true },
      ogImage: "/og-image.png",
    })
  })
})
