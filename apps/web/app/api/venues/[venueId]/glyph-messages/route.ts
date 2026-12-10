import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { z } from "zod"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"
import { getValidXvmApiToken, xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { requireMyVenue } from "@/lib/api/venue-access"
import { listGlyphMessages, createGlyphMessage } from "@/lib/api/xvm-api"
import { glyphNameSchema, glyphTokensSchema } from "@/lib/api/glyph-message-input"

const createSchema = z.object({
  name: glyphNameSchema,
  tokens: glyphTokensSchema.optional(),
})

export const GET = withRateLimit<{ params: Promise<{ venueId: string }> }>(
  async (request, context) => {
    if (!context?.params) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const token = await getValidXvmApiToken(session.user.id)
    if (!token) {
      return NextResponse.json({ error: "xvm-api link not established yet" }, { status: 503 })
    }

    const { venueId } = await context.params

    const lookup = await requireMyVenue(session.user.id, venueId, "[glyph-messages] /me/venues read error")
    if (!lookup.ok) return lookup.response

    try {
      const messages = await listGlyphMessages(token, lookup.venue.id)
      return NextResponse.json(messages)
    } catch (err) {
      return xvmApiErrorResponse(err, session.user.id, "[glyph-messages] GET error")
    }
  },
  { requests: 30, window: "1 m" }
)

export const POST = withRateLimit<{ params: Promise<{ venueId: string }> }>(
  async (request, context) => {
    if (!context?.params) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const token = await getValidXvmApiToken(session.user.id)
    if (!token) {
      return NextResponse.json({ error: "xvm-api link not established yet" }, { status: 503 })
    }

    const { venueId } = await context.params

    const lookup = await requireMyVenue(session.user.id, venueId, "[glyph-messages] /me/venues read error")
    if (!lookup.ok) return lookup.response

    let input: z.infer<typeof createSchema>
    try {
      input = createSchema.parse(await request.json())
    } catch (err) {
      if (err instanceof z.ZodError) {
        return NextResponse.json({ error: "Invalid request", details: err.flatten() }, { status: 400 })
      }
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    try {
      const message = await createGlyphMessage(token, lookup.venue.id, {
        name: input.name,
        ...(input.tokens !== undefined && { tokens: input.tokens }),
      })
      return NextResponse.json(message)
    } catch (err) {
      return xvmApiErrorResponse(err, session.user.id, "[glyph-messages] POST error")
    }
  },
  { requests: 30, window: "1 m" }
)
