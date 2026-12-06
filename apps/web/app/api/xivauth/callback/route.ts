import { timingSafeEqual } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { getValidXvmApiPersonId } from "@/lib/api/xvm-api-store"
import { getVenueByGuildAsDashboard, recordXivAuthProof, XvmApiError } from "@/lib/api/xvm-api"
import { guildIdFrom, signInUrl } from "@/lib/connect-discord"
import {
  FLOW_COOKIE,
  exchangeCode,
  fetchSharedCharacters,
  siteUrl,
  toProofCharacters,
  xivauthConfig,
} from "@/lib/api/xivauth"

function readFlow(request: NextRequest): { state: string; verifier: string; guild: string } | null {
  const raw = request.cookies.get(FLOW_COOKIE)?.value
  if (!raw) return null
  try {
    const flow = JSON.parse(raw) as { state?: unknown; verifier?: unknown; guild?: unknown }
    const guild = guildIdFrom(typeof flow.guild === "string" ? flow.guild : undefined)
    if (typeof flow.state !== "string" || typeof flow.verifier !== "string" || !guild) return null
    return { state: flow.state, verifier: flow.verifier, guild }
  } catch {
    return null
  }
}

function sameState(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

function redirectClearingFlow(url: URL): NextResponse {
  const response = NextResponse.redirect(url)
  response.cookies.set(FLOW_COOKIE, "", { httpOnly: true, path: "/api/xivauth", maxAge: 0 })
  return response
}

function finish(guild: string | null, params: Record<string, string>): NextResponse {
  const url = new URL("/verify", siteUrl())
  if (guild) url.searchParams.set("guild", guild)
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value)
  return redirectClearingFlow(url)
}

export async function GET(request: NextRequest) {
  const flow = readFlow(request)
  const guild = flow?.guild ?? null

  const session = await getServerSession(authOptions)
  if (!session?.user) return redirectClearingFlow(new URL(signInUrl(guild ? `/verify?guild=${guild}` : "/verify"), siteUrl()))

  const config = xivauthConfig()
  if (!config) return finish(guild, { xivauth: "unavailable" })

  const query = request.nextUrl.searchParams
  if (query.get("error")) return finish(guild, { xivauth: "denied" })

  const code = query.get("code")
  const state = query.get("state")
  if (!flow || !code || !state || !sameState(flow.state, state)) return finish(guild, { xivauth: "state" })

  try {
    const venue = await getVenueByGuildAsDashboard(flow.guild)
    if (!venue) return finish(guild, { xivauth: "venue" })

    const accessToken = await exchangeCode(config, code, flow.verifier)
    const characters = toProofCharacters(await fetchSharedCharacters(accessToken))
    if (characters.length === 0) return finish(guild, { xivauth: "none" })

    const personId = await getValidXvmApiPersonId(session.user.id)
    if (personId === null) return finish(guild, { xivauth: "error" })

    const outcomes = await recordXivAuthProof(venue.id, personId, characters)
    const count = (...kinds: string[]) => String(outcomes.filter((o) => kinds.includes(o.outcome)).length)
    return finish(guild, {
      xivauth: "done",
      verified: count("created", "verified"),
      transferred: count("transferred"),
      conflicts: count("conflict"),
    })
  } catch (err) {
    if (err instanceof XvmApiError && err.status === 409) return finish(guild, { xivauth: "venue" })
    if (err instanceof XvmApiError && err.status === 429) return finish(guild, { xivauth: "busy" })
    console.error("[xivauth callback] failed:", err)
    return finish(guild, { xivauth: "error" })
  }
}
