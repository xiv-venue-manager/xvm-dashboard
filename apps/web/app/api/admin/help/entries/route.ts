import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { requirePlatformAdmin } from "@/lib/admin-access"
import { xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { createHelpEntry, listHelpEntries } from "@/lib/api/xvm-api"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"

const AREAS = ["website", "plugin", "bot", "api"] as const
const AUDIENCES = ["owner", "manager", "staff", "public"] as const

const createSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80),
  title: z.string().trim().min(1).max(200),
  summary: z.string().trim().min(1).max(280),
  body: z.string().min(1).max(20000),
  area: z.enum(AREAS),
  audiences: z.array(z.enum(AUDIENCES)).min(1).max(AUDIENCES.length),
  topics: z.array(z.string().max(64)).max(20),
  published: z.boolean(),
})

// GET /api/admin/help/entries - Every entry, drafts included, in reader order
export const GET = withRateLimit(
  async () => {
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    try {
      return NextResponse.json(await listHelpEntries(gate.token))
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin help] list error")
    }
  },
  { requests: 60, window: "1 m" }
)

// POST /api/admin/help/entries - New entry. It lands after the placed ones until it is ordered
export const POST = withRateLimit(
  async (request: NextRequest) => {
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const parsed = createSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: "Validation error", details: parsed.error.issues }, { status: 400 })
    }
    try {
      return NextResponse.json(await createHelpEntry(gate.token, parsed.data), { status: 201 })
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin help] create error")
    }
  },
  { requests: 30, window: "1 m" }
)
