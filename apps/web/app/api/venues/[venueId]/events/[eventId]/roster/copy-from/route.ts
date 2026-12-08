import { NextResponse } from "next/server"
import { z } from "zod"
import { addEventPosition, addEventShift, getEvent, getEventRoster } from "@/lib/api/xvm-api"
import { parseId, withVenueAction } from "@/lib/api/venue-action"
import { planRosterCopy } from "@/lib/event-roster-copy"

const bodySchema = z.object({ sourceEventId: z.number().int().positive() })

export async function POST(request: Request, { params }: { params: Promise<{ venueId: string; eventId: string }> }) {
  const { venueId, eventId: eventIdParam } = await params
  const eventId = parseId(eventIdParam)
  if (eventId === null) return NextResponse.json({ error: "Event not found" }, { status: 404 })

  return withVenueAction(venueId, "roster copy-from POST", async (token, xvmApiVenueId) => {
    const parsed = bodySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: "Choose an event to copy from" }, { status: 400 })
    const sourceEventId = parsed.data.sourceEventId
    if (sourceEventId === eventId) {
      return NextResponse.json({ error: "Choose a different event to copy from" }, { status: 400 })
    }

    const [source, target, sourceRoster, targetRoster] = await Promise.all([
      getEvent(token, xvmApiVenueId, sourceEventId),
      getEvent(token, xvmApiVenueId, eventId),
      getEventRoster(token, xvmApiVenueId, sourceEventId),
      getEventRoster(token, xvmApiVenueId, eventId),
    ])
    if (target.cancelled_at !== null) return NextResponse.json({ error: "This event was cancelled" }, { status: 409 })
    if (target.archived_at !== null) return NextResponse.json({ error: "This event was deleted" }, { status: 409 })

    const plan = planRosterCopy(sourceRoster, Date.parse(target.starts_at) - Date.parse(source.starts_at))
    if (plan.length === 0) return NextResponse.json({ error: "That event has no roster to copy" }, { status: 400 })

    const result = { positions: 0, shifts: 0, skipped: 0, failed: 0 }
    for (const planned of plan) {
      const existing = targetRoster.find((row) => row.position_id === planned.positionId)
      if (existing?.shifts.some((shift) => shift.cancelled_at === null)) {
        result.skipped++
        continue
      }
      try {
        const eventPositionId = existing?.id ?? (await addEventPosition(token, xvmApiVenueId, eventId, planned.positionId)).id
        if (!existing) result.positions++
        for (const shift of planned.shifts) {
          await addEventShift(token, xvmApiVenueId, eventId, eventPositionId, shift)
          result.shifts++
        }
      } catch (err) {
        console.error("[roster copy-from POST] position failed", planned.positionId, err)
        result.failed++
      }
    }
    return NextResponse.json(result)
  })
}
