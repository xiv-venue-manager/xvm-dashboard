"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { LocalTime } from "@/components/server-time"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

interface PotDistributionSummary {
  generatedAt: string
  recipientCount: number
  potTotal: string
}

interface GeneratePotPayrollButtonProps {
  venueSlug: string
  eventId: string
  existingDistribution: PotDistributionSummary | null
}

export function GeneratePotPayrollButton({ venueSlug, eventId, existingDistribution }: GeneratePotPayrollButtonProps) {
  const router = useRouter()
  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState("")
  const [splitBy, setSplitBy] = useState<"equal" | "hours">("equal")

  if (existingDistribution) {
    return (
      <p className="text-sm text-muted-foreground">
        Generated <LocalTime date={existingDistribution.generatedAt} formatStr="datetimelong" /> —{" "}
        {existingDistribution.recipientCount} recipients, {existingDistribution.potTotal} gil shared.
      </p>
    )
  }

  const generate = async () => {
    setIsGenerating(true)
    setError("")
    try {
      const res = await fetch(`/api/venues/${venueSlug}/events/${eventId}/pot-payroll?split_by=${splitBy}`, { method: "POST" })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || `Failed to generate pot payroll (${res.status})`)
      }
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate pot payroll")
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <div className="space-y-2">
      <Select value={splitBy} onValueChange={(value) => setSplitBy(value as "equal" | "hours")} disabled={isGenerating}>
        <SelectTrigger className="w-64" aria-label="How to split the pot">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="equal">Equal split</SelectItem>
          <SelectItem value="hours">Split by hours worked</SelectItem>
        </SelectContent>
      </Select>
      <Button onClick={generate} disabled={isGenerating}>
        {isGenerating ? "Generating…" : "Generate Pot Payroll"}
      </Button>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
