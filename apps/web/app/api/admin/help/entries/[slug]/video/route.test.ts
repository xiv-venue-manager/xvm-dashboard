import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"
import { MAX_UPLOAD_BYTES } from "@/lib/upload-limits"

const m = vi.hoisted(() => ({ gate: vi.fn(), set: vi.fn(), clear: vi.fn() }))

vi.mock("@/lib/admin-access", () => ({ requirePlatformAdmin: m.gate }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  setHelpEntryVideo: m.set,
  deleteHelpEntryVideo: m.clear,
}))

import { PUT, DELETE } from "./route"

const ctx = (slug: string) => ({ params: Promise.resolve({ slug }) })
const call = (handler: unknown, req: Request, slug = "pot-payroll-mode") =>
  (handler as (r: Request, c: unknown) => Promise<Response>)(req, ctx(slug))
const upload = (file?: File) => {
  const form = new FormData()
  if (file) form.append("file", file)
  return new Request("http://localhost/api", { method: "PUT", body: form })
}
const mp4 = (size: number) => new File([new Uint8Array(size)], "guide.mp4", { type: "video/mp4" })

beforeEach(() => {
  vi.clearAllMocks()
  m.gate.mockResolvedValue({ error: null, userId: "u1", token: "tok" })
})

describe("admin help video route", () => {
  it("returns the gate's response and calls nothing for a non-admin", async () => {
    m.gate.mockResolvedValue({ error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) })
    expect((await call(PUT, upload(mp4(10)))).status).toBe(403)
    expect((await call(DELETE, new Request("http://localhost/api", { method: "DELETE" }))).status).toBe(403)
    expect(m.set).not.toHaveBeenCalled()
    expect(m.clear).not.toHaveBeenCalled()
  })

  it("treats a malformed slug as not found", async () => {
    expect((await call(PUT, upload(mp4(10)), "Bad Slug")).status).toBe(404)
    expect(m.set).not.toHaveBeenCalled()
  })

  it("rejects a request with no file", async () => {
    expect((await call(PUT, upload())).status).toBe(400)
    expect(m.set).not.toHaveBeenCalled()
  })

  it("rejects a file that is not an MP4 without calling the API", async () => {
    const res = await call(PUT, upload(new File([new Uint8Array(10)], "a.webm", { type: "video/webm" })))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/MP4/)
    expect(m.set).not.toHaveBeenCalled()
  })

  it("rejects a file over the limit with 413 without calling the API", async () => {
    const res = await call(PUT, upload(mp4(MAX_UPLOAD_BYTES + 1)))
    expect(res.status).toBe(413)
    expect((await res.json()).error).toMatch(/limit is 8 MB/)
    expect(m.set).not.toHaveBeenCalled()
  })

  it("sends a valid MP4 to the API with the person's token", async () => {
    m.set.mockResolvedValue({ slug: "pot-payroll-mode", video_url: "https://media.example/help/1/a.mp4" })
    const res = await call(PUT, upload(mp4(MAX_UPLOAD_BYTES)))
    expect(res.status).toBe(200)
    expect((await res.json()).video_url).toBe("https://media.example/help/1/a.mp4")
    expect(m.set).toHaveBeenCalledWith("tok", "pot-payroll-mode", expect.any(File))
  })

  it("removes the video", async () => {
    m.clear.mockResolvedValue(undefined)
    expect((await call(DELETE, new Request("http://localhost/api", { method: "DELETE" }))).status).toBe(204)
    expect(m.clear).toHaveBeenCalledWith("tok", "pot-payroll-mode")
  })
})
