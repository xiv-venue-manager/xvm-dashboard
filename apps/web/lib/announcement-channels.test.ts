import { describe, expect, it } from "vitest"
import { channelMentionIds, splitChannelMentions } from "@/lib/announcement-channels"

const WEB = "1569242969880395899"
const BOT = "1569242897704943676"
const PLUGIN = "1569242838527639592"

const HELP = [
  "🆘 Need help?",
  `• 🌐 Website and dashboard: ➡️ <#${WEB}> ⬅️`,
  `• 🤖 XVM Bot: ➡️ <#${BOT}> ⬅️`,
  `• 🔌 Plugin: ➡️ <#${PLUGIN}> ⬅️`,
].join("\n")

describe("splitChannelMentions", () => {
  it("returns one text part when there is no mention", () => {
    expect(splitChannelMentions("Nothing to link here")).toEqual([{ kind: "text", text: "Nothing to link here" }])
  })

  it("returns nothing for an empty message", () => {
    expect(splitChannelMentions("")).toEqual([])
  })

  it("splits text around a mention", () => {
    expect(splitChannelMentions(`Ask in <#${WEB}> first`)).toEqual([
      { kind: "text", text: "Ask in " },
      { kind: "channel", id: WEB },
      { kind: "text", text: " first" },
    ])
  })

  it("handles a mention at the start and at the end, and two in a row", () => {
    expect(splitChannelMentions(`<#${WEB}><#${BOT}>`)).toEqual([
      { kind: "channel", id: WEB },
      { kind: "channel", id: BOT },
    ])
  })

  it("keeps the emoji and arrows of the help lines intact", () => {
    const parts = splitChannelMentions(HELP.split("\n")[1])
    expect(parts).toEqual([
      { kind: "text", text: "• 🌐 Website and dashboard: ➡️ " },
      { kind: "channel", id: WEB },
      { kind: "text", text: " ⬅️" },
    ])
  })

  it("leaves a malformed or short mention as plain text", () => {
    expect(splitChannelMentions("<#abc> <#123> <@&1569242969880395899>")).toEqual([
      { kind: "text", text: "<#abc> <#123> <@&1569242969880395899>" },
    ])
  })
})

describe("channelMentionIds", () => {
  it("lists each channel once, in order, across messages", () => {
    expect(channelMentionIds([HELP, `again <#${BOT}> and <#${WEB}>`, "none"])).toEqual([WEB, BOT, PLUGIN])
  })

  it("is empty when no message mentions a channel", () => {
    expect(channelMentionIds(["a", "b"])).toEqual([])
  })
})
