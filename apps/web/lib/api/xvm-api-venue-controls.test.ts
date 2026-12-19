import { describe, it, expect, vi, beforeEach } from "vitest"

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv("XVM_API_BASE_URL", "http://xvm.test")
  vi.stubGlobal("fetch", vi.fn())
})

type Call = readonly [string, readonly unknown[], string, string, unknown]

const calls: Call[] = [
  ["openHelperSession", ["ven_1", { standing: "view", reason: "Look" }], "POST", "/admin/venues/ven_1/helper-sessions", { standing: "view", reason: "Look" }],
  ["listHelperSessions", [], "GET", "/admin/helper-sessions", undefined],
  ["closeHelperSession", [4], "POST", "/admin/helper-sessions/4/close", undefined],
  ["suspendVenue", ["ven_1", { reason: "Why" }], "PUT", "/admin/venues/ven_1/suspension", { reason: "Why" }],
  ["liftVenueSuspension", ["ven_1"], "DELETE", "/admin/venues/ven_1/suspension", undefined],
  ["removeVenue", ["ven_1"], "DELETE", "/admin/venues/ven_1", undefined],
  ["adminRevokeCredential", [9], "POST", "/admin/credentials/9/revoke", undefined],
]

describe("venue controls client", () => {
  it.each(calls)("%s sends the right request with the admin's token", async (name, args, method, path, body) => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    const mod = (await import("./xvm-api")) as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>
    await mod[name]("tok", ...args)
    const [url, init] = vi.mocked(fetch).mock.calls[0]
    const sent = init as RequestInit
    expect(url).toBe(`http://xvm.test${path}`)
    expect(sent.method ?? "GET").toBe(method)
    expect(sent.headers).toMatchObject({ Authorization: "Bearer tok" })
    expect(sent.body).toBe(body === undefined ? undefined : JSON.stringify(body))
  })

  it("throws an XvmApiError carrying the refusal when xvm-api answers 409", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ detail: "This venue is already suspended." }), { status: 409 }))
    const { suspendVenue, XvmApiError, xvmErrorMessage } = await import("./xvm-api")
    const err = await suspendVenue("tok", "ven_1", { reason: "Why" }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(XvmApiError)
    expect(xvmErrorMessage(err as InstanceType<typeof XvmApiError>)).toBe("This venue is already suspended.")
  })
})
