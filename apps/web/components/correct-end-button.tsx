"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { localTimeInput } from "@/lib/local-day"
import { endAfterStart, formatWorked } from "@/lib/shift-end"

interface CorrectEndButtonProps {
  venueSlug: string
  shiftId: number
  staffName: string
  actualStart: string
  actualEnd: string
  timeZone: string
}

export function CorrectEndButton({ venueSlug, shiftId, staffName, actualStart, actualEnd, timeZone }: CorrectEndButtonProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [time, setTime] = useState("")
  const [note, setNote] = useState("")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  const newEnd = endAfterStart(actualStart, time, timeZone)

  function handleOpenChange(next: boolean) {
    setOpen(next)
    if (next) {
      setTime(localTimeInput(actualEnd, timeZone))
      setNote("")
      setError("")
    }
  }

  async function handleSave() {
    if (!newEnd) {
      setError("Enter the end time as hours and minutes.")
      return
    }
    setSaving(true)
    setError("")
    try {
      const trimmed = note.trim()
      const res = await fetch(`/api/venues/${venueSlug}/shifts/${shiftId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "correct-end",
          endedAt: newEnd.toISOString(),
          ...(trimmed ? { note: trimmed } : {}),
        }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        setError(body.error || `Failed (${res.status})`)
        return
      }
      setOpen(false)
      router.refresh()
    } catch {
      setError("Network error.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Edit end time for ${staffName}`}
          title={`Edit end time for ${staffName}`}
        >
          <Pencil className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Edit end time</DialogTitle>
          <DialogDescription>
            When {staffName} actually finished. Times are in your time zone ({timeZone}).
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`end-time-${shiftId}`}>End time</Label>
            <Input id={`end-time-${shiftId}`} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            {newEnd && (
              <p className="text-xs text-muted-foreground">
                Worked {formatWorked(actualStart, newEnd.toISOString())}, was {formatWorked(actualStart, actualEnd)}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`end-note-${shiftId}`}>Note (optional)</Label>
            <Input
              id={`end-note-${shiftId}`}
              value={note}
              maxLength={150}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Why the time changed"
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving || !newEnd}>
            {saving ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
