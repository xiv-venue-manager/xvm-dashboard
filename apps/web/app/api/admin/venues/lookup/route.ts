import { NextRequest, NextResponse } from "next/server"
import { requirePlatformAdmin } from "@/lib/admin-access"
import { isVenueRef } from "@/lib/admin-venues"
import { xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { getPublicVenue, getPublicVenueBySlug, XvmApiError, type PublicVenue } from "@/lib/api/xvm-api"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"

async function orNull(read: () => Promise<PublicVenue>): Promise<PublicVenue | null> {
  try {
    return await read()
  } catch (err) {
    if (err instanceof XvmApiError && err.status === 404) return null
    throw err
  }
}

export const GET = withRateLimit(
  async (request: NextRequest) => {
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const ref = new URL(request.url).searchParams.get("ref")?.trim() ?? ""
    if (!isVenueRef(ref)) return NextResponse.json({ error: "Enter a venue id or slug." }, { status: 400 })
    try {
      const venue = (await orNull(() => getPublicVenue(ref))) ?? (await orNull(() => getPublicVenueBySlug(ref)))
      if (!venue) {
        return NextResponse.json({ error: "No active venue has that id or slug." }, { status: 404 })
      }
      return NextResponse.json({ id: venue.id, slug: venue.slug, name: venue.name })
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin venues] lookup error")
    }
  },
  { requests: 30, window: "1 m" }
)
