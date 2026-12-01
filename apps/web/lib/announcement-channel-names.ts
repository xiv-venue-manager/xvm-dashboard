import { getChannelInfo } from "@/lib/discord-rest"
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

  await Promise.all(
    stale.map(async (id) => {
      const info = await getChannelInfo(id)
      const ref: ChannelRef | null =
        info.ok && info.data.guildId && info.data.name
          ? { name: info.data.name, url: `https://discord.com/channels/${info.data.guildId}/${id}` }
          : null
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
