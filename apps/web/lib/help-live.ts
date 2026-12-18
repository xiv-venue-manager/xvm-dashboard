import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { fetchHelp } from "@/lib/help-reader"

const GIVE_UP_MS = 1500

async function anyEntries(): Promise<boolean> {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return false
  const response = await fetchHelp("entries?area=website")
  if (!response?.ok) return false
  const data = await response.json()
  return Array.isArray(data.entries) && data.entries.length > 0
}

export async function helpIsLive(): Promise<boolean> {
  const giveUp = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), GIVE_UP_MS).unref?.())
  return Promise.race([anyEntries().catch(() => false), giveUp])
}
