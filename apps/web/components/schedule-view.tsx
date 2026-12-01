"use client"

import { useState } from "react"
import Link from "next/link"
import { ChevronLeft, ChevronRight, Plus } from "lucide-react"
import { browserTimeZone, localHourLabel } from "@/lib/local-day"
import { useMounted } from "@/lib/use-mounted"
import { filterDay, type ScheduleDay, type Shown, type VisibleDay } from "@/lib/schedule"
import { EventCard, ShiftLine, TaskLine, TimeContext, type TimeMode } from "@/components/schedule-parts"

interface ScheduleViewProps {
  mode: "week" | "month"
  days: ScheduleDay[]
  rangeLabel: string
  prevHref: string
  nextHref: string
  todayHref: string | null
  weekHref: string
  monthHref: string
  venueSlug: string
  timeZone: string
  canCreate: boolean
  newEventHref: string
  newTaskHref: string
}

type Filter = keyof Shown

const FILTERS: { id: Filter; label: string; dot: string }[] = [
  { id: "events", label: "Events", dot: "bg-[var(--xiv-blue)]" },
  { id: "shifts", label: "Shifts", dot: "bg-emerald-400" },
  { id: "tasks", label: "Tasks", dot: "bg-amber-400" },
]

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

function heading(iso: string): { weekday: string; day: string } {
  const d = new Date(iso)
  return {
    weekday: d.toLocaleString("en-GB", { timeZone: "UTC", weekday: "short" }),
    day: d.toLocaleString("en-GB", { timeZone: "UTC", day: "numeric" }),
  }
}

function isEmpty(v: VisibleDay): boolean {
  return v.events.length === 0 && v.flatEvents.length === 0 && v.openings.length === 0 && v.tasks.length === 0
}

interface Chip {
  key: string
  text: string
  href: string
  tone: "event" | "cancelled" | "shift" | "task" | "done"
}

const CHIP_TONE: Record<Chip["tone"], string> = {
  event: "bg-[rgba(0,180,255,0.12)] text-foreground",
  cancelled: "bg-red-500/10 text-red-300 line-through",
  shift: "bg-emerald-500/10 text-emerald-300",
  task: "bg-amber-500/10 text-amber-200",
  done: "bg-amber-500/5 text-muted-foreground line-through",
}

function chipsFor(v: VisibleDay): Chip[] {
  const chips: Chip[] = []
  for (const e of v.events) {
    const counted = e.state !== "cancelled" && e.total > 0 ? ` ${e.filled}/${e.total}` : ""
    chips.push({ key: e.key, text: `${e.title}${counted}`, href: e.href, tone: e.state === "cancelled" ? "cancelled" : "event" })
  }
  for (const e of v.flatEvents) {
    const n = e.shifts.length
    chips.push({ key: `f-${e.key}`, text: `${e.title} · ${n} shift${n === 1 ? "" : "s"}`, href: e.href, tone: "shift" })
  }
  if (v.openings.length > 0) {
    const n = v.openings.length
    chips.push({ key: "openings", text: `Opening · ${n} shift${n === 1 ? "" : "s"}`, href: v.openings[0].href, tone: "shift" })
  }
  for (const t of v.tasks) {
    chips.push({ key: `t-${t.id}`, text: `${t.done ? "☑" : "☐"} ${t.title}`, href: t.href, tone: t.done ? "done" : "task" })
  }
  return chips
}

function WeekDay({
  day,
  shown,
  mineOnly,
  venueSlug,
  timeZone,
}: {
  day: ScheduleDay
  shown: Shown
  mineOnly: boolean
  venueSlug: string
  timeZone: string
}) {
  const v = filterDay(day, shown, mineOnly)
  const { weekday, day: dayNumber } = heading(day.date)
  const item = "min-w-0 @3xl:w-72 @3xl:max-w-full @[60rem]:w-auto"
  return (
    <div
      className={`flex min-w-0 flex-col gap-2 rounded-lg border p-2 @3xl:flex-row @3xl:gap-3 @[60rem]:flex-col @[60rem]:gap-0 ${
        day.today ? "border-[var(--xiv-blue)] bg-[rgba(0,180,255,0.04)]" : "border-[var(--blue-015)]"
      }`}
    >
      <div className="flex items-baseline gap-1.5 @3xl:w-14 @3xl:shrink-0 @[60rem]:mb-2 @[60rem]:w-auto">
        <span className={`text-[0.7rem] uppercase tracking-wide ${day.today ? "text-[var(--xiv-blue)]" : "text-muted-foreground"}`}>
          {weekday}
        </span>
        <span className={`text-sm font-semibold ${day.today ? "text-[var(--xiv-blue)]" : ""}`}>{dayNumber}</span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5 @3xl:flex-row @3xl:flex-wrap @3xl:items-start @[60rem]:flex-col @[60rem]:items-stretch">
        {v.events.map((event) => (
          <div key={event.key} className={item}>
            <EventCard event={event} venueSlug={venueSlug} timeZone={timeZone} dayKey={day.key} showShifts={shown.shifts} mineOnly={mineOnly} />
          </div>
        ))}

        {v.flatEvents.map((event) => (
          <div key={event.key} className={`${item} rounded-md border border-emerald-500/25 bg-emerald-500/5 px-2 py-1.5`}>
            <Link href={event.href} className="block break-words text-[0.7rem] text-muted-foreground hover:underline">
              {event.title}
            </Link>
            <ul className="mt-1 space-y-1">
              {(mineOnly ? event.shifts.filter((s) => s.mine) : event.shifts).map((s) => (
                <ShiftLine key={s.key} shift={s} venueSlug={venueSlug} timeZone={timeZone} dayKey={day.key} />
              ))}
            </ul>
          </div>
        ))}

        {v.openings.length > 0 && (
          <div className={`${item} rounded-md border border-emerald-500/25 bg-emerald-500/5 px-2 py-1.5`}>
            <p className="text-[0.75rem] font-semibold">Opening · {localHourLabel(v.openings[0].start, timeZone)}–?</p>
            <ul className="mt-1 space-y-1">
              {v.openings.map((s) => (
                <ShiftLine key={s.key} shift={s} venueSlug={venueSlug} timeZone={timeZone} dayKey={day.key} />
              ))}
            </ul>
          </div>
        )}

        {v.tasks.map((task) => (
          <div key={task.id} className={item}>
            <TaskLine task={task} venueSlug={venueSlug} />
          </div>
        ))}

        {isEmpty(v) && <p className="text-[0.7rem] text-muted-foreground/60">Nothing scheduled</p>}
      </div>
    </div>
  )
}

function ChipLink({ chip, wrap }: { chip: Chip; wrap: boolean }) {
  return (
    <Link
      href={chip.href}
      title={chip.text}
      className={`block rounded px-1 py-0.5 text-[0.68rem] hover:underline ${wrap ? "break-words" : "truncate"} ${CHIP_TONE[chip.tone]}`}
    >
      {chip.text}
    </Link>
  )
}

function MonthGrid({ days, shown, mineOnly }: { days: ScheduleDay[]; shown: Shown; mineOnly: boolean }) {
  const visible = days.map((day) => ({ day, chips: chipsFor(filterDay(day, shown, mineOnly)) }))
  const anything = visible.some(({ day, chips }) => day.inMonth && chips.length > 0)
  const MAX = 3
  return (
    <div>
      <div className="hidden @3xl:block">
        <div className="mb-1 grid grid-cols-7 gap-1 px-0.5 text-[0.7rem] uppercase tracking-wide text-muted-foreground">
          {WEEKDAYS.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {visible.map(({ day, chips }) => {
            const { day: dayNumber } = heading(day.date)
            return (
              <div
                key={day.key}
                className={`min-h-[6.5rem] min-w-0 rounded-md border p-1.5 ${day.inMonth ? "" : "opacity-45"} ${
                  day.today ? "border-[var(--xiv-blue)] bg-[rgba(0,180,255,0.04)]" : "border-[var(--blue-015)]"
                }`}
              >
                <Link href={day.href} className={`text-xs font-semibold hover:underline ${day.today ? "text-[var(--xiv-blue)]" : ""}`}>
                  {dayNumber}
                </Link>
                <ul className="mt-1 space-y-0.5">
                  {chips.slice(0, MAX).map((chip) => (
                    <li key={chip.key} className="min-w-0">
                      <ChipLink chip={chip} wrap={false} />
                    </li>
                  ))}
                </ul>
                {chips.length > MAX && (
                  <Link href={day.href} className="mt-0.5 block text-[0.65rem] text-[var(--xiv-blue)] hover:underline">
                    +{chips.length - MAX} more
                  </Link>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <div className="space-y-1.5 @3xl:hidden">
        {visible
          .filter(({ day, chips }) => day.inMonth && (chips.length > 0 || day.today))
          .map(({ day, chips }) => {
            const { weekday, day: dayNumber } = heading(day.date)
            return (
              <div
                key={day.key}
                className={`flex gap-3 rounded-lg border p-2 ${
                  day.today ? "border-[var(--xiv-blue)] bg-[rgba(0,180,255,0.04)]" : "border-[var(--blue-015)]"
                }`}
              >
                <Link href={day.href} className="flex w-14 shrink-0 items-baseline gap-1.5 hover:underline">
                  <span className="text-[0.7rem] uppercase tracking-wide text-muted-foreground">{weekday}</span>
                  <span className="text-sm font-semibold">{dayNumber}</span>
                </Link>
                <ul className="min-w-0 flex-1 space-y-1">
                  {chips.length === 0 && <li className="text-[0.7rem] text-muted-foreground/60">Nothing scheduled</li>}
                  {chips.map((chip) => (
                    <li key={chip.key} className="min-w-0">
                      <ChipLink chip={chip} wrap />
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        {!anything && <p className="text-sm text-muted-foreground">Nothing scheduled this month.</p>}
      </div>
    </div>
  )
}

export function ScheduleView({
  mode,
  days,
  rangeLabel,
  prevHref,
  nextHref,
  todayHref,
  weekHref,
  monthHref,
  venueSlug,
  timeZone,
  canCreate,
  newEventHref,
  newTaskHref,
}: ScheduleViewProps) {
  const [shown, setShown] = useState<Shown>({ events: true, shifts: true, tasks: true })
  const [mineOnly, setMineOnly] = useState(false)
  const [timeMode, setTimeMode] = useState<TimeMode>("venue")
  const mounted = useMounted()
  const viewerZone = mounted ? browserTimeZone() : null
  const differs =
    viewerZone !== null && localHourLabel(new Date(), viewerZone) !== localHourLabel(new Date(), timeZone)

  const toggle = (id: Filter) => setShown((s) => ({ ...s, [id]: !s[id] }))
  const tab = "px-3 py-1.5"
  const tabOn = `${tab} bg-[rgba(0,180,255,0.12)] text-[var(--xiv-blue)]`
  const tabOff = `${tab} text-muted-foreground hover:bg-[var(--blue-007)]`

  return (
    <TimeContext.Provider value={{ viewerTz: differs ? viewerZone : null, mode: timeMode }}>
    <div className="@container space-y-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex items-center gap-1">
          <Link
            href={prevHref}
            aria-label={mode === "week" ? "Previous week" : "Previous month"}
            className="rounded-md border border-[var(--blue-015)] p-1.5 hover:bg-[var(--blue-007)]"
          >
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <span className="min-w-[8.5rem] px-2 text-center text-sm font-medium">{rangeLabel}</span>
          <Link
            href={nextHref}
            aria-label={mode === "week" ? "Next week" : "Next month"}
            className="rounded-md border border-[var(--blue-015)] p-1.5 hover:bg-[var(--blue-007)]"
          >
            <ChevronRight className="h-4 w-4" />
          </Link>
          {todayHref && (
            <Link href={todayHref} className="ml-1 text-xs text-[var(--xiv-blue)] hover:underline">
              {mode === "week" ? "This week" : "This month"}
            </Link>
          )}
        </div>

        <div className="flex items-center overflow-hidden rounded-md border border-[var(--blue-015)] text-xs">
          {mode === "week" ? <span className={tabOn}>Week</span> : <Link href={weekHref} className={tabOff}>Week</Link>}
          {mode === "month" ? <span className={tabOn}>Month</span> : <Link href={monthHref} className={tabOff}>Month</Link>}
          <button
            type="button"
            onClick={() => setMineOnly((v) => !v)}
            aria-pressed={mineOnly}
            className={`${tab} border-l border-[var(--blue-015)] ${
              mineOnly ? "bg-emerald-500/15 text-emerald-300" : "text-muted-foreground hover:bg-[var(--blue-007)]"
            }`}
          >
            My shifts
          </button>
        </div>

        {differs && (
          <div className="flex items-center overflow-hidden rounded-md border border-[var(--blue-015)] text-xs" role="group" aria-label="Which time to show first">
            <button
              type="button"
              onClick={() => setTimeMode("venue")}
              aria-pressed={timeMode === "venue"}
              className={timeMode === "venue" ? tabOn : tabOff}
            >
              Venue time
            </button>
            <button
              type="button"
              onClick={() => setTimeMode("mine")}
              aria-pressed={timeMode === "mine"}
              className={`${timeMode === "mine" ? tabOn : tabOff} border-l border-[var(--blue-015)]`}
            >
              My time
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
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
              <span className={`h-2 w-2 rounded-full ${f.dot}`} />
              {f.label}
            </button>
          ))}
        </div>

        {canCreate && (
          <div className="flex items-center gap-1.5 @3xl:ml-auto">
            <Link
              href={newEventHref}
              className="inline-flex items-center gap-1 rounded-md bg-[var(--xiv-blue)] px-3 py-1.5 text-xs font-semibold text-[#070b14] hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" /> New event
            </Link>
            <Link
              href={newTaskHref}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--blue-020)] px-3 py-1.5 text-xs hover:bg-[var(--blue-007)]"
            >
              <Plus className="h-3.5 w-3.5" /> New task
            </Link>
          </div>
        )}
      </div>

      {mode === "week" ? (
        <div className="grid gap-2 @[60rem]:grid-cols-7">
          {days.map((day) => (
            <WeekDay key={day.key} day={day} shown={shown} mineOnly={mineOnly} venueSlug={venueSlug} timeZone={timeZone} />
          ))}
        </div>
      ) : (
        <MonthGrid days={days} shown={shown} mineOnly={mineOnly} />
      )}
    </div>
    </TimeContext.Provider>
  )
}
