import { headers as requestHeaders } from "next/headers"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { getValidXvmApiToken } from "@/lib/api/xvm-api-store"

async function helpReaderHeaders(): Promise<Record<string, string>> {
  try {
    const session = await getServerSession(authOptions)
    const token = session?.user?.id ? await getValidXvmApiToken(session.user.id) : null
    return token ? { authorization: `Bearer ${token}` } : {}
  } catch {
    return {}
  }
}

async function visitorAddress(): Promise<Record<string, string>> {
  try {
    const forwarded = (await requestHeaders()).get("x-forwarded-for")
    return forwarded ? { "x-forwarded-for": forwarded } : {}
  } catch {
    return {}
  }
}

export async function fetchHelp(path: string, extra: Record<string, string> = {}): Promise<Response | null> {
  const base = process.env.XVM_API_BASE_URL
  if (!base) return null
  const root = base.replace(/\/$/, "")
  const headers = { ...(await visitorAddress()), ...extra }
  const reader = await helpReaderHeaders()
  if (reader.authorization) {
    const response = await fetch(`${root}/help/${path}`, { headers: { ...headers, ...reader }, cache: "no-store" })
    if (response.status !== 401) return response
  }
  return fetch(`${root}/public/help/${path}`, { headers, cache: "no-store" })
}
