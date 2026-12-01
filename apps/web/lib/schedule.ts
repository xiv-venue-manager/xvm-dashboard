import type { BoardShift, EventItem, ShiftRow, TaskRow } from "@/lib/api/xvm-api"

const DAY_MS = 24 * 60 * 60 * 1000

export interface ScheduleShift {
  key: string
  who: string | null
  role: string | null
  start: string
  end: string
  mine: boolean
  seats: number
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
}

export interface ScheduleTask {
  id: number
  title: string
  done: boolean
  priority: number
  due: string
}

export interface ScheduleDay {
  key: string
  date: string
  today: boolean
  events: ScheduleEvent[]
  openings: ScheduleShift[]
  tasks: ScheduleTask[]
}

export interface BuildWeekInput {
  weekStart: Date
  now: Date
  events: EventItem[]
  shifts: ShiftRow[]
  board: BoardShift[]
  tasks: TaskRow[]
  names: Map<number, string>
  roles: Map<number, string>
  currentMembershipId: number
}

export function weekStartOf(d: Date): Date {
  const day = d.getUTCDay()
  const diff = day === 0 ? -6 : 1 - day
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + diff))
}

function keyOf(value: string | Date): string {
  return (typeof value === "string" ? new Date(value) : value).toISOString().slice(0, 10)
}

function byStart<T extends { start: string }>(a: T, b: T): number {
  return new Date(a.start).getTime() - new Date(b.start).getTime()
}

export function buildWeek(input: BuildWeekInput): ScheduleDay[] {
  const { weekStart, now, events, shifts, board, tasks, names, roles, currentMembershipId } = input
  const todayKey = keyOf(now)
  const days: ScheduleDay[] = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(weekStart.getTime() + i * DAY_MS)
    return { key: keyOf(date), date: date.toISOString(), today: keyOf(date) === todayKey, events: [], openings: [], tasks: [] }
  })
  const dayOf = new Map(days.map((d) => [d.key, d]))
  const eventById = new Map<number, ScheduleEvent>()

  for (const e of events) {
    const day = dayOf.get(keyOf(e.starts_at))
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
    }
    day.events.push(entry)
    if (e.id !== null) eventById.set(e.id, entry)
  }

  for (const s of shifts) {
    const start = s.scheduled_start ?? s.actual_start
    if (s.cancelled_at || !start) continue
    const entry: ScheduleShift = {
      key: `s-${s.id}`,
      who: names.get(s.membership_id) ?? "Someone",
      role: s.position_id !== null ? (roles.get(s.position_id) ?? null) : null,
      start,
      end: s.scheduled_end ?? s.actual_end ?? start,
      mine: s.membership_id === currentMembershipId,
      seats: 1,
    }
    const event = s.event_id !== null ? eventById.get(s.event_id) : undefined
    if (event) {
      event.shifts.push(entry)
      event.filled += 1
      continue
    }
    dayOf.get(keyOf(start))?.openings.push(entry)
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
    })
  }

  for (const t of tasks) {
    if (t.cancelled_at || !t.due_at) continue
    dayOf.get(keyOf(t.due_at))?.tasks.push({
      id: t.id,
      title: t.title,
      done: t.completed_at !== null,
      priority: t.priority,
      due: t.due_at,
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
