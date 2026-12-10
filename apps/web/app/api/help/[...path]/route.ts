import { NextRequest, NextResponse } from "next/server"
import { helpReaderHeaders } from "@/lib/help-reader"

const ALLOWED = [/^entries$/, /^entries\/[a-z0-9-]+$/, /^search$/, /^questions$/]

function baseUrl() {
  return process.env.XVM_HELP_API_URL ?? process.env.XVM_API_BASE_URL
}

async function forward(req: NextRequest, path: string[]) {
  const target = path.join("/")
  const base = baseUrl()
  if (!base || !ALLOWED.some((rule) => rule.test(target))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }
  const headers: Record<string, string> = await helpReaderHeaders()
  const forwarded = req.headers.get("x-forwarded-for")
  if (forwarded) headers["x-forwarded-for"] = forwarded
  const body = req.method === "POST" ? await req.text() : undefined
  if (body !== undefined) headers["content-type"] = "application/json"
  const upstream = await fetch(`${base.replace(/\/$/, "")}/help/${target}${req.nextUrl.search}`, {
    method: req.method,
    headers,
    body,
    cache: "no-store",
  })
  return new NextResponse(upstream.status === 201 ? null : await upstream.text(), {
    status: upstream.status,
    headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" },
  })
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return forward(req, (await params).path)
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return forward(req, (await params).path)
}
