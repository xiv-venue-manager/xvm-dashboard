const MENTION = /<#(\d{15,25})>/g

export interface ChannelRef {
  name: string
  url: string
}

export type MessagePart = { kind: "text"; text: string } | { kind: "channel"; id: string }

export function splitChannelMentions(message: string): MessagePart[] {
  const parts: MessagePart[] = []
  let last = 0
  for (const match of message.matchAll(MENTION)) {
    const start = match.index ?? 0
    if (start > last) parts.push({ kind: "text", text: message.slice(last, start) })
    parts.push({ kind: "channel", id: match[1] })
    last = start + match[0].length
  }
  if (last < message.length) parts.push({ kind: "text", text: message.slice(last) })
  return parts
}

export function channelMentionIds(messages: string[]): string[] {
  const ids = new Set<string>()
  for (const message of messages) {
    for (const match of message.matchAll(MENTION)) ids.add(match[1])
  }
  return [...ids]
}
