import { NextRequest, NextResponse } from "next/server"
import { requirePlatformAdmin } from "@/lib/admin-access"
import { xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { deleteHelpEntryVideo, setHelpEntryVideo } from "@/lib/api/xvm-api"
import { helpVideoProblem } from "@/lib/help-video"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"
import { MAX_UPLOAD_BYTES } from "@/lib/upload-limits"

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

type Context = { params: Promise<{ slug: string }> }

export const PUT = withRateLimit<Context>(
  async (request: NextRequest, context) => {
    if (!context?.params) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const { slug } = await context.params
    if (!SLUG.test(slug)) return NextResponse.json({ error: "Not found" }, { status: 404 })
    const form = await request.formData().catch(() => null)
    const file = form?.get("file")
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "The upload did not arrive. The video has to be an MP4 of 8 MB or less." }, { status: 400 })
    }
    const problem = helpVideoProblem(file)
    if (problem) return NextResponse.json({ error: problem }, { status: file.size > MAX_UPLOAD_BYTES ? 413 : 400 })
    try {
      return NextResponse.json(await setHelpEntryVideo(gate.token, slug, file))
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin help] video upload error")
    }
  },
  { requests: 10, window: "1 m" }
)

export const DELETE = withRateLimit<Context>(
  async (_request: NextRequest, context) => {
    if (!context?.params) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const { slug } = await context.params
    if (!SLUG.test(slug)) return NextResponse.json({ error: "Not found" }, { status: 404 })
    try {
      await deleteHelpEntryVideo(gate.token, slug)
      return new NextResponse(null, { status: 204 })
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin help] video remove error")
    }
  },
  { requests: 30, window: "1 m" }
)
