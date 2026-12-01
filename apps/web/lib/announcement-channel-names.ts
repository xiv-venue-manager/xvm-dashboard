import { getChannelInfo, getGuildChannels } from "@/lib/discord-rest"
import { channelMentionIds, type ChannelRef } from "@/lib/announcement-channels"

const FOUND_TTL_MS = 10 * 60 * 1000
const MISSED_TTL_MS = 60 * 1000

const cache = new Map<string, { expires: number; ref: ChannelRef | null }>()

export function resetChannelCache(): void {
  cache.clear()
}

export async function resolveChannelMentions(
  messages: string[],
  now: number = Date.now(),
): Promise<Record<string, ChannelRef>> {
  const ids = channelMentionIds(messages)
  const stale = ids.filter((id) => (cache.get(id)?.expires ?? 0) <= now)
  const guildNames = new Map<string, Promise<Map<string, string> | null>>()

  const namesIn = (guildId: string) => {
    let names = guildNames.get(guildId)
    if (!names) {
      names = getGuildChannels(guildId).then((result) =>
        result.ok ? new Map(result.data.map((channel) => [channel.id, channel.name])) : null,
      )
      guildNames.set(guildId, names)
    }
    return names
  }

  await Promise.all(
    stale.map(async (id) => {
      const info = await getChannelInfo(id)
      let ref: ChannelRef | null = null
      if (info.ok && info.data.guildId) {
        const name = (await namesIn(info.data.guildId))?.get(id)
        if (name) ref = { name, url: `https://discord.com/channels/${info.data.guildId}/${id}` }
      }
      cache.set(id, { expires: now + (ref ? FOUND_TTL_MS : MISSED_TTL_MS), ref })
    }),
  )

  return Object.fromEntries(
    ids.flatMap((id) => {
      const ref = cache.get(id)?.ref
      return ref ? [[id, ref] as const] : []
    }),
  )
}
