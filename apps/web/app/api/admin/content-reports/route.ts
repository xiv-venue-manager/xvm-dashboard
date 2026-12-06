import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"
import { getValidXvmApiToken, xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { listContentReports } from "@/lib/api/xvm-api"

// GET /api/admin/content-reports - Open image reports (admin only, enforced by xvm-api's platform_admin scope)
export const GET = withRateLimit(
  async () => {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const token = await getValidXvmApiToken(session.user.id)
    if (!token) return NextResponse.json({ error: "xvm-api link not established yet" }, { status: 503 })

    try {
      return NextResponse.json(await listContentReports(token))
    } catch (err) {
      return xvmApiErrorResponse(err, session.user.id, "[admin content reports] list error")
    }
  },
  { requests: 60, window: "1 m" }
)
