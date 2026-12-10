import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { getValidXvmApiToken } from "@/lib/api/xvm-api-store"

export async function helpReaderHeaders(): Promise<Record<string, string>> {
  try {
    const session = await getServerSession(authOptions)
    const token = session?.user?.id ? await getValidXvmApiToken(session.user.id) : null
    return token ? { authorization: `Bearer ${token}` } : {}
  } catch {
    return {}
  }
}
