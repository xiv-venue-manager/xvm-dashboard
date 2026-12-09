import { format } from "date-fns"
import type { DateRange } from "react-day-picker"
import type { TimelineItem } from "@/components/timeline-feed"
import type { ServerTimeKind } from "@/lib/server-time"

export type FormatTime = (date: string, kind: ServerTimeKind) => string

export type PickedRange = DateRange

const pad = (n: number) => String(n).padStart(2, "0")
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function rangeBounds(range: PickedRange | undefined): { from: string; to: string } | null {
  if (!range?.from) return null
  const last = range.to ?? range.from
  return {
    from: new Date(range.from.getFullYear(), range.from.getMonth(), range.from.getDate()).toISOString(),
    to: new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1).toISOString(),
  }
}

export function timelineQuery(filter: string, bounds: { from: string; to: string } | null): string {
  const params = new URLSearchParams({ limit: "50" })
  if (filter !== "all") params.set("type", filter)
  if (bounds) {
    params.set("from", bounds.from)
    params.set("to", bounds.to)
  }
  return params.toString()
}

export function filterByDates(items: TimelineItem[], range: PickedRange | undefined, format: FormatTime): TimelineItem[] {
  if (!range?.from) return items
  const start = dayKey(range.from)
  const end = dayKey(range.to ?? range.from)
  return items.filter((item) => {
    const day = format(item.timestamp, "isoDate")
    return day >= start && day <= end
  })
}

function timelineItemText(item: TimelineItem): string {
  if (item.type === "sale") {
    const { amount, customerName, notes, service, event, staff } = item.data
    return [
      "sale",
      service?.name,
      amount,
      Number(amount).toLocaleString("en-US"),
      customerName,
      notes,
      event?.title,
      staff?.name,
      staff?.displayName,
    ]
      .filter((part) => part !== null && part !== undefined)
      .join(" ")
  }
  if (item.type === "shift_start" || item.type === "shift_end") {
    const { staffName, roleName } = item.data
    return [staffName, roleName, item.type === "shift_start" ? "clocked in" : "clocked out"].join(" ")
  }
  const { characterName, world, event, loggedBy } = item.data
  return [
    characterName,
    world,
    item.type === "patron_enter" ? "entered the venue" : "left the venue",
    event?.title,
    loggedBy?.name,
  ]
    .filter((part) => part !== null && part !== undefined)
    .join(" ")
}

export function searchItems(items: TimelineItem[], query: string): TimelineItem[] {
  const phrase = query.trim().toLowerCase().replace(/\s+/g, " ")
  if (!phrase) return items
  const texts = items.map((item) => ({ item, text: timelineItemText(item).toLowerCase() }))
  const exact = texts.filter(({ text }) => text.includes(phrase))
  if (exact.length > 0) return exact.map(({ item }) => item)
  const words = phrase.split(" ")
  return texts.filter(({ text }) => words.every((word) => text.includes(word))).map(({ item }) => item)
}

export type DateOrder = "dayFirst" | "monthFirst"

export function browserDateOrder(locale?: string): DateOrder {
  const parts = new Intl.DateTimeFormat(locale, { day: "numeric", month: "numeric" }).formatToParts(new Date(2026, 11, 9))
  const types = parts.map((part) => part.type)
  return types.indexOf("month") < types.indexOf("day") ? "monthFirst" : "dayFirst"
}

const NUMERIC_DATE = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}|\d{2}))?$/
const WRITTEN_DATE = /^(?:([a-z]+)\.? (\d{1,2})|(\d{1,2}) ([a-z]+)\.?)(?:,? (\d{4}))?$/
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
const RANGE_SEPARATOR = /\s+(?:-|–|—|to|until)\s+/

interface DatePart {
  m: number
  d: number
  year: number | null
}

function parseDatePart(text: string, order: DateOrder): DatePart | null {
  const numeric = NUMERIC_DATE.exec(text)
  if (numeric) {
    const [first, second] = [Number(numeric[1]), Number(numeric[2])]
    const [month, day] = order === "monthFirst" ? [first, second] : [second, first]
    const [m, d] = month > 12 && day <= 12 ? [day, month] : [month, day]
    const year = numeric[3] ? Number(numeric[3].length === 2 ? `20${numeric[3]}` : numeric[3]) : null
    return { m, d, year }
  }
  const written = WRITTEN_DATE.exec(text)
  if (!written) return null
  const m = MONTHS.indexOf((written[1] ?? written[4]).slice(0, 3)) + 1
  if (m === 0) return null
  return { m, d: Number(written[2] ?? written[3]), year: written[5] ? Number(written[5]) : null }
}

function realDate(year: number, m: number, d: number): Date | null {
  const date = new Date(year, m - 1, d)
  return date.getMonth() === m - 1 && date.getDate() === d ? date : null
}

function latestOccurrence(part: DatePart, today: Date): Date | null {
  const thisYear = realDate(today.getFullYear(), part.m, part.d)
  if (thisYear && thisYear <= today) return thisYear
  return realDate(today.getFullYear() - 1, part.m, part.d)
}

export interface TypedDates {
  range: { from: Date; to: Date }
}

export function parseTypedDates(text: string, order: DateOrder, today: Date = new Date()): TypedDates | null {
  const parts = text.trim().toLowerCase().replace(/\s+/g, " ").split(RANGE_SEPARATOR)
  if (parts.length > 2) return null
  const parsed = parts.map((part) => parseDatePart(part, order))
  if (parsed.some((part) => part === null)) return null
  const [a, b = a] = parsed as DatePart[]

  let from: Date | null
  let to: Date | null
  if (a.year ?? b.year) {
    from = realDate(a.year ?? b.year!, a.m, a.d)
    to = realDate(b.year ?? a.year!, b.m, b.d)
  } else {
    to = latestOccurrence(b, today)
    from = latestOccurrence(a, today)
  }
  if (!from || !to) return null
  return { range: from <= to ? { from, to } : { from: to, to: from } }
}

export function describeRange(range: PickedRange | undefined): string | null {
  if (!range?.from) return null
  const label = (d: Date) => format(d, d.getFullYear() === new Date().getFullYear() ? "d MMM" : "d MMM yyyy")
  if (!range.to || range.to.getTime() === range.from.getTime()) return label(range.from)
  return `${label(range.from)} – ${label(range.to)}`
}

export function formatPickedDates(range: PickedRange | undefined, order: DateOrder): string {
  if (!range?.from) return ""
  const pattern = order === "monthFirst" ? "MM/dd/yy" : "dd/MM/yy"
  const from = format(range.from, pattern)
  const to = range.to ? format(range.to, pattern) : from
  return from === to ? from : `${from} – ${to}`
}

export function dateFormatHint(order: DateOrder): string {
  const pattern = order === "monthFirst" ? "mm/dd/yy" : "dd/mm/yy"
  return `${pattern} – ${pattern}`
}
