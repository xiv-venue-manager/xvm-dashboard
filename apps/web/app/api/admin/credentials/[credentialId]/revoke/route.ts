import { NextRequest, NextResponse } from "next/server"
import { requirePlatformAdmin } from "@/lib/admin-access"
import { xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { adminRevokeCredential } from "@/lib/api/xvm-api"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"

type Context = { params: Promise<{ credentialId: string }> }

export const POST = withRateLimit<Context>(
  async (_request: NextRequest, context) => {
    if (!context?.params) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const { credentialId } = await context.params
    if (!/^\d+$/.test(credentialId)) return NextResponse.json({ error: "Not found" }, { status: 404 })
    try {
      return NextResponse.json(await adminRevokeCredential(gate.token, Number(credentialId)))
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin credentials] revoke error")
    }
  },
  { requests: 10, window: "1 m" }
)
