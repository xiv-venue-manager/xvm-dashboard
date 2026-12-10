import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { requirePlatformAdmin } from "@/lib/admin-access"
import { xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { deleteHelpEntry, updateHelpEntry } from "@/lib/api/xvm-api"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const updateSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  summary: z.string().trim().min(1).max(280).optional(),
  body: z.string().min(1).max(20000).optional(),
  area: z.enum(["website", "plugin", "bot", "api"]).optional(),
  audiences: z.array(z.enum(["owner", "manager", "staff", "patron"])).min(1).max(4).optional(),
  topics: z.array(z.string().max(64)).max(20).optional(),
  published: z.boolean().optional(),
  position: z.number().int().min(0).max(1_000_000).optional(),
})

type Context = { params: Promise<{ slug: string }> }

// PATCH /api/admin/help/entries/[slug] - Edit an entry. The slug itself never changes
export const PATCH = withRateLimit<Context>(
  async (request: NextRequest, context) => {
    if (!context?.params) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const { slug } = await context.params
    if (!SLUG.test(slug)) return NextResponse.json({ error: "Not found" }, { status: 404 })
    const parsed = updateSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: "Validation error", details: parsed.error.issues }, { status: 400 })
    }
    try {
      return NextResponse.json(await updateHelpEntry(gate.token, slug, parsed.data))
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin help] update error")
    }
  },
  { requests: 60, window: "1 m" }
)

// DELETE /api/admin/help/entries/[slug] - Remove an entry and its edit history
export const DELETE = withRateLimit<Context>(
  async (_request: NextRequest, context) => {
    if (!context?.params) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const { slug } = await context.params
    if (!SLUG.test(slug)) return NextResponse.json({ error: "Not found" }, { status: 404 })
    try {
      await deleteHelpEntry(gate.token, slug)
      return new NextResponse(null, { status: 204 })
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin help] delete error")
    }
  },
  { requests: 30, window: "1 m" }
)
