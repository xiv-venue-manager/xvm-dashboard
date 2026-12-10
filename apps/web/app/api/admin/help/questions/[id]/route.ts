import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { requirePlatformAdmin } from "@/lib/admin-access"
import { xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { dismissHelpQuestion, setHelpQuestionHandled } from "@/lib/api/xvm-api"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"

const handledSchema = z.object({ handled: z.boolean() })

// PATCH /api/admin/help/questions/[id] - Mark a question handled, or reopen it
export const PATCH = withRateLimit<{ params: Promise<{ id: string }> }>(
  async (request: NextRequest, context) => {
    if (!context?.params) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const { id } = await context.params
    if (!/^\d{1,9}$/.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 })
    const parsed = handledSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: "Validation error", details: parsed.error.issues }, { status: 400 })
    }
    try {
      return NextResponse.json(await setHelpQuestionHandled(gate.token, Number(id), parsed.data.handled))
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin help] handle question error")
    }
  },
  { requests: 60, window: "1 m" }
)

// DELETE /api/admin/help/questions/[id] - Remove a question, for example spam
export const DELETE = withRateLimit<{ params: Promise<{ id: string }> }>(
  async (_request: NextRequest, context) => {
    if (!context?.params) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const { id } = await context.params
    if (!/^\d{1,9}$/.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 })
    try {
      await dismissHelpQuestion(gate.token, Number(id))
      return new NextResponse(null, { status: 204 })
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin help] dismiss question error")
    }
  },
  { requests: 60, window: "1 m" }
)
