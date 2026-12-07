"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSession } from "next-auth/react"
import { Flag } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { signInUrl } from "@/lib/connect-discord"

interface ReportImageButtonProps {
  venueId: string
  kind: "banner" | "logo" | "gallery"
  imageId?: number
  className?: string
}

const KIND_LABELS = { banner: "banner", logo: "logo", gallery: "image" } as const

export function ReportImageButton({ venueId, kind, imageId, className }: ReportImageButtonProps) {
  const { status } = useSession()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState("")
  const [sending, setSending] = useState(false)
  const label = KIND_LABELS[kind]

  if (status === "loading") return null
  if (status === "unauthenticated") {
    return (
      <Button asChild variant="ghost" size="sm" className={className}>
        <Link href={signInUrl(pathname)}>
          <Flag className="size-4" /> Sign in to report this {label}
        </Link>
      </Button>
    )
  }

  const send = async () => {
    setSending(true)
    try {
      const res = await fetch(`/api/venues/${encodeURIComponent(venueId)}/reports`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image_kind: kind, image_id: imageId ?? null, reason: reason.trim() }),
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string }
        toast.error(body.error ?? "Could not send the report. Please try again.")
        return
      }
      toast.success("Thanks. The image is hidden while an admin reviews it.")
      setOpen(false)
      setReason("")
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <Button type="button" variant="ghost" size="sm" className={className} onClick={() => setOpen(true)}>
        <Flag className="size-4" /> Report this {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Report this {label}</DialogTitle>
            <DialogDescription>
              Explicit images are not allowed on venue pages. The {label} is hidden for everyone, including the
              venue, until an admin decides to keep or remove it.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={4000}
            placeholder="What is wrong with it?"
            aria-label="Reason for the report"
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={send} disabled={sending || reason.trim().length === 0}>
              {sending ? "Sending..." : "Send report"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
