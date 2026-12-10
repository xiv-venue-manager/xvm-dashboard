import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { requirePlatformAdmin } from "@/lib/admin-access"
import { xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { orderHelpEntries } from "@/lib/api/xvm-api"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"

const orderSchema = z.object({
  slugs: z.array(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80)).min(1).max(200),
})

// PUT /api/admin/help/order - Put the listed entries in that order. xvm-api numbers them 10, 20, 30
export const PUT = withRateLimit(
  async (request: NextRequest) => {
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const parsed = orderSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: "Validation error", details: parsed.error.issues }, { status: 400 })
    }
    try {
      return NextResponse.json(await orderHelpEntries(gate.token, parsed.data.slugs))
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin help] order error")
    }
  },
  { requests: 30, window: "1 m" }
)
