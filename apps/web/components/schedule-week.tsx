"use client"

import { useState } from "react"
import Link from "next/link"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { fmtHour } from "@/lib/shift-format"
import type { ScheduleDay, ScheduleEvent, ScheduleShift } from "@/lib/schedule"

interface ScheduleWeekProps {
  days: ScheduleDay[]
  rangeLabel: string
  prevHref: string
  nextHref: string
  todayHref: string | null
  monthHref: string
}

type Filter = "events" | "shifts" | "tasks"

const FILTERS: { id: Filter; label: string; dot: string }[] = [
  { id: "events", label: "Events", dot: "bg-[var(--xiv-blue)]" },
  { id: "shifts", label: "Shifts", dot: "bg-emerald-400" },
  { id: "tasks", label: "Tasks", dot: "bg-amber-400" },
]

function dayHeading(iso: string): { weekday: string; day: string } {
  const d = new Date(iso)
  return {
    weekday: d.toLocaleString("en-GB", { timeZone: "UTC", weekday: "short" }),
    day: d.toLocaleString("en-GB", { timeZone: "UTC", day: "numeric" }),
  }
}

function range(startIso: string, endIso: string): string {
  return `${fmtHour(startIso)}–${fmtHour(endIso)}`
}

function ShiftLine({ shift }: { shift: ScheduleShift }) {
  if (shift.who === null) {
    return (
      <li className="text-[0.72rem] text-muted-foreground border border-dashed border-[var(--blue-020)] rounded px-1.5 py-0.5">
        {shift.role ?? "Shift"} · open{shift.seats > 1 ? ` ×${shift.seats}` : ""}
      </li>
    )
  }
  return (
    <li
      className={`text-[0.72rem] rounded px-1.5 py-0.5 ${
        shift.mine ? "bg-emerald-500/15 text-emerald-300" : "bg-emerald-500/5 text-foreground/80"
      }`}
    >
      {shift.who}
      {shift.role ? ` · ${shift.role}` : ""}
      <span className="text-muted-foreground"> · {range(shift.start, shift.end)}</span>
    </li>
  )
}

function EventCard({ event, showShifts, mineOnly }: { event: ScheduleEvent; showShifts: boolean; mineOnly: boolean }) {
  const full = event.total > 0 && event.filled === event.total
  const shifts = mineOnly ? event.shifts.filter((s) => s.mine) : event.shifts
  return (
    <div
      className={`rounded-md border px-2 py-1.5 ${
        event.state === "cancelled"
          ? "border-red-500/30 bg-red-500/5 opacity-70"
          : "border-[rgba(0,180,255,0.35)] bg-[rgba(0,180,255,0.07)]"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className={`text-[0.8rem] font-semibold leading-tight ${event.state === "cancelled" ? "line-through" : ""}`}>
          {event.title}
        </p>
        {event.state === "draft" && <span className="text-[0.65rem] text-amber-400">Draft</span>}
        {event.state === "cancelled" && <span className="text-[0.65rem] text-red-400">Cancelled</span>}
      </div>
      <div className="flex items-center justify-between gap-2 mt-0.5">
        <span className="text-[0.7rem] text-muted-foreground">{range(event.start, event.end)}</span>
        {event.state !== "cancelled" && event.total > 0 && (
          <span className={`text-[0.68rem] ${full ? "text-emerald-400" : "text-amber-400"}`}>
            {event.filled}/{event.total} shifts
          </span>
        )}
      </div>
      {showShifts && shifts.length > 0 && (
        <ul className="mt-1.5 space-y-1">
          {shifts.map((s) => (
            <ShiftLine key={s.key} shift={s} />
          ))}
        </ul>
      )}
    </div>
  )
}

export function ScheduleWeek({ days, rangeLabel, prevHref, nextHref, todayHref, monthHref }: ScheduleWeekProps) {
  const [shown, setShown] = useState<Record<Filter, boolean>>({ events: true, shifts: true, tasks: true })
  const [mineOnly, setMineOnly] = useState(false)

  const toggle = (id: Filter) => setShown((s) => ({ ...s, [id]: !s[id] }))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <Link href={prevHref} aria-label="Previous week" className="p-1.5 rounded-md hover:bg-[var(--blue-007)] border border-[var(--blue-015)]">
            <ChevronLeft className="w-4 h-4" />
          </Link>
          <span className="px-2 text-sm font-medium min-w-[9rem] text-center">{rangeLabel}</span>
          <Link href={nextHref} aria-label="Next week" className="p-1.5 rounded-md hover:bg-[var(--blue-007)] border border-[var(--blue-015)]">
            <ChevronRight className="w-4 h-4" />
          </Link>
          {todayHref && (
            <Link href={todayHref} className="ml-1 text-xs text-[var(--xiv-blue)] hover:underline">
              This week
            </Link>
          )}
        </div>

        <div className="flex items-center rounded-md border border-[var(--blue-015)] overflow-hidden text-xs">
          <span className="px-3 py-1.5 bg-[rgba(0,180,255,0.12)] text-[var(--xiv-blue)]">Week</span>
          <Link href={monthHref} className="px-3 py-1.5 hover:bg-[var(--blue-007)] text-muted-foreground">
            Month
          </Link>
          <button
            type="button"
            onClick={() => setMineOnly((v) => !v)}
            aria-pressed={mineOnly}
            className={`px-3 py-1.5 border-l border-[var(--blue-015)] ${
              mineOnly ? "bg-emerald-500/15 text-emerald-300" : "hover:bg-[var(--blue-007)] text-muted-foreground"
            }`}
          >
            My shifts
          </button>
        </div>

        <div className="flex items-center gap-1.5 sm:ml-auto">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => toggle(f.id)}
              aria-pressed={shown[f.id]}
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${
                shown[f.id]
                  ? "border-[var(--blue-020)] bg-[var(--blue-007)] text-foreground"
                  : "border-[var(--blue-015)] text-muted-foreground opacity-60"
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${f.dot}`} />
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-7 gap-2">
        {days.map((day) => {
          const { weekday, day: dayNumber } = dayHeading(day.date)
          const events = mineOnly ? day.events.filter((e) => e.shifts.some((s) => s.mine)) : day.events
          const openings = mineOnly ? day.openings.filter((s) => s.mine) : day.openings
          const tasks = mineOnly ? [] : day.tasks
          const showEvents = shown.events
          const flatEvents = !shown.events && shown.shifts ? events.filter((e) => e.shifts.length > 0) : []
          const empty =
            (!showEvents || events.length === 0) &&
            flatEvents.length === 0 &&
            (!shown.shifts || openings.length === 0) &&
            (!shown.tasks || tasks.length === 0)
          return (
            <div
              key={day.key}
              className={`rounded-lg border p-2 min-h-[8rem] ${
                day.today ? "border-[var(--xiv-blue)] bg-[rgba(0,180,255,0.04)]" : "border-[var(--blue-015)]"
              }`}
            >
              <div className="flex items-baseline gap-1.5 mb-2">
                <span className={`text-[0.7rem] uppercase tracking-wide ${day.today ? "text-[var(--xiv-blue)]" : "text-muted-foreground"}`}>
                  {weekday}
                </span>
                <span className={`text-sm font-semibold ${day.today ? "text-[var(--xiv-blue)]" : ""}`}>{dayNumber}</span>
              </div>

              <div className="space-y-1.5">
                {showEvents &&
                  events.map((event) => (
                    <EventCard key={event.key} event={event} showShifts={shown.shifts} mineOnly={mineOnly} />
                  ))}

                {flatEvents.map((event) => (
                  <div key={event.key} className="rounded-md border border-emerald-500/25 bg-emerald-500/5 px-2 py-1.5">
                    <p className="text-[0.7rem] text-muted-foreground">{event.title}</p>
                    <ul className="mt-1 space-y-1">
                      {(mineOnly ? event.shifts.filter((s) => s.mine) : event.shifts).map((s) => (
                        <ShiftLine key={s.key} shift={s} />
                      ))}
                    </ul>
                  </div>
                ))}

                {shown.shifts && openings.length > 0 && (
                  <div className="rounded-md border border-emerald-500/25 bg-emerald-500/5 px-2 py-1.5">
                    <p className="text-[0.75rem] font-semibold">Opening · {fmtHour(openings[0].start)}–?</p>
                    <ul className="mt-1 space-y-1">
                      {openings.map((s) => (
                        <ShiftLine key={s.key} shift={s} />
                      ))}
                    </ul>
                  </div>
                )}

                {shown.tasks &&
                  tasks.map((task) => (
                    <p
                      key={task.id}
                      className={`text-[0.75rem] rounded px-1.5 py-0.5 bg-amber-500/10 ${
                        task.done ? "line-through text-muted-foreground" : "text-amber-200"
                      }`}
                    >
                      {task.done ? "☑" : "☐"} {task.title}
                    </p>
                  ))}

                {empty && <p className="text-[0.7rem] text-muted-foreground/60">Nothing scheduled</p>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
