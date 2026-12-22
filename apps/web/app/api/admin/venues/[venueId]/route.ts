import { NextRequest, NextResponse } from "next/server"
import { requirePlatformAdmin } from "@/lib/admin-access"
import { isVenueRef } from "@/lib/admin-venues"
import { xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { removeVenue } from "@/lib/api/xvm-api"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"

type Context = { params: Promise<{ venueId: string }> }

export const DELETE = withRateLimit<Context>(
  async (_request: NextRequest, context) => {
    if (!context?.params) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const { venueId } = await context.params
    if (!isVenueRef(venueId)) return NextResponse.json({ error: "Not found" }, { status: 404 })
    try {
      await removeVenue(gate.token, venueId)
      return new NextResponse(null, { status: 204 })
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin venues] remove error")
    }
  },
  { requests: 5, window: "1 m" }
)
