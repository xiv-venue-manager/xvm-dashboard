import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

const m = vi.hoisted(() => ({
  lookup: vi.fn(),
  token: vi.fn(),
  getVenue: vi.fn(),
  cached: vi.fn(),
  setCache: vi.fn(),
  channels: vi.fn(),
  channelInfo: vi.fn(),
  roles: vi.fn(),
  botPosition: vi.fn(),
}))

vi.mock("@/lib/api/venue-access", () => ({ requireMyVenue: m.lookup }))
vi.mock("@/lib/api/xvm-api-store", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/xvm-api-store")>("@/lib/api/xvm-api-store")
  return { ...actual, getValidXvmApiToken: m.token, invalidateXvmApiCredential: vi.fn() }
})
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  getVenue: m.getVenue,
}))

vi.mock("@/lib/redis-cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/redis-cache")>()),
  getCached: m.cached,
  setCache: m.setCache,
}))
vi.mock("@/lib/discord-rest", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/discord-rest")>()),
  getGuildChannels: m.channels,
  getChannelInfo: m.channelInfo,
  getGuildRoles: m.roles,
  getBotRolePosition: m.botPosition,
}))

import { requireVenueGuild, requireChannelInGuild, requireRoleInGuild, discordFailureResponse, wantsRefresh } from "./venue-guild"
import { XvmApiError } from "@/lib/api/xvm-api"

const GUILD = "1509616350337962024"
const CHANNEL = "1509616350337962099"
const OTHER_GUILD_CHANNEL = "1409616350337962011"
const ROLE = "1509616350337962101"
const ADMIN_ROLE = "1509616350337962102"
const THREAD = "1509616350337962055"
const FORUM = "1509616350337962066"
const links = (rows: Record<string, unknown>[]) => ({ external_links: rows })
const liveLink = (over: Record<string, unknown> = {}) => ({
  id: 7,
  provider: "DiscordGuild",
  external_id: GUILD,
  linked_at: "2026-09-01T00:00:00.000Z",
  unlinked_at: null,
  ...over,
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, "error").mockImplementation(() => {})
  m.lookup.mockResolvedValue({ ok: true, venue: { id: "xv-1", role: "STAFF" } })
  m.token.mockResolvedValue("tok")
  m.getVenue.mockResolvedValue(links([liveLink()]))
  m.cached.mockResolvedValue(null)
  m.channels.mockResolvedValue({ ok: true, data: [{ id: CHANNEL, name: "shifts" }] })
  m.channelInfo.mockResolvedValue({ ok: false, status: 404 })
  m.roles.mockResolvedValue({
    ok: true,
    data: [
      { id: ROLE, name: "Bartender", color: 0, permissions: "0", managed: false, position: 2 },
      { id: ADMIN_ROLE, name: "Admin", color: 0, permissions: "8", managed: false, position: 3 },
    ],
  })
  m.botPosition.mockResolvedValue(null)
})

describe("requireVenueGuild", () => {
  it("returns the linked guild for a member", async () => {
    const result = await requireVenueGuild("user-1", "vn_1")
    expect(result).toEqual({ ok: true, guildId: GUILD })
  })

  it("asks xvm-api about the venue the lookup resolved, not the id it was given", async () => {
    await requireVenueGuild("user-1", "some-slug")
    expect(m.lookup).toHaveBeenCalledWith("user-1", "some-slug", expect.any(String))
    expect(m.getVenue).toHaveBeenCalledWith("tok", "xv-1")
  })

  it("passes the gate's own refusal straight through, without asking xvm-api anything", async () => {
    const response = NextResponse.json({ error: "nope" }, { status: 403 })
    m.lookup.mockResolvedValue({ ok: false, response })
    const result = await requireVenueGuild("user-1", "vn_1")
    expect(result).toEqual({ ok: false, response })
    expect(m.getVenue).not.toHaveBeenCalled()
  })

  it("is 503 when the xvm-api credential has lapsed", async () => {
    m.token.mockResolvedValue(null)
    const result = await requireVenueGuild("user-1", "vn_1")
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.response.status).toBe(503)
  })

  it("is 409 not_linked when no Discord server is connected", async () => {
    m.getVenue.mockResolvedValue(links([]))
    const result = await requireVenueGuild("user-1", "vn_1")
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.response.status).toBe(409)
    expect((await result.response.json()).error).toBe("not_linked")
  })

  it("ignores a tombstoned link and another provider's link", async () => {
    m.getVenue.mockResolvedValue(
      links([
        liveLink({ external_id: "999", unlinked_at: "2026-10-01T00:00:00Z" }),
        { provider: "FFXIVVenues", external_id: "abc", unlinked_at: null },
      ])
    )
    const result = await requireVenueGuild("user-1", "vn_1")
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect((await result.response.json()).error).toBe("not_linked")
  })

  it("forwards an xvm-api failure rather than reporting no link", async () => {
    // "we could not ask" must not look like "nothing is connected", or the UI tells someone to
    // connect a server they already connected.
    m.getVenue.mockRejectedValue(new XvmApiError(500, "boom"))
    const result = await requireVenueGuild("user-1", "vn_1")
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.response.status).not.toBe(409)
  })
})

describe("discordFailureResponse", () => {
  it("reads a 404 as the bot being absent, which a person can act on", async () => {
    const response = discordFailureResponse(404)
    expect(response.status).toBe(409)
    expect((await response.json()).error).toBe("bot_absent")
  })

  it("reads anything else as transient", async () => {
    for (const status of [401, 403, 429, 500, undefined]) {
      expect(discordFailureResponse(status).status).toBe(502)
    }
  })
})

describe("wantsRefresh", () => {
  it("is on only for refresh=1", () => {
    expect(wantsRefresh(new Request("http://x/api?refresh=1"))).toBe(true)
    expect(wantsRefresh(new Request("http://x/api?refresh=0"))).toBe(false)
    expect(wantsRefresh(new Request("http://x/api?refresh=true"))).toBe(false)
    expect(wantsRefresh(new Request("http://x/api"))).toBe(false)
  })
})

describe("requireChannelInGuild", () => {
  const check = (channelId = CHANNEL) => requireChannelInGuild("user-1", "vn_1", channelId)

  it("accepts a channel in the cached list without asking Discord", async () => {
    m.cached.mockResolvedValue([{ id: CHANNEL, name: "shifts" }])
    expect(await check()).toEqual({ ok: true })
    expect(m.channels).not.toHaveBeenCalled()
  })

  it("asks Discord on a cache miss, and caches what it learns", async () => {
    expect(await check()).toEqual({ ok: true })
    expect(m.channels).toHaveBeenCalledWith(GUILD)
    expect(m.setCache).toHaveBeenCalledWith(`discord:${GUILD}:channels`, [{ id: CHANNEL, name: "shifts" }], expect.any(Number))
  })

  it("re-asks Discord when the cached list lacks the channel, so a channel made minutes ago is not refused", async () => {
    // The list is cached for five minutes. A rejection from stale data would tell somebody a real
    // channel is not in their server, so only a live answer may refuse.
    m.cached.mockResolvedValue([{ id: "1", name: "old" }])
    expect(await check()).toEqual({ ok: true })
    expect(m.channels).toHaveBeenCalledTimes(1)
  })

  it("refuses a channel that is not in this venue's server, on the live list", async () => {
    const result = await check(OTHER_GUILD_CHANNEL)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.response.status).toBe(400)
    expect(await result.response.json()).toMatchObject({ error: "channel_not_in_guild" })
  })

  it("accepts a thread in this venue's server, which the channel list never contains", async () => {
    m.channelInfo.mockResolvedValue({ ok: true, data: { guildId: GUILD, type: 11 } })
    expect(await check(THREAD)).toEqual({ ok: true })
    expect(m.channelInfo).toHaveBeenCalledWith(THREAD)
  })

  it("refuses a thread in another server", async () => {
    m.channelInfo.mockResolvedValue({ ok: true, data: { guildId: "999", type: 11 } })
    const result = await check(THREAD)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(await result.response.json()).toMatchObject({ error: "channel_not_in_guild" })
  })

  it("says so when a channel in this server is not one a message can be posted to", async () => {
    m.channelInfo.mockResolvedValue({ ok: true, data: { guildId: GUILD, type: 15 } })
    const result = await check(FORUM)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.response.status).toBe(400)
    expect(await result.response.json()).toMatchObject({ error: "channel_not_text" })
  })

  it("treats Discord being down on the channel lookup as transient, not as the channel being wrong", async () => {
    m.channelInfo.mockResolvedValue({ ok: false, status: 500 })
    const result = await check(THREAD)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.response.status).toBe(502)
  })

  it("does not look the channel up when the list already has it", async () => {
    m.cached.mockResolvedValue([{ id: CHANNEL, name: "shifts" }])
    await check()
    expect(m.channelInfo).not.toHaveBeenCalled()
  })

  it("refuses when the server cannot be established, rather than letting any id through", async () => {
    // Fail closed: with the id unchecked, the bot could be pointed at a channel in any server it has
    // joined.
    m.getVenue.mockResolvedValue(links([]))
    const result = await check()
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.response.status).toBe(409)
    expect(await result.response.json()).toMatchObject({ error: "not_linked" })
    expect(m.channels).not.toHaveBeenCalled()
  })

  it("reports the bot being absent as something a person can fix", async () => {
    m.channels.mockResolvedValue({ ok: false, status: 404 })
    const result = await check()
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.response.status).toBe(409)
    expect(await result.response.json()).toMatchObject({ error: "bot_absent" })
  })

  it("reports Discord being down as transient, not as the channel being wrong", async () => {
    m.channels.mockResolvedValue({ ok: false, status: 500 })
    const result = await check()
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.response.status).toBe(502)
  })
})

describe("requireRoleInGuild", () => {
  const check = (roleId = ROLE, current: string | null = null) => requireRoleInGuild("user-1", "vn_1", roleId, current)
  const refusal = async (result: Awaited<ReturnType<typeof check>>) => {
    if (result.ok) throw new Error("expected a refusal")
    return { status: result.response.status, body: await result.response.json() }
  }

  it("accepts a role in the cached list without asking Discord", async () => {
    m.cached.mockResolvedValue([{ id: ROLE, name: "Bartender", color: 0, permissions: "0", managed: false }])
    expect(await check()).toEqual({ ok: true })
    expect(m.roles).not.toHaveBeenCalled()
  })

  it("asks Discord on a cache miss, and caches what it learns", async () => {
    expect(await check()).toEqual({ ok: true })
    expect(m.roles).toHaveBeenCalledWith(GUILD)
    expect(m.setCache).toHaveBeenCalledWith(`discord:${GUILD}:roles`, expect.any(Array), expect.any(Number))
  })

  it("re-asks Discord when the cached list lacks the role, so a role made minutes ago is not refused", async () => {
    m.cached.mockResolvedValue([])
    expect(await check()).toEqual({ ok: true })
    expect(m.roles).toHaveBeenCalledOnce()
  })

  it("refuses a role that is not in this venue's server, on the live list", async () => {
    expect(await refusal(await check("1409616350337962011"))).toMatchObject({
      status: 400,
      body: { error: "role_not_in_guild" },
    })
  })

  it("refuses a role with Administrator, which the bot would hand to every holder", async () => {
    expect(await refusal(await check(ADMIN_ROLE))).toMatchObject({ status: 400, body: { error: "role_unsafe" } })
  })

  it("refuses @everyone, whose id is the server's", async () => {
    m.roles.mockResolvedValue({ ok: true, data: [{ id: GUILD, name: "@everyone", color: 0, permissions: "0", managed: false }] })
    expect(await refusal(await check(GUILD))).toMatchObject({ status: 400, body: { error: "role_unsafe" } })
  })

  it("refuses an elevated role only when asked to, naming the power", async () => {
    m.roles.mockResolvedValue({
      ok: true,
      data: [{ id: ROLE, name: "Mod", color: 0, permissions: "4", managed: false }],
    })
    expect(await check()).toEqual({ ok: true })
    const result = await requireRoleInGuild("user-1", "vn_1", ROLE, null, { elevated: true })
    expect(await refusal(result)).toEqual({
      status: 400,
      body: { error: "role_unsafe", message: "That role can't be the verified role: it has Ban Members." },
    })
  })

  it("accepts a plain role and an unchanged elevated role when elevated is asked for", async () => {
    m.roles.mockResolvedValue({
      ok: true,
      data: [
        { id: ROLE, name: "Plain", color: 0, permissions: "0", managed: false },
        { id: "1509616350337962103", name: "Mod", color: 0, permissions: "1099511627776", managed: false },
      ],
    })
    expect(await requireRoleInGuild("user-1", "vn_1", ROLE, null, { elevated: true })).toEqual({ ok: true })
    expect(
      await requireRoleInGuild("user-1", "vn_1", "1509616350337962103", "1509616350337962103", { elevated: true })
    ).toEqual({ ok: true })
  })

  it("accepts a role the bot only mentions even when it has Administrator, but still not one outside the server", async () => {
    expect(await requireRoleInGuild("user-1", "vn_1", ADMIN_ROLE, null, { mentionOnly: true })).toEqual({ ok: true })
    expect(
      await refusal(await requireRoleInGuild("user-1", "vn_1", "1409616350337962011", null, { mentionOnly: true }))
    ).toMatchObject({ status: 400, body: { error: "role_not_in_guild" } })
  })

  it("keeps an unsafe role the row already holds, so an unrelated edit is not refused", async () => {
    expect(await check(ADMIN_ROLE, ADMIN_ROLE)).toEqual({ ok: true })
  })

  it("still refuses a held role that has left the server", async () => {
    expect(await refusal(await check("1409616350337962011", "1409616350337962011"))).toMatchObject({
      body: { error: "role_not_in_guild" },
    })
  })

  it("treats Discord being down as transient, not as the role being wrong", async () => {
    m.roles.mockResolvedValue({ ok: false, status: 500 })
    expect(await refusal(await check())).toMatchObject({ status: 502 })
  })

  it("refuses when the server cannot be established, rather than letting any id through", async () => {
    m.getVenue.mockResolvedValue(links([]))
    expect(await refusal(await check())).toMatchObject({ status: 409, body: { error: "not_linked" } })
    expect(m.roles).not.toHaveBeenCalled()
  })

  describe("against the bot's own highest role", () => {
    const BOT_KEY = `discord:${GUILD}:bot-role-position`
    const cachedBotPosition = (value: number | null) =>
      m.cached.mockImplementation(async (key: string) => (key === BOT_KEY ? value : null))

    it("accepts a role below the bot's highest role", async () => {
      m.botPosition.mockResolvedValue(3)
      expect(await check()).toEqual({ ok: true })
    })

    it("refuses a role above the bot's highest role, and says what to do", async () => {
      m.botPosition.mockResolvedValue(1)
      const { status, body } = await refusal(await check())
      expect(status).toBe(400)
      expect(body).toMatchObject({ error: "role_unsafe" })
      expect(body.message).toMatch(/bot's highest role/)
    })

    it("refuses a role level with the bot's highest role, because Discord needs it strictly below", async () => {
      m.botPosition.mockResolvedValue(2)
      expect(await refusal(await check())).toMatchObject({ body: { error: "role_unsafe" } })
    })

    it("uses the cached bot position without asking Discord", async () => {
      cachedBotPosition(5)
      expect(await check()).toEqual({ ok: true })
      expect(m.botPosition).not.toHaveBeenCalled()
    })

    it("lets the role the row already holds through, however far above the bot it sits", async () => {
      m.botPosition.mockResolvedValue(1)
      expect(await check(ROLE, ROLE)).toEqual({ ok: true })
      expect(m.botPosition).not.toHaveBeenCalled()
    })

    it("does not refuse when Discord will not say where the bot sits", async () => {
      m.botPosition.mockResolvedValue(null)
      expect(await check()).toEqual({ ok: true })
    })

    const cachedRoles = [{ id: ROLE, name: "Bartender", color: 0, permissions: "0", managed: false, position: 2 }]
    const cachedBoth = (botPosition: number) =>
      m.cached.mockImplementation(async (key: string) => (key === BOT_KEY ? botPosition : cachedRoles))

    it("confirms a refusal against live data first, so moving the bot's role up is not held back by the cache", async () => {
      cachedBoth(1)
      m.botPosition.mockResolvedValue(9)
      expect(await check()).toEqual({ ok: true })
      expect(m.roles).toHaveBeenCalledOnce()
      expect(m.botPosition).toHaveBeenCalledOnce()
      expect(m.setCache).toHaveBeenCalledWith(BOT_KEY, 9, expect.any(Number))
    })

    it("does not read the role list twice when it was just read live", async () => {
      cachedBotPosition(1)
      m.botPosition.mockResolvedValue(9)
      expect(await check()).toEqual({ ok: true })
      expect(m.roles).toHaveBeenCalledOnce()
      expect(m.botPosition).toHaveBeenCalledOnce()
      expect(m.setCache).toHaveBeenCalledWith(BOT_KEY, 9, expect.any(Number))
    })

    it("still refuses when the live read agrees", async () => {
      cachedBoth(1)
      m.botPosition.mockResolvedValue(1)
      expect(await refusal(await check())).toMatchObject({ body: { error: "role_unsafe" } })
    })

    it("keeps the cached refusal if the live re-read fails", async () => {
      cachedBoth(1)
      m.roles.mockResolvedValue({ ok: false, status: 500 })
      expect(await refusal(await check())).toMatchObject({ body: { error: "role_unsafe" } })
    })
  })
})
