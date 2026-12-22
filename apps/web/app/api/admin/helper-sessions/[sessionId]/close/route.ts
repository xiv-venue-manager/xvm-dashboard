import { NextRequest, NextResponse } from "next/server"
import { requirePlatformAdmin } from "@/lib/admin-access"
import { xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { closeHelperSession } from "@/lib/api/xvm-api"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"

type Context = { params: Promise<{ sessionId: string }> }

export const POST = withRateLimit<Context>(
  async (_request: NextRequest, context) => {
    if (!context?.params) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const { sessionId } = await context.params
    if (!/^\d+$/.test(sessionId)) return NextResponse.json({ error: "Not found" }, { status: 404 })
    try {
      return NextResponse.json(await closeHelperSession(gate.token, Number(sessionId)))
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin helper sessions] close error")
    }
  },
  { requests: 30, window: "1 m" }
)
