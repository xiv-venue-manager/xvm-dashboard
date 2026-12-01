import type { BoardShift, EventItem, ShiftRow, TaskRow } from "@/lib/api/xvm-api"
import { localDayKey, localHourLabel } from "@/lib/local-day"

const DAY_MS = 24 * 60 * 60 * 1000

export interface ScheduleShift {
  key: string
  who: string | null
  role: string | null
  start: string
  end: string
  mine: boolean
  seats: number
  eventShiftId: number | null
  href: string
}

export interface ScheduleEvent {
  key: string
  id: number | null
  title: string
  start: string
  end: string
  state: "draft" | "published" | "cancelled"
  shifts: ScheduleShift[]
  filled: number
  total: number
  href: string
}

export interface ScheduleTask {
  id: number
  title: string
  done: boolean
  priority: number
  due: string
  href: string
}

export interface ScheduleDay {
  key: string
  date: string
  today: boolean
  inMonth: boolean
  href: string
  events: ScheduleEvent[]
  openings: ScheduleShift[]
  tasks: ScheduleTask[]
}

export interface BuildDaysInput {
  start: Date
  count: number
  month?: number
  now: Date
  base: string
  timeZone: string
  events: EventItem[]
  shifts: ShiftRow[]
  board: BoardShift[]
  tasks: TaskRow[]
  names: Map<number, string>
  roles: Map<number, string>
  currentMembershipId: number
}

export type BuildWeekInput = Omit<BuildDaysInput, "start" | "count" | "month"> & { weekStart: Date }

export function weekStartOf(d: Date): Date {
  const day = d.getUTCDay()
  const diff = day === 0 ? -6 : 1 - day
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + diff))
}

export function monthRange(anchor: Date): { start: Date; count: number; month: number } {
  const first = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 1))
  const last = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0))
  const start = weekStartOf(first)
  const weeks = Math.ceil(((last.getTime() - start.getTime()) / DAY_MS + 1) / 7)
  return { start, count: weeks * 7, month: first.getUTCMonth() }
}

function keyOf(value: string | Date): string {
  return (typeof value === "string" ? new Date(value) : value).toISOString().slice(0, 10)
}

export function dateFromKey(key: string): Date {
  return new Date(`${key}T00:00:00Z`)
}

export function todayIn(now: Date, timeZone: string): Date {
  return dateFromKey(localDayKey(now, timeZone))
}

export function formatViewerRange(startIso: string, endIso: string, viewerZone: string, columnKey: string): string {
  const startKey = localDayKey(startIso, viewerZone)
  const prefix = startKey === columnKey ? "" : `${dateFromKey(startKey).toLocaleString("en-GB", { timeZone: "UTC", weekday: "short" })} `
  return `${prefix}${formatRange(startIso, endIso, viewerZone)}`
}

export function formatRange(startIso: string, endIso: string, timeZone: string): string {
  const closingMoment = new Date(new Date(endIso).getTime() - 1)
  const days = Math.max(
    0,
    Math.round(
      (dateFromKey(localDayKey(closingMoment, timeZone)).getTime() - dateFromKey(localDayKey(startIso, timeZone)).getTime()) / DAY_MS
    )
  )
  return `${localHourLabel(startIso, timeZone)}–${localHourLabel(endIso, timeZone)}${days > 0 ? ` +${days}` : ""}`
}

function byStart<T extends { start: string }>(a: T, b: T): number {
  return new Date(a.start).getTime() - new Date(b.start).getTime()
}

export function buildDays(input: BuildDaysInput): ScheduleDay[] {
  const { start, count, month, now, base, timeZone, events, shifts, board, tasks, names, roles, currentMembershipId } = input
  const todayKey = localDayKey(now, timeZone)
  const dayIn = (value: string) => localDayKey(value, timeZone)
  const days: ScheduleDay[] = Array.from({ length: count }, (_, i) => {
    const date = new Date(start.getTime() + i * DAY_MS)
    return {
      key: keyOf(date),
      date: date.toISOString(),
      today: keyOf(date) === todayKey,
      inMonth: month === undefined || date.getUTCMonth() === month,
      href: `${base}/schedule?w=${keyOf(weekStartOf(date))}`,
      events: [],
      openings: [],
      tasks: [],
    }
  })
  const dayOf = new Map(days.map((d) => [d.key, d]))
  const eventById = new Map<number, ScheduleEvent>()

  for (const e of events) {
    const day = dayOf.get(dayIn(e.starts_at))
    if (!day) continue
    const entry: ScheduleEvent = {
      key: `e-${e.id ?? e.scheduled_at ?? e.starts_at}`,
      id: e.id,
      title: e.title,
      start: e.starts_at,
      end: e.ends_at,
      state: e.cancelled_at ? "cancelled" : e.published_at ? "published" : "draft",
      shifts: [],
      filled: 0,
      total: 0,
      href: e.id !== null ? `${base}/events/${e.id}` : `${base}/events`,
    }
    day.events.push(entry)
    if (e.id !== null) eventById.set(e.id, entry)
  }

  for (const s of shifts) {
    const shiftStart = s.scheduled_start ?? s.actual_start
    if (s.cancelled_at || !shiftStart) continue
    const event = s.event_id !== null ? eventById.get(s.event_id) : undefined
    const entry: ScheduleShift = {
      key: `s-${s.id}`,
      who: names.get(s.membership_id) ?? "Someone",
      role: s.position_id !== null ? (roles.get(s.position_id) ?? null) : null,
      start: shiftStart,
      end: s.scheduled_end ?? s.actual_end ?? shiftStart,
      mine: s.membership_id === currentMembershipId,
      seats: 1,
      eventShiftId: null,
      href: event ? event.href : `${base}/shifts?w=${keyOf(weekStartOf(dateFromKey(dayIn(shiftStart))))}`,
    }
    if (event) {
      event.shifts.push(entry)
      event.filled += 1
      continue
    }
    dayOf.get(dayIn(shiftStart))?.openings.push(entry)
  }

  for (const b of board) {
    const seats = b.capacity - b.taken - b.pending
    const event = eventById.get(b.event_id)
    if (b.cancelled_at || seats <= 0 || !event) continue
    event.shifts.push({
      key: `b-${b.id}`,
      who: null,
      role: b.position_name,
      start: b.starts_at,
      end: b.ends_at,
      mine: false,
      seats,
      eventShiftId: b.id,
      href: event.href,
    })
  }

  for (const t of tasks) {
    if (t.cancelled_at || !t.due_at) continue
    dayOf.get(dayIn(t.due_at))?.tasks.push({
      id: t.id,
      title: t.title,
      done: t.completed_at !== null,
      priority: t.priority,
      due: t.due_at,
      href: `${base}/tasks`,
    })
  }

  for (const day of days) {
    day.events.sort(byStart)
    day.openings.sort(byStart)
    day.tasks.sort((a, b) => new Date(a.due).getTime() - new Date(b.due).getTime())
    for (const event of day.events) {
      event.shifts.sort(byStart)
      event.total = event.filled + event.shifts.filter((s) => s.who === null).reduce((sum, s) => sum + s.seats, 0)
    }
  }
  return days
}

export interface Shown {
  events: boolean
  shifts: boolean
  tasks: boolean
}

export interface VisibleDay {
  events: ScheduleEvent[]
  flatEvents: ScheduleEvent[]
  openings: ScheduleShift[]
  tasks: ScheduleTask[]
}

export function filterDay(day: ScheduleDay, shown: Shown, mineOnly: boolean): VisibleDay {
  const events = mineOnly ? day.events.filter((e) => e.shifts.some((s) => s.mine)) : day.events
  return {
    events: shown.events ? events : [],
    flatEvents: !shown.events && shown.shifts ? events.filter((e) => e.shifts.length > 0) : [],
    openings: shown.shifts ? (mineOnly ? day.openings.filter((s) => s.mine) : day.openings) : [],
    tasks: shown.tasks && !mineOnly ? day.tasks : [],
  }
}

export function buildWeek(input: BuildWeekInput): ScheduleDay[] {
  const { weekStart, ...rest } = input
  return buildDays({ ...rest, start: weekStart, count: 7 })
}
