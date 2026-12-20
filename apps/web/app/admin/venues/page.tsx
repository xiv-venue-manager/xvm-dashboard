"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"
import { Building2, Copy } from "lucide-react"
import { BackLink } from "@/components/back-link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { adminLoadErrorMessage } from "@/lib/admin-load-error"
import { isVenueRef, minutesLeft, removalConfirmed } from "@/lib/admin-venues"
import type { HelperSessionOpened, HelperSessionRow, HelperStanding } from "@/lib/api/xvm-api"

type Found = { id: string; slug: string; name: string }
type Sent = { ok: true; data: unknown } | { ok: false; error: string }

async function send(method: string, url: string, body?: unknown): Promise<Sent> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await res.text()
    let data: unknown = null
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      data = null
    }
    if (res.ok) return { ok: true, data }
    const message = data && typeof data === "object" && "error" in data ? (data as { error: unknown }).error : null
    return { ok: false, error: typeof message === "string" ? message : adminLoadErrorMessage(res.status) }
  } catch {
    return { ok: false, error: "Couldn't reach the server." }
  }
}

export default function AdminVenuesPage() {
  const { status } = useSession()
  const router = useRouter()
  const [ref, setRef] = useState("")
  const [found, setFound] = useState<Found | null>(null)
  const [standing, setStanding] = useState<HelperStanding>("view")
  const [sessionReason, setSessionReason] = useState("")
  const [suspendReason, setSuspendReason] = useState("")
  const [typed, setTyped] = useState("")
  const [credentialId, setCredentialId] = useState("")
  const [sessions, setSessions] = useState<HelperSessionRow[]>([])
  const [opened, setOpened] = useState<HelperSessionOpened | null>(null)
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  const typedId = ref.trim().startsWith("ven_") && isVenueRef(ref.trim()) ? ref.trim() : ""
  const targetId = found?.id ?? typedId

  useEffect(() => {
    if (status === "unauthenticated") router.push("/auth/signin")
  }, [status, router])

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [])

  const loadSessions = useCallback(async () => {
    const result = await send("GET", "/api/admin/helper-sessions")
    if (result.ok) setSessions(result.data as HelperSessionRow[])
    else setNotice({ tone: "error", text: result.error })
  }, [])

  useEffect(() => {
    if (status !== "authenticated") return
    void send("GET", "/api/admin/helper-sessions").then((result) => {
      if (result.ok) setSessions(result.data as HelperSessionRow[])
      else setNotice({ tone: "error", text: result.error })
    })
  }, [status])

  const run = async (action: () => Promise<Sent>, done: (data: unknown) => void, success: string) => {
    setBusy(true)
    setNotice(null)
    const result = await action()
    setBusy(false)
    if (!result.ok) return setNotice({ tone: "error", text: result.error })
    done(result.data)
    setNotice({ tone: "ok", text: success })
  }

  const latest = useRef("")

  const lookup = async () => {
    setFound(null)
    setNotice(null)
    const requested = ref.trim()
    const result = await send("GET", `/api/admin/venues/lookup?ref=${encodeURIComponent(requested)}`)
    if (requested !== latest.current) return
    if (result.ok) setFound(result.data as Found)
    else setNotice({ tone: "error", text: result.error })
  }

  const openSession = () =>
    run(
      () => send("POST", `/api/admin/venues/${targetId}/helper-sessions`, { standing, reason: sessionReason }),
      (data) => {
        setOpened(data as HelperSessionOpened)
        setSessionReason("")
        void loadSessions()
      },
      "Helper session opened. The venue's owners have been told."
    )

  const suspend = () =>
    run(
      () => send("PUT", `/api/admin/venues/${targetId}/suspension`, { reason: suspendReason }),
      () => setSuspendReason(""),
      "Venue suspended. Its owners have been told."
    )

  const lift = () =>
    run(() => send("DELETE", `/api/admin/venues/${targetId}/suspension`), () => {}, "Suspension lifted. Its owners have been told.")

  const remove = () =>
    run(
      () => send("DELETE", `/api/admin/venues/${targetId}`),
      () => {
        setTyped("")
        setFound(null)
        setRef("")
        void loadSessions()
      },
      "Venue removed."
    )

  const close = (id: number) => run(() => send("POST", `/api/admin/helper-sessions/${id}/close`), () => void loadSessions(), "Session ended.")

  const revoke = () =>
    run(
      () => send("POST", `/api/admin/credentials/${credentialId.trim()}/revoke`),
      () => setCredentialId(""),
      "Key revoked."
    )

  const copySecret = () => {
    if (opened) void navigator.clipboard.writeText(opened.secret)
  }

  return (
    <div className="page-inner max-w-3xl mx-auto space-y-8">
      <div>
        <BackLink to="Admin" href="/admin" />
        <h1 className="page-h1 flex items-center gap-2 mt-2">
          <Building2 className="h-6 w-6 text-[var(--xiv-blue)]" />
          Venues
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Act on a venue from outside, or open an hour-long helper session inside it. The venue&apos;s owners are told about each.
        </p>
      </div>

      {notice && (
        <p role="status" className={notice.tone === "ok" ? "text-sm text-[var(--xiv-blue)]" : "text-sm text-destructive"}>
          {notice.text}
        </p>
      )}

      {opened && (
        <section className="xiv-card rounded-xl p-5 space-y-2">
          <p className="font-semibold">Helper key for {opened.session.venue_id}</p>
          <p className="text-sm text-muted-foreground">This key will not be shown again. It works at this venue only, until the session ends.</p>
          <div className="flex gap-2">
            <Input readOnly value={opened.secret} className="font-mono text-xs" onFocus={(event) => event.target.select()} />
            <Button type="button" variant="outline" onClick={copySecret}>
              <Copy className="h-4 w-4" />
              Copy
            </Button>
          </div>
          <Button type="button" variant="ghost" onClick={() => setOpened(null)}>
            Done, I have it
          </Button>
        </section>
      )}

      <section className="xiv-card rounded-xl p-5 space-y-3">
        <Label htmlFor="venue-ref">Venue id or slug</Label>
        <div className="flex gap-2">
          <Input id="venue-ref" value={ref} onChange={(event) => { setRef(event.target.value); latest.current = event.target.value.trim(); setFound(null) }} placeholder="ven_... or velvet-chord" />
          <Button type="button" variant="outline" onClick={lookup} disabled={!isVenueRef(ref.trim())}>
            Find
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          {found
            ? `${found.name} (${found.id})`
            : targetId
              ? `Acting on ${targetId}. Not looked up, so this must be the exact id. Find only knows active venues.`
              : "Enter a venue id, or a slug and press Find."}
        </p>
      </section>

      <section className="xiv-card rounded-xl p-5 space-y-3">
        <p className="font-semibold">Open a helper session</p>
        <div className="flex gap-2">
          <Button type="button" variant={standing === "view" ? "default" : "outline"} onClick={() => setStanding("view")}>
            View only
          </Button>
          <Button type="button" variant={standing === "manager" ? "default" : "outline"} onClick={() => setStanding("manager")}>
            Manager
          </Button>
        </div>
        <Label htmlFor="session-reason">Reason</Label>
        <Textarea id="session-reason" value={sessionReason} maxLength={500} onChange={(event) => setSessionReason(event.target.value)} />
        <Button type="button" onClick={openSession} disabled={busy || !targetId || sessionReason.trim() === ""}>
          Open session
        </Button>
      </section>

      <section className="xiv-card rounded-xl p-5 space-y-3">
        <p className="font-semibold">Suspend or lift</p>
        <Label htmlFor="suspend-reason">Reason, shown to the owners</Label>
        <Textarea id="suspend-reason" value={suspendReason} maxLength={500} onChange={(event) => setSuspendReason(event.target.value)} />
        <div className="flex gap-2">
          <Button type="button" variant="destructive" onClick={suspend} disabled={busy || !targetId || suspendReason.trim() === ""}>
            Suspend
          </Button>
          <Button type="button" variant="outline" onClick={lift} disabled={busy || !targetId}>
            Lift suspension
          </Button>
        </div>
      </section>

      <section className="xiv-card rounded-xl p-5 space-y-3">
        <p className="font-semibold">Remove the venue</p>
        <p className="text-sm text-muted-foreground">Only a deactivated or suspended venue can be removed. This deletes it and everything under it, and cannot be undone.</p>
        <AlertDialog onOpenChange={(open) => !open && setTyped("")}>
          <AlertDialogTrigger asChild>
            <Button type="button" variant="destructive" disabled={busy || !targetId}>
              Remove venue
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remove {found?.name ?? targetId}?</AlertDialogTitle>
              <AlertDialogDescription>Type the venue id, {targetId}, to confirm.</AlertDialogDescription>
            </AlertDialogHeader>
            <Input value={typed} onChange={(event) => setTyped(event.target.value)} aria-label="Venue id" />
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction disabled={!removalConfirmed(typed, targetId)} onClick={remove}>
                Remove
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </section>

      <section className="xiv-card rounded-xl p-5 space-y-3">
        <p className="font-semibold">Live helper sessions</p>
        {sessions.length === 0 ? (
          <p className="text-sm text-muted-foreground">None open.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Venue</TableHead>
                <TableHead>Standing</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Left</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {sessions.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-mono text-xs">{row.venue_id}</TableCell>
                  <TableCell>{row.standing === "view" ? "View only" : "Manager"}</TableCell>
                  <TableCell>{row.reason}</TableCell>
                  <TableCell>{minutesLeft(row.ends_at, now)} min</TableCell>
                  <TableCell>
                    <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => close(row.id)}>
                      End
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section className="xiv-card rounded-xl p-5 space-y-3">
        <p className="font-semibold">Revoke a key</p>
        <Label htmlFor="credential-id">Key id</Label>
        <div className="flex gap-2">
          <Input id="credential-id" inputMode="numeric" value={credentialId} onChange={(event) => setCredentialId(event.target.value)} />
          <Button type="button" variant="destructive" onClick={revoke} disabled={busy || !/^\d+$/.test(credentialId.trim())}>
            Revoke
          </Button>
        </div>
      </section>
    </div>
  )
}
