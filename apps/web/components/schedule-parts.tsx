"use client"

import { createContext, useContext, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { OpenShiftChip } from "@/components/open-shift-chip"
import { formatRange, formatViewerRange, type ScheduleEvent, type ScheduleShift, type ScheduleTask } from "@/lib/schedule"

export type TimeMode = "venue" | "mine"

export const TimeContext = createContext<{ viewerTz: string | null; mode: TimeMode }>({ viewerTz: null, mode: "venue" })

export function TimeText({
  start,
  end,
  timeZone,
  dayKey,
  showHint,
}: {
  start: string
  end: string
  timeZone: string
  dayKey: string
  showHint: boolean
}) {
  const { viewerTz, mode } = useContext(TimeContext)
  const venueText = formatRange(start, end, timeZone)
  if (!viewerTz) return <>{venueText}</>
  const viewerText = formatViewerRange(start, end, viewerTz, dayKey)
  if (viewerText === venueText) return <>{venueText}</>
  const mine = mode === "mine"
  const primary = mine ? viewerText : venueText
  const other = mine ? `${venueText} venue time` : `${viewerText} your time`
  return (
    <>
      {primary}
      {(mine || showHint) && <span className="text-muted-foreground/70"> · {other}</span>}
    </>
  )
}

export function ShiftLine({
  shift,
  venueSlug,
  timeZone,
  dayKey,
}: {
  shift: ScheduleShift
  venueSlug: string
  timeZone: string
  dayKey: string
}) {
  if (shift.who === null) {
    const label = `${shift.role ?? "Shift"} · open${shift.seats > 1 ? ` ×${shift.seats}` : ""}`
    if (shift.eventShiftId === null) {
      return <li className="min-w-0 break-words text-[0.72rem] text-muted-foreground">{label}</li>
    }
    return (
      <li className="min-w-0 rounded border border-dashed border-[var(--blue-020)] px-1.5 py-1">
        <OpenShiftChip eventShiftId={shift.eventShiftId} venueSlug={venueSlug} timeLabel={label} />
      </li>
    )
  }
  return (
    <li className="min-w-0">
      <Link
        href={shift.href}
        className={`block min-w-0 break-words rounded px-1.5 py-0.5 text-[0.72rem] hover:underline ${
          shift.mine ? "bg-emerald-500/15 text-emerald-300" : "bg-emerald-500/5 text-foreground/80"
        }`}
      >
        {shift.who}
        {shift.role ? ` · ${shift.role}` : ""}
        <span className="text-muted-foreground">
          {" · "}
          <TimeText start={shift.start} end={shift.end} timeZone={timeZone} dayKey={dayKey} showHint={shift.mine} />
        </span>
      </Link>
    </li>
  )
}

export function EventCard({
  event,
  venueSlug,
  timeZone,
  dayKey,
  showShifts,
  mineOnly,
}: {
  event: ScheduleEvent
  venueSlug: string
  timeZone: string
  dayKey: string
  showShifts: boolean
  mineOnly: boolean
}) {
  const full = event.total > 0 && event.filled === event.total
  const shifts = mineOnly ? event.shifts.filter((s) => s.mine) : event.shifts
  return (
    <div
      className={`min-w-0 rounded-md border px-2 py-1.5 ${
        event.state === "cancelled"
          ? "border-red-500/30 bg-red-500/5 opacity-70"
          : "border-[rgba(0,180,255,0.35)] bg-[rgba(0,180,255,0.07)]"
      }`}
    >
      <Link
        href={event.href}
        className={`block min-w-0 break-words text-[0.8rem] font-semibold leading-tight hover:underline ${
          event.state === "cancelled" ? "line-through" : ""
        }`}
      >
        {event.title}
      </Link>
      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className="text-[0.7rem] text-muted-foreground">
          <TimeText start={event.start} end={event.end} timeZone={timeZone} dayKey={dayKey} showHint />
        </span>
        {event.state === "draft" && <span className="text-[0.65rem] text-amber-400">Draft</span>}
        {event.state === "cancelled" && <span className="text-[0.65rem] text-red-400">Cancelled</span>}
        {event.state !== "cancelled" && event.total > 0 && (
          <span className={`text-[0.68rem] ${full ? "text-emerald-400" : "text-amber-400"}`}>
            {event.filled}/{event.total} shifts
          </span>
        )}
      </div>
      {showShifts && shifts.length > 0 && (
        <ul className="mt-1.5 space-y-1">
          {shifts.map((s) => (
            <ShiftLine key={s.key} shift={s} venueSlug={venueSlug} timeZone={timeZone} dayKey={dayKey} />
          ))}
        </ul>
      )}
    </div>
  )
}

export function TaskLine({ task, venueSlug }: { task: ScheduleTask; venueSlug: string }) {
  const router = useRouter()
  const [done, setDone] = useState(task.done)
  const [pending, setPending] = useState(false)

  async function toggle() {
    const next = !done
    setPending(true)
    setDone(next)
    try {
      const res = await fetch(`/api/venues/${venueSlug}/tasks/${task.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: next ? "complete" : "reopen" }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error ?? "Could not update the task")
      }
      router.refresh()
    } catch (e) {
      setDone(!next)
      toast.error(e instanceof Error ? e.message : "Could not update the task")
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex min-w-0 items-start gap-1.5 rounded bg-amber-500/10 px-1.5 py-0.5">
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={done}
        aria-label={done ? "Reopen task" : "Mark task done"}
        className="mt-px shrink-0 text-[0.8rem] leading-none text-amber-300 disabled:opacity-50"
      >
        {done ? "☑" : "☐"}
      </button>
      <Link
        href={task.href}
        className={`min-w-0 break-words text-[0.75rem] hover:underline ${done ? "text-muted-foreground line-through" : "text-amber-200"}`}
      >
        {task.title}
      </Link>
    </div>
  )
}
