import { beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({ getChannelInfo: vi.fn(), getGuildChannels: vi.fn() }))
vi.mock("@/lib/discord-rest", () => m)

import { resetChannelCache, resolveChannelMentions } from "@/lib/announcement-channel-names"

const GUILD = "1509616350337962024"
const WEB = "1569242969880395899"
const BOT = "1569242897704943676"
const PLUGIN = "1569242838527639592"

const HELP = `➡️ <#${WEB}> ⬅️\n➡️ <#${BOT}> ⬅️\n➡️ <#${PLUGIN}> ⬅️`

function guildHas(channels: { id: string; name: string }[]) {
  m.getChannelInfo.mockResolvedValue({ ok: true, data: { guildId: GUILD, type: 0 } })
  m.getGuildChannels.mockResolvedValue({ ok: true, data: channels })
}

beforeEach(() => {
  resetChannelCache()
  m.getChannelInfo.mockReset()
  m.getGuildChannels.mockReset()
})

describe("resolveChannelMentions", () => {
  it("names each channel and links it in its server", async () => {
    guildHas([
      { id: WEB, name: "🌐≽-web-support" },
      { id: BOT, name: "🤖≽-bot-support" },
      { id: PLUGIN, name: "💻≽-plugin-support" },
    ])
    const refs = await resolveChannelMentions([HELP])
    expect(refs[WEB]).toEqual({ name: "🌐≽-web-support", url: `https://discord.com/channels/${GUILD}/${WEB}` })
    expect(refs[BOT].name).toBe("🤖≽-bot-support")
    expect(refs[PLUGIN].name).toBe("💻≽-plugin-support")
  })

  it("lists a server's channels once for all its channels", async () => {
    guildHas([
      { id: WEB, name: "web" },
      { id: BOT, name: "bot" },
      { id: PLUGIN, name: "plugin" },
    ])
    await resolveChannelMentions([HELP])
    expect(m.getGuildChannels).toHaveBeenCalledTimes(1)
  })

  it("does not call Discord at all when nothing mentions a channel", async () => {
    expect(await resolveChannelMentions(["Plain announcement"])).toEqual({})
    expect(m.getChannelInfo).not.toHaveBeenCalled()
    expect(m.getGuildChannels).not.toHaveBeenCalled()
  })

  it("serves a repeat call from the cache", async () => {
    guildHas([{ id: WEB, name: "web" }])
    await resolveChannelMentions([`<#${WEB}>`], 1_000)
    await resolveChannelMentions([`<#${WEB}>`], 1_000 + 5 * 60_000)
    expect(m.getChannelInfo).toHaveBeenCalledTimes(1)
  })

  it("looks again once the cached name is ten minutes old", async () => {
    guildHas([{ id: WEB, name: "web" }])
    await resolveChannelMentions([`<#${WEB}>`], 1_000)
    guildHas([{ id: WEB, name: "web-help" }])
    const refs = await resolveChannelMentions([`<#${WEB}>`], 1_000 + 10 * 60_000 + 1)
    expect(refs[WEB].name).toBe("web-help")
  })

  it("leaves out a channel Discord cannot find, without throwing", async () => {
    m.getChannelInfo.mockResolvedValue({ ok: false, status: 404 })
    expect(await resolveChannelMentions([`<#${WEB}>`])).toEqual({})
  })

  it("leaves out a channel missing from its server's list", async () => {
    guildHas([{ id: BOT, name: "bot" }])
    expect(await resolveChannelMentions([`<#${WEB}>`])).toEqual({})
  })

  it("does not hammer Discord for a channel that failed a moment ago", async () => {
    m.getChannelInfo.mockResolvedValue({ ok: false, status: 429 })
    await resolveChannelMentions([`<#${WEB}>`], 1_000)
    await resolveChannelMentions([`<#${WEB}>`], 1_000 + 30_000)
    expect(m.getChannelInfo).toHaveBeenCalledTimes(1)
    await resolveChannelMentions([`<#${WEB}>`], 1_000 + 61_000)
    expect(m.getChannelInfo).toHaveBeenCalledTimes(2)
  })
})
