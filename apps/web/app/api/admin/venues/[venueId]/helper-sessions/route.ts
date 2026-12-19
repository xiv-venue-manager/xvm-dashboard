import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { requirePlatformAdmin } from "@/lib/admin-access"
import { isVenueRef } from "@/lib/admin-venues"
import { xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { openHelperSession } from "@/lib/api/xvm-api"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"

const bodySchema = z
  .object({ standing: z.enum(["view", "manager"]), reason: z.string().trim().min(1).max(500) })
  .strict()

type Context = { params: Promise<{ venueId: string }> }

export const POST = withRateLimit<Context>(
  async (request: NextRequest, context) => {
    if (!context?.params) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const { venueId } = await context.params
    if (!isVenueRef(venueId)) return NextResponse.json({ error: "Not found" }, { status: 404 })
    const parsed = bodySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: "Validation error", details: parsed.error.issues }, { status: 400 })
    }
    try {
      const opened = await openHelperSession(gate.token, venueId, parsed.data)
      return NextResponse.json(opened, { status: 201, headers: { "Cache-Control": "no-store" } })
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin helper sessions] open error")
    }
  },
  { requests: 10, window: "1 m" }
)
