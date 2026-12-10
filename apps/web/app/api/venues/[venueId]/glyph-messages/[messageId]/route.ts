import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { z } from "zod"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"
import { getValidXvmApiToken, xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { requireMyVenue } from "@/lib/api/venue-access"
import { updateGlyphMessage, deleteGlyphMessage } from "@/lib/api/xvm-api"
import { glyphNameSchema, glyphTokensSchema } from "@/lib/api/glyph-message-input"

const updateSchema = z.object({
  name: glyphNameSchema.optional(),
  tokens: glyphTokensSchema.optional(),
})

function parseMessageId(messageId: string) {
  const id = Number(messageId)
  return Number.isInteger(id) ? id : null
}

export const PATCH = withRateLimit<{
  params: Promise<{ venueId: string; messageId: string }>
}>(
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

    const { venueId, messageId } = await context.params
    const id = parseMessageId(messageId)
    if (id === null) {
      return NextResponse.json({ error: "Invalid message id" }, { status: 400 })
    }

    const lookup = await requireMyVenue(session.user.id, venueId, "[glyph-messages/[messageId]] /me/venues read error")
    if (!lookup.ok) return lookup.response

    let data: Parameters<typeof updateGlyphMessage>[3]
    try {
      const parsed = updateSchema.parse(await request.json())
      data = {
        ...(parsed.name !== undefined && { name: parsed.name }),
        ...(parsed.tokens !== undefined && { tokens: parsed.tokens }),
      }
    } catch (err) {
      if (err instanceof z.ZodError) {
        return NextResponse.json({ error: "Invalid request", details: err.flatten() }, { status: 400 })
      }
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    try {
      const message = await updateGlyphMessage(token, lookup.venue.id, id, data)
      return NextResponse.json(message)
    } catch (err) {
      return xvmApiErrorResponse(err, session.user.id, "[glyph-messages/:id] PATCH error")
    }
  },
  { requests: 30, window: "1 m" }
)

export const DELETE = withRateLimit<{
  params: Promise<{ venueId: string; messageId: string }>
}>(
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

    const { venueId, messageId } = await context.params
    const id = parseMessageId(messageId)
    if (id === null) {
      return NextResponse.json({ error: "Invalid message id" }, { status: 400 })
    }

    const lookup = await requireMyVenue(session.user.id, venueId, "[glyph-messages/[messageId]] /me/venues read error")
    if (!lookup.ok) return lookup.response

    try {
      await deleteGlyphMessage(token, lookup.venue.id, id)
      return NextResponse.json({ success: true })
    } catch (err) {
      return xvmApiErrorResponse(err, session.user.id, "[glyph-messages/:id] DELETE error")
    }
  },
  { requests: 30, window: "1 m" }
)
