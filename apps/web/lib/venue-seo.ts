import type { Metadata } from "next"

const DEFAULT_OG_IMAGE = "/og-image.png"

export function venueSeo(venue: { is_adult: boolean; banner_url: string | null }): {
  robots: Metadata["robots"]
  ogImage: string
} {
  if (venue.is_adult) return { robots: { index: false, follow: true }, ogImage: DEFAULT_OG_IMAGE }
  return { robots: undefined, ogImage: venue.banner_url ?? DEFAULT_OG_IMAGE }
}
