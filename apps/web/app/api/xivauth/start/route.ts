import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { guildIdFrom, signInUrl } from "@/lib/connect-discord"
import {
  FLOW_COOKIE,
  FLOW_COOKIE_MAX_AGE_SECONDS,
  buildAuthorizeUrl,
  createPkcePair,
  createState,
  siteUrl,
  xivauthConfig,
} from "@/lib/api/xivauth"

export async function GET(request: NextRequest) {
  const guild = guildIdFrom(request.nextUrl.searchParams.get("guild") ?? undefined)
  if (!guild) return NextResponse.redirect(new URL("/verify", siteUrl()))

  const session = await getServerSession(authOptions)
  if (!session?.user) return NextResponse.redirect(new URL(signInUrl(`/verify?guild=${guild}`), siteUrl()))

  const config = xivauthConfig()
  if (!config) return NextResponse.redirect(new URL(`/verify?guild=${guild}&xivauth=unavailable`, siteUrl()))

  const { verifier, challenge } = createPkcePair()
  const state = createState()
  const response = NextResponse.redirect(buildAuthorizeUrl(config, state, challenge))
  response.cookies.set(FLOW_COOKIE, JSON.stringify({ state, verifier, guild }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/xivauth",
    maxAge: FLOW_COOKIE_MAX_AGE_SECONDS,
  })
  return response
}
