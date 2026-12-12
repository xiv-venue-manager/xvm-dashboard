import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { requireMyVenue } from "@/lib/api/venue-access"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"
import { getValidXvmApiToken, xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { generatePot, previewPot, type PotSplitBy } from "@/lib/api/xvm-api"

type RouteContext = { params: Promise<{ venueId: string; eventId: string }> }

function splitByOf(request: Request): PotSplitBy | null {
  const value = new URL(request.url).searchParams.get("split_by") ?? "equal"
  return value === "equal" || value === "hours" ? value : null
}

async function authorize(context: RouteContext | undefined) {
  if (!context?.params) {
    return { error: NextResponse.json({ error: "Invalid request" }, { status: 400 }) }
  }

  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  }

  const token = await getValidXvmApiToken(session.user.id)
  if (!token) {
    return { error: NextResponse.json({ error: "xvm-api link not established yet" }, { status: 503 }) }
  }

  const { venueId, eventId } = await context.params
  if (!/^\d+$/.test(eventId)) {
    return { error: NextResponse.json({ error: "Event not found" }, { status: 404 }) }
  }

  const lookup = await requireMyVenue(session.user.id, venueId, "[pot-payroll] /me/venues read error")
  if (!lookup.ok) return { error: lookup.response }

  return { userId: session.user.id, token, xvmApiVenueId: lookup.venue.id, eventId: Number(eventId) }
}

export const GET = withRateLimit<RouteContext>(
  async (request, context) => {
    const splitBy = splitByOf(request)
    if (!splitBy) return NextResponse.json({ error: "split_by must be equal or hours" }, { status: 400 })
    const auth = await authorize(context)
    if (auth.error) return auth.error

    try {
      return NextResponse.json({ preview: await previewPot(auth.token, auth.xvmApiVenueId, auth.eventId, splitBy) })
    } catch (err) {
      return xvmApiErrorResponse(err, auth.userId, "[pot-payroll] preview error")
    }
  },
  { requests: 30, window: "1 m" }
)

export const POST = withRateLimit<RouteContext>(
  async (request, context) => {
    const splitBy = splitByOf(request)
    if (!splitBy) return NextResponse.json({ error: "split_by must be equal or hours" }, { status: 400 })
    const auth = await authorize(context)
    if (auth.error) return auth.error

    try {
      return NextResponse.json(
        { distribution: await generatePot(auth.token, auth.xvmApiVenueId, auth.eventId, splitBy) },
        { status: 201 }
      )
    } catch (err) {
      return xvmApiErrorResponse(err, auth.userId, "[pot-payroll] generate error")
    }
  },
  { requests: 5, window: "1 m" }
)
