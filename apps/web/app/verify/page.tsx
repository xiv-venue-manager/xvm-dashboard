import type { Metadata } from "next"
import type { ReactNode } from "react"
import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { authOptions } from "@/lib/auth"
import { getVenueByGuildAsDashboard, type VenueRow } from "@/lib/api/xvm-api"
import { describeXivAuthResult } from "@/lib/api/xivauth-result"
import { guildIdFrom, signInUrl } from "@/lib/connect-discord"

export const metadata: Metadata = {
  title: "Verify with XIV Auth",
  description: "Prove which characters you own with XIV Auth.",
}

function Shell({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return (
    <div className="container flex min-h-screen items-center justify-center">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
        {children && <CardContent className="space-y-4">{children}</CardContent>}
      </Card>
    </div>
  )
}

export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const guildId = guildIdFrom(params.guild)
  if (!guildId) {
    return <Shell title="This link is not right" description="Open the Verify button in your Discord server again." />
  }

  const session = await getServerSession(authOptions)
  if (!session?.user) redirect(signInUrl(`/verify?guild=${guildId}`))

  let venue: VenueRow | null
  try {
    venue = await getVenueByGuildAsDashboard(guildId)
  } catch (err) {
    console.error("[verify] venue read error:", err)
    return <Shell title="Verification is not available" description="Please try again in a few minutes." />
  }
  if (!venue) {
    return <Shell title="This server is not connected" description="Its venue has not linked this Discord server yet." />
  }

  const notice = describeXivAuthResult(
    new URLSearchParams(
      Object.entries(params).flatMap(([key, value]) => (typeof value === "string" ? [[key, value]] : []))
    ).toString()
  )

  return (
    <Shell
      title={`Verify for ${venue.name}`}
      description="Prove you own your characters. You choose which ones to share on XIV Auth, and a verified character cannot be taken by anyone else."
    >
      {notice && (
        <Alert
          variant={notice.tone === "error" ? "destructive" : "default"}
          className={notice.tone === "success" ? "border-emerald-500/40 bg-emerald-500/10" : undefined}
        >
          <AlertDescription className={notice.tone === "success" ? "text-emerald-300" : undefined}>
            {notice.message}
          </AlertDescription>
        </Alert>
      )}
      <Button asChild className="w-full" size="lg">
        <a href={`/api/xivauth/start?guild=${guildId}`}>Verify with XIV Auth</a>
      </Button>
    </Shell>
  )
}
