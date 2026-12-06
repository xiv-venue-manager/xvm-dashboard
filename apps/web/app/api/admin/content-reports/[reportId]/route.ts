import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { z } from "zod"
import { authOptions } from "@/lib/auth"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"
import { getValidXvmApiToken, xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { decideContentReport } from "@/lib/api/xvm-api"

const decisionSchema = z.object({ decision: z.enum(["approve", "decline"]) })

// POST /api/admin/content-reports/[reportId] - Approve (image stays) or decline (image removed). Admin only, enforced by xvm-api's platform_admin scope
export const POST = withRateLimit<{ params: Promise<{ reportId: string }> }>(
  async (request: NextRequest, context) => {
    if (!context?.params) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { reportId } = await context.params
    if (!/^\d+$/.test(reportId)) return NextResponse.json({ error: "Not found" }, { status: 404 })

    const parsed = decisionSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: "Validation error", details: parsed.error.issues }, { status: 400 })
    }

    const token = await getValidXvmApiToken(session.user.id)
    if (!token) return NextResponse.json({ error: "xvm-api link not established yet" }, { status: 503 })

    try {
      return NextResponse.json(await decideContentReport(token, Number(reportId), parsed.data.decision))
    } catch (err) {
      return xvmApiErrorResponse(err, session.user.id, "[admin content reports] decision error")
    }
  },
  { requests: 30, window: "1 m" }
)
