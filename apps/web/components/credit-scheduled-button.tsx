"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Check } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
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

interface CreditScheduledButtonProps {
  venueSlug: string
  shiftId: number
  staffName: string
  timeLabel: string
}

export function CreditScheduledButton({ venueSlug, shiftId, staffName, timeLabel }: CreditScheduledButtonProps) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function handleClick() {
    setLoading(true)
    try {
      const res = await fetch(`/api/venues/${venueSlug}/shifts/${shiftId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "credit-scheduled" }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        toast.error(body.error || `Failed (${res.status})`)
        return
      }
      router.refresh()
    } catch {
      toast.error("Network error.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="text-emerald-500 hover:text-emerald-400"
          disabled={loading}
          aria-label={`Credit ${staffName} as scheduled`}
          title={`Credit ${staffName} as scheduled`}
        >
          {loading ? "..." : <Check className="h-4 w-4" />}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Record {staffName} as working {timeLabel}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            This credits the shift as worked exactly as scheduled. It is written to the shift history.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleClick}>Credit shift</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
