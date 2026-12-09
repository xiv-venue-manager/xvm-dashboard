import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { requireMyVenueRole } from "@/lib/api/venue-access"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"
import { getValidXvmApiToken, xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { getMe, listMemberships, listServices } from "@/lib/api/xvm-api"
import { sellableServices } from "@/lib/sellable-services"
import { canManageVenue } from "@/lib/roles"

export const GET = withRateLimit<{ params: Promise<{ venueId: string }> }>(
  async (request, context) => {
    if (!context?.params) return NextResponse.json({ error: "Invalid request" }, { status: 400 })

    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { venueId } = await context.params
    const lookup = await requireMyVenueRole(session.user.id, venueId, "STAFF", "You don't have access to this venue", "[services/sellable] /me/venues read error")
    if (!lookup.ok) return lookup.response

    const token = await getValidXvmApiToken(session.user.id)
    if (!token) {
      return NextResponse.json({ error: "xvm-api link not established yet" }, { status: 503 })
    }

    try {
      const services = await listServices(token, lookup.venue.id)
      if (canManageVenue(lookup.venue.role)) return NextResponse.json(services)
      const [me, members] = await Promise.all([getMe(token), listMemberships(token, lookup.venue.id)])
      const own = members.find((member) => member.person.id === me.person?.id)
      return NextResponse.json(sellableServices(services, own?.position_ids ?? []))
    } catch (err) {
      return xvmApiErrorResponse(err, session.user.id, "[services/sellable] GET error")
    }
  },
  { requests: 60, window: "1 m" }
)
