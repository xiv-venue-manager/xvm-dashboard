import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextRequest } from "next/server"

const m = vi.hoisted(() => ({
  getToken: vi.fn(),
}))

vi.mock("next-auth/jwt", () => ({ getToken: m.getToken }))

import { proxy } from "./proxy"
import { signInCallbackUrl } from "@/lib/callback-url"

const deepLink = "http://localhost:3000/admin/feedback?report=7"

beforeEach(() => {
  vi.clearAllMocks()
})

describe("proxy", () => {
  it("sends a signed-out request to sign-in with its path and query as the callbackUrl", async () => {
    m.getToken.mockResolvedValue(null)

    const res = await proxy(new NextRequest(deepLink))

    expect(res.status).toBe(307)
    const location = new URL(res.headers.get("location")!)
    expect(location.pathname).toBe("/auth/signin")
    expect(location.searchParams.get("callbackUrl")).toBe("/admin/feedback?report=7")
    expect(signInCallbackUrl(location.search, location.origin)).toBe("/admin/feedback?report=7")
  })

  it("lets a page load venue images that came from ffxivvenues.com", async () => {
    m.getToken.mockResolvedValue({ id: "user-1" })

    const res = await proxy(new NextRequest(deepLink))

    const imgSrc = res.headers.get("content-security-policy")!.split("; ").find((d) => d.startsWith("img-src"))!
    expect(imgSrc).toContain("https://images.ffxivvenues.com")
  })

  it("lets the landing page embed the Discord server widget", async () => {
    m.getToken.mockResolvedValue({ id: "user-1" })

    const res = await proxy(new NextRequest(deepLink))

    const frameSrc = res.headers.get("content-security-policy")!.split("; ").find((d) => d.startsWith("frame-src"))!
    expect(frameSrc).toBe("frame-src https://discord.com")
  })

  it("lets a page play videos from the media storage address", async () => {
    vi.stubEnv("MINIO_PUBLIC_URL", "https://media.example.com")
    m.getToken.mockResolvedValue({ id: "user-1" })

    const res = await proxy(new NextRequest(deepLink))

    const mediaSrc = res.headers.get("content-security-policy")!.split("; ").find((d) => d.startsWith("media-src"))!
    expect(mediaSrc).toBe("media-src 'self' https://media.example.com")
    vi.unstubAllEnvs()
  })

  it("allows only its own origin for video when no media storage address is set", async () => {
    vi.stubEnv("MINIO_PUBLIC_URL", "")
    m.getToken.mockResolvedValue({ id: "user-1" })

    const res = await proxy(new NextRequest(deepLink))

    const mediaSrc = res.headers.get("content-security-policy")!.split("; ").find((d) => d.startsWith("media-src"))!
    expect(mediaSrc).toBe("media-src 'self'")
    vi.unstubAllEnvs()
  })

  it("lets a signed-in request through", async () => {
    m.getToken.mockResolvedValue({ id: "user-1" })

    const res = await proxy(new NextRequest(deepLink))

    expect(res.headers.get("location")).toBeNull()
  })

  it("sends a request whose token is marked as pending deletion to sign-in, saying why", async () => {
    m.getToken.mockResolvedValue({ id: "user-1", deletionPending: true })

    const res = await proxy(new NextRequest(deepLink))

    expect(res.status).toBe(307)
    const location = new URL(res.headers.get("location")!)
    expect(location.pathname).toBe("/auth/signin")
    expect(location.searchParams.get("reason")).toBe("deletion")
    expect(location.searchParams.get("callbackUrl")).toBe("/admin/feedback?report=7")
  })

  it("gives a signed-out request no reason", async () => {
    m.getToken.mockResolvedValue(null)

    const res = await proxy(new NextRequest(deepLink))

    expect(new URL(res.headers.get("location")!).searchParams.has("reason")).toBe(false)
  })

  it("lets a marked token reach the sign-in page, so it cannot loop", async () => {
    m.getToken.mockResolvedValue({ id: "user-1", deletionPending: true })

    const res = await proxy(new NextRequest("http://localhost:3000/auth/signin"))

    expect(res.headers.get("location")).toBeNull()
  })

  it("lets a signed-out visitor read the privacy policy and the terms of use", async () => {
    m.getToken.mockResolvedValue(null)

    for (const path of ["/privacy", "/terms"]) {
      const res = await proxy(new NextRequest(`http://localhost:3000${path}`))
      expect(res.headers.get("location")).toBeNull()
    }
  })

  it("lets a signed-out visitor read the team page but not edit their card", async () => {
    m.getToken.mockResolvedValue(null)

    const page = await proxy(new NextRequest("http://localhost:3000/team"))
    expect(page.headers.get("location")).toBeNull()

    const edit = await proxy(new NextRequest("http://localhost:3000/team/edit"))
    expect(new URL(edit.headers.get("location")!).pathname).toBe("/auth/signin")
  })
})
