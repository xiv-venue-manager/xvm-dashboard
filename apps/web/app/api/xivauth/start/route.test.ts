import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextRequest } from "next/server"

const m = vi.hoisted(() => ({ session: vi.fn() }))

vi.mock("next-auth", () => ({ getServerSession: m.session }))
vi.mock("@/lib/auth", () => ({ authOptions: {} }))
vi.mock("@/lib/prisma", () => ({ prisma: {} }))

import { GET } from "./route"

const GUILD = "1509616350337962024"
const call = (guild: string | null = GUILD) =>
  GET(new NextRequest(`https://site.test/api/xivauth/start${guild === null ? "" : `?guild=${guild}`}`))

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("XIVAUTH_CLIENT_ID", "cid")
  vi.stubEnv("XIVAUTH_CLIENT_SECRET", "secret")
  vi.stubEnv("NEXTAUTH_URL", "https://site.test")
  m.session.mockResolvedValue({ user: { id: "user-1" } })
})

describe("GET /api/xivauth/start", () => {
  it("sends a visitor with no valid server to the verify page without a server", async () => {
    expect((await call(null)).headers.get("location")).toBe("https://site.test/verify")
    expect((await call("not-a-server")).headers.get("location")).toBe("https://site.test/verify")
  })

  it("sends a signed-out visitor to sign in and back to the verify page", async () => {
    m.session.mockResolvedValue(null)
    const res = await call()
    expect(res.status).toBe(307)
    expect(res.headers.get("location")).toBe(
      `https://site.test/auth/signin?callbackUrl=${encodeURIComponent(`/verify?guild=${GUILD}`)}`
    )
  })

  it("goes back to the verify page when verification is not set up", async () => {
    vi.stubEnv("XIVAUTH_CLIENT_ID", "")
    expect((await call()).headers.get("location")).toBe(`https://site.test/verify?guild=${GUILD}&xivauth=unavailable`)
  })

  it("redirects to XIV Auth with state and a challenge, keeping the verifier only in an httpOnly cookie", async () => {
    const res = await call()
    const location = new URL(res.headers.get("location")!)
    expect(location.origin + location.pathname).toBe("https://xivauth.net/oauth/authorize")
    const state = location.searchParams.get("state")!
    expect(state.length).toBeGreaterThan(10)
    expect(location.searchParams.get("code_challenge_method")).toBe("S256")
    expect(location.searchParams.get("scope")).toBe("character:all")

    const flow = JSON.parse(res.cookies.get("xivauth_flow")!.value) as { state: string; verifier: string; guild: string }
    expect(flow.state).toBe(state)
    expect(flow.guild).toBe(GUILD)
    expect(location.search).not.toContain(flow.verifier)
    const header = res.headers.get("set-cookie")!
    expect(header).toContain("HttpOnly")
    expect(header).toContain("Max-Age=600")
    expect(header).toContain("Path=/api/xivauth")
  })
})
