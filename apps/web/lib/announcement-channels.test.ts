import { describe, expect, it } from "vitest"
import { channelMentionIds, splitBold, splitChannelMentions } from "@/lib/announcement-channels"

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

describe("splitBold", () => {
  it("returns one plain part when nothing is bold", () => {
    expect(splitBold("Nothing bold here")).toEqual([{ kind: "plain", text: "Nothing bold here" }])
  })

  it("returns nothing for an empty string", () => {
    expect(splitBold("")).toEqual([])
  })

  it("splits a bold run out of a line", () => {
    expect(splitBold("a **b** c")).toEqual([
      { kind: "plain", text: "a " },
      { kind: "bold", text: "b" },
      { kind: "plain", text: " c" },
    ])
  })

  it("keeps the emoji of a heading inside the bold run", () => {
    expect(splitBold("**🌐 Website and dashboard**")).toEqual([{ kind: "bold", text: "🌐 Website and dashboard" }])
  })

  it("handles two bold runs on one line", () => {
    expect(splitBold("**one** and **two**")).toEqual([
      { kind: "bold", text: "one" },
      { kind: "plain", text: " and " },
      { kind: "bold", text: "two" },
    ])
  })

  it("leaves an unmatched or empty marker as plain text", () => {
    expect(splitBold("**open")).toEqual([{ kind: "plain", text: "**open" }])
    expect(splitBold("a ** b")).toEqual([{ kind: "plain", text: "a ** b" }])
    expect(splitBold("****")).toEqual([{ kind: "plain", text: "****" }])
  })

  it("does not bold across a line break", () => {
    expect(splitBold("**a\nb**")).toEqual([{ kind: "plain", text: "**a\nb**" }])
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
