import { NextRequest, NextResponse } from "next/server"
import { requirePlatformAdmin } from "@/lib/admin-access"
import { xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { dismissHelpMiss } from "@/lib/api/xvm-api"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"

type Context = { params: Promise<{ id: string }> }

// DELETE /api/admin/help/search-misses/[id] - Removes an empty search from the list
export const DELETE = withRateLimit<Context>(
  async (_request: NextRequest, context) => {
    if (!context?.params) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const { id } = await context.params
    if (!/^\d{1,9}$/.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 })
    try {
      await dismissHelpMiss(gate.token, Number(id))
      return new NextResponse(null, { status: 204 })
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin help] dismiss search miss error")
    }
  },
  { requests: 60, window: "1 m" }
)
