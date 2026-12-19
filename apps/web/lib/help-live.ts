import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { fetchHelp } from "@/lib/help-reader"

const GIVE_UP_MS = 1500
const CACHE_MS = 30_000

const answers = new Map<string, { live: boolean; until: number }>()

async function anyEntries(): Promise<boolean> {
  const session = await getServerSession(authOptions)
  const userId = session?.user?.id
  if (!userId) return false
  const now = Date.now()
  const cached = answers.get(userId)
  if (cached && cached.until > now) return cached.live
  const response = await fetchHelp("entries?area=website")
  if (!response?.ok) return false
  const data = await response.json()
  const live = Array.isArray(data.entries) && data.entries.length > 0
  for (const [id, answer] of answers) if (answer.until <= now) answers.delete(id)
  answers.set(userId, { live, until: now + CACHE_MS })
  return live
}

export async function helpIsLive(): Promise<boolean> {
  const giveUp = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), GIVE_UP_MS).unref?.())
  return Promise.race([anyEntries().catch(() => false), giveUp])
}
