import { beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({ getChannelInfo: vi.fn() }))
vi.mock("@/lib/discord-rest", () => m)

import { resetChannelCache, resolveChannelMentions } from "@/lib/announcement-channel-names"

const GUILD = "1509616350337962024"
const WEB = "1569242969880395899"
const BOT = "1569242897704943676"
const PLUGIN = "1569242838527639592"

const HELP = `➡️ <#${WEB}> ⬅️\n➡️ <#${BOT}> ⬅️\n➡️ <#${PLUGIN}> ⬅️`

const TEXT = 0
const FORUM = 15

function channels(byId: Record<string, { name: string | null; type?: number }>) {
  m.getChannelInfo.mockImplementation(async (id: string) => {
    const channel = byId[id]
    if (!channel) return { ok: false, status: 404 }
    return { ok: true, data: { guildId: GUILD, type: channel.type ?? TEXT, name: channel.name } }
  })
}

beforeEach(() => {
  resetChannelCache()
  m.getChannelInfo.mockReset()
})

describe("resolveChannelMentions", () => {
  it("names each channel and links it in its server", async () => {
    channels({
      [WEB]: { name: "🌐≽-web-support" },
      [BOT]: { name: "🤖≽-bot-support" },
      [PLUGIN]: { name: "💻≽-plugin-support" },
    })
    const refs = await resolveChannelMentions([HELP])
    expect(refs[WEB]).toEqual({ name: "🌐≽-web-support", url: `https://discord.com/channels/${GUILD}/${WEB}` })
    expect(refs[BOT].name).toBe("🤖≽-bot-support")
    expect(refs[PLUGIN].name).toBe("💻≽-plugin-support")
  })

  it("names a channel of any type, such as a forum", async () => {
    channels({ [WEB]: { name: "🌐≽-web-support", type: FORUM } })
    expect((await resolveChannelMentions([`<#${WEB}>`]))[WEB].name).toBe("🌐≽-web-support")
  })

  it("asks Discord once per channel, however often it is mentioned", async () => {
    channels({ [WEB]: { name: "web" } })
    await resolveChannelMentions([`<#${WEB}> and <#${WEB}>`, `again <#${WEB}>`])
    expect(m.getChannelInfo).toHaveBeenCalledTimes(1)
  })

  it("does not call Discord at all when nothing mentions a channel", async () => {
    expect(await resolveChannelMentions(["Plain announcement"])).toEqual({})
    expect(m.getChannelInfo).not.toHaveBeenCalled()
  })

  it("serves a repeat call from the cache", async () => {
    channels({ [WEB]: { name: "web" } })
    await resolveChannelMentions([`<#${WEB}>`], 1_000)
    await resolveChannelMentions([`<#${WEB}>`], 1_000 + 5 * 60_000)
    expect(m.getChannelInfo).toHaveBeenCalledTimes(1)
  })

  it("looks again once the cached name is ten minutes old", async () => {
    channels({ [WEB]: { name: "web" } })
    await resolveChannelMentions([`<#${WEB}>`], 1_000)
    channels({ [WEB]: { name: "web-help" } })
    const refs = await resolveChannelMentions([`<#${WEB}>`], 1_000 + 10 * 60_000 + 1)
    expect(refs[WEB].name).toBe("web-help")
  })

  it("leaves out a channel Discord cannot find, without throwing", async () => {
    channels({})
    expect(await resolveChannelMentions([`<#${WEB}>`])).toEqual({})
  })

  it("leaves out a channel that comes back without a name or a server", async () => {
    channels({ [WEB]: { name: null } })
    m.getChannelInfo.mockResolvedValueOnce({ ok: true, data: { guildId: null, type: TEXT, name: "dm" } })
    expect(await resolveChannelMentions([`<#${WEB}>`])).toEqual({})
  })

  it("does not hammer Discord for a channel that failed a moment ago", async () => {
    channels({})
    await resolveChannelMentions([`<#${WEB}>`], 1_000)
    await resolveChannelMentions([`<#${WEB}>`], 1_000 + 30_000)
    expect(m.getChannelInfo).toHaveBeenCalledTimes(1)
    await resolveChannelMentions([`<#${WEB}>`], 1_000 + 61_000)
    expect(m.getChannelInfo).toHaveBeenCalledTimes(2)
  })
})
