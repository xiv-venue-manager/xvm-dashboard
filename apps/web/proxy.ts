import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { getToken } from "next-auth/jwt"
import { SESSION_COOKIE_NAME, SESSION_COOKIE_SECURE } from "@/lib/session-cookie"
import { DELETION_REASON } from "@/lib/sign-in-reason"

function buildCsp(nonce: string): string {
  const isDev = process.env.NODE_ENV === "development"
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    // No nonce here: nonces don't apply to inline style="" attributes, and
    // including one causes browsers to ignore 'unsafe-inline' per spec,
    // blocking every style={{...}} in the app (e.g. /stats progress bars).
    "style-src 'self' 'unsafe-inline'",
    // cdn.jsdelivr.net serves the Twemoji glyphs behind emoji-picker and emoji-glyph. Images
    // only - a Unicode emoji drawn from the OS font would be Segoe UI Emoji on Windows, which
    // lags Unicode far enough that newer emoji come out as empty boxes.
    `img-src 'self' data: blob: https://cdn.discordapp.com https://raw.githubusercontent.com https://cdn.partake.gg https://*.frogge.gg https://cdn.jsdelivr.net https://images.ffxivvenues.com${process.env.MINIO_PUBLIC_URL ? ` ${process.env.MINIO_PUBLIC_URL}` : ""}`,
    `media-src 'self'${process.env.MINIO_PUBLIC_URL ? ` ${process.env.MINIO_PUBLIC_URL}` : ""}`,
    "font-src 'self' data:",
    `connect-src 'self' https://discord.com https://api.github.com https://qstash.upstash.io https://errors.xivvenuemanager.com${process.env.MINIO_PUBLIC_URL ? ` ${process.env.MINIO_PUBLIC_URL}` : ""}`,
    "frame-src https://discord.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ")
}

const PUBLIC_PATHS = [
  "/privacy",
  "/terms",
  "/",
  "/auth/signin",
  "/auth/error",
  "/auth/signout-shoutcrafter",
  "/test",
  "/stats",
  "/team",
  "/discover",
  "/sitemap.xml",
  "/llms.txt",
]
const PUBLIC_PREFIXES = [
  "/.well-known/",
  "/guide/",
  "/invite/",
  "/venues/",
  "/following",
  "/discover/",
  "/api/invites/",
  "/api/shout-crafter/",
  "/api/feedback",
  "/api/stats",
  "/api/public/",
  "/api/help/",
  "/help/",
]

export async function proxy(req: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64")
  const csp = buildCsp(nonce)

  const path = req.nextUrl.pathname
  const isPublic = PUBLIC_PATHS.some((p) => path === p) || PUBLIC_PREFIXES.some((p) => path.startsWith(p))

  if (!isPublic) {
    const token = await getToken({
      req,
      secret: process.env.NEXTAUTH_SECRET,
      cookieName: SESSION_COOKIE_NAME,
      secureCookie: SESSION_COOKIE_SECURE,
    })
    const pending = token?.deletionPending
    if (!token || pending) {
      const signInUrl = new URL("/auth/signin", req.url)
      signInUrl.searchParams.set("callbackUrl", path + req.nextUrl.search)
      if (pending) signInUrl.searchParams.set("reason", DELETION_REASON)
      return NextResponse.redirect(signInUrl)
    }
  }

  const requestHeaders = new Headers(req.headers)
  requestHeaders.set("x-nonce", nonce)
  requestHeaders.set("Content-Security-Policy", csp)

  const response = NextResponse.next({ request: { headers: requestHeaders } })
  response.headers.set("Content-Security-Policy", csp)
  return response
}

export const config = {
  matcher: [
    "/((?!api/auth|api/cron|api/plugin|api/discord|api/bot|api/stats|api/homepage|api/diag|api/webhooks|api/venues/[^/]+/rooms(?:/|$)|_next/static|_next/image|favicon.ico|.*\\.png|.*\\.jpg|.*\\.svg|.*\\.webp).*)",
  ],
}
