import { NextResponse } from "next/server"
import { requirePlatformAdmin } from "@/lib/admin-access"
import { xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { listHelpMisses } from "@/lib/api/xvm-api"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"

// GET /api/admin/help/search-misses - Searches that found nothing, newest first
export const GET = withRateLimit(
  async () => {
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    try {
      return NextResponse.json(await listHelpMisses(gate.token))
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin help] search misses error")
    }
  },
  { requests: 60, window: "1 m" }
)
