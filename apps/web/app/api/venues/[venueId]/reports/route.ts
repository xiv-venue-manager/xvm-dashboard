import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { z } from "zod"
import { authOptions } from "@/lib/auth"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"
import { getValidXvmApiToken, xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { reportVenueImage } from "@/lib/api/xvm-api"

const reportSchema = z.object({
  image_kind: z.enum(["banner", "logo", "gallery"]),
  image_id: z.number().int().positive().nullable().optional(),
  reason: z.string().trim().min(1).max(4000),
})

// POST /api/venues/[venueId]/reports - Report a venue's public image (any signed-in person)
export const POST = withRateLimit<{ params: Promise<{ venueId: string }> }>(
  async (request: NextRequest, context) => {
    if (!context?.params) return NextResponse.json({ error: "Invalid request" }, { status: 400 })

    const session = await getServerSession(authOptions)
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    const token = await getValidXvmApiToken(session.user.id)
    if (!token) return NextResponse.json({ error: "xvm-api link not established yet" }, { status: 503 })

    const parsed = reportSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: "Validation error", details: parsed.error.issues }, { status: 400 })
    }

    const { venueId } = await context.params
    try {
      await reportVenueImage(token, venueId, parsed.data)
      return NextResponse.json({ ok: true }, { status: 201 })
    } catch (err) {
      return xvmApiErrorResponse(err, session.user.id, "[venue image report] error")
    }
  },
  { requests: 5, window: "1 m" }
)
