import { NextResponse } from "next/server"
import { requirePlatformAdmin } from "@/lib/admin-access"
import { xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { listHelperSessions } from "@/lib/api/xvm-api"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"

export const GET = withRateLimit(
  async () => {
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    try {
      return NextResponse.json(await listHelperSessions(gate.token))
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin helper sessions] list error")
    }
  },
  { requests: 60, window: "1 m" }
)
