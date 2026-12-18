import { NextRequest, NextResponse } from "next/server"
import { fetchHelp } from "@/lib/help-reader"

const ALLOWED = [/^entries$/, /^entries\/[a-z0-9-]+$/, /^search$/]

export async function GET(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const target = (await params).path.join("/")
  if (!ALLOWED.some((rule) => rule.test(target))) return NextResponse.json({ error: "Not found" }, { status: 404 })
  const headers: Record<string, string> = {}
  const forwarded = req.headers.get("x-forwarded-for")
  if (forwarded) headers["x-forwarded-for"] = forwarded
  const upstream = await fetchHelp(`${target}${req.nextUrl.search}`, headers)
  if (!upstream) return NextResponse.json({ error: "Not found" }, { status: 404 })
  return new NextResponse(await upstream.text(), {
    status: upstream.status,
    headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" },
  })
}
