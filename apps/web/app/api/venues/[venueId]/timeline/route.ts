import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { requireMyVenue } from "@/lib/api/venue-access"
import { xvmPageReader } from "@/lib/api/xvm-page-read"
import {
  getEvent,
  listFinanceTransactions,
  listMemberships,
  listPatronLogs,
  listShifts,
  type FinanceTransactionRow,
  type MembershipRow,
  type PatronLogRow,
  type ShiftRow,
} from "@/lib/api/xvm-api"
import { patronItems, REVENUE_KINDS, saleItems, shiftItems, type TimelineApiItem } from "@/lib/timeline-items"

const TIMELINE_WINDOW_MS = 59 * 24 * 60 * 60 * 1000
const MAX_RANGE_WINDOWS = 8

function parseInstant(value: string | null): Date | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

async function listRevenueRows(
  token: string,
  venueId: string,
  range: { from: string; to: string },
  limit: number
): Promise<FinanceTransactionRow[]> {
  const rows: FinanceTransactionRow[] = []
  let beforeId: number | undefined
  for (;;) {
    const page = await listFinanceTransactions(token, venueId, { ...range, limit, beforeId })
    rows.push(...page)
    if (page.length < limit || rows.filter((t) => REVENUE_KINDS.has(t.kind)).length >= limit) return rows
    beforeId = page[page.length - 1].id
  }
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ venueId: string }> }) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { venueId } = await params
  const { searchParams } = new URL(request.url)
  const cursor = searchParams.get("cursor")
  const limit = Math.min(parseInt(searchParams.get("limit") || "50"), 100)
  const type = searchParams.get("type") // "sales" | "patrons" | "staff" | null (all)
  const eventId = searchParams.get("eventId") // filter to a specific event
  const rangeFrom = parseInstant(searchParams.get("from")) // only entries from this instant on
  const rangeTo = parseInstant(searchParams.get("to")) // only entries before this instant

  const lookup = await requireMyVenue(session.user.id, venueId, "[timeline] /me/venues read error")
  if (!lookup.ok) return lookup.response

  const readXvm = await xvmPageReader(session.user.id, lookup.venue.id)
  let windowTo = cursor ? new Date(cursor) : (rangeTo ?? new Date())
  if (rangeTo && windowTo > rangeTo) windowTo = rangeTo
  let windowFrom = new Date(windowTo.getTime() - TIMELINE_WINDOW_MS)
  if (rangeFrom && windowFrom < rangeFrom) windowFrom = rangeFrom
  if (eventId) {
    const event = /^\d+$/.test(eventId)
      ? await readXvm("timeline event", null, (t, v) => getEvent(t, v, Number(eventId)))
      : null
    if (event && new Date(event.starts_at) > windowFrom) windowFrom = new Date(event.starts_at)
    if (event && new Date(event.ends_at) < windowTo) windowTo = new Date(event.ends_at)
  }
  const wantSales = !type || type === "sales"
  const wantShifts = !type || type === "staff"
  const wantPatrons = (!type || type === "patrons") && (!eventId || /^\d+$/.test(eventId))

  const loadWindow = async (from: Date, to: Date): Promise<TimelineApiItem[]> => {
    if (from >= to || !(wantSales || wantShifts || wantPatrons)) return []
    const range = { from: from.toISOString(), to: to.toISOString() }
    const [roster, transactions, shifts, patronLogs] = await Promise.all([
      readXvm("timeline roster", [] as MembershipRow[], (t, v) => listMemberships(t, v)),
      wantSales
        ? readXvm("timeline sales", [] as FinanceTransactionRow[], (t, v) => listRevenueRows(t, v, range, limit))
        : Promise.resolve([] as FinanceTransactionRow[]),
      wantShifts
        ? readXvm("timeline shifts", [] as ShiftRow[], (t, v) => listShifts(t, v, range))
        : Promise.resolve([] as ShiftRow[]),
      wantPatrons
        ? readXvm("timeline patrons", [] as PatronLogRow[], (t, v) =>
            listPatronLogs(t, v, { ...range, limit })
          )
        : Promise.resolve([] as PatronLogRow[]),
    ])
    const members = new Map(roster.map((m) => [m.id, m]))
    return [
      ...patronItems(eventId ? patronLogs.filter((l) => l.event_id === Number(eventId)) : patronLogs).filter(
        (i) => i.timestamp >= from && i.timestamp < to
      ),
      ...saleItems(transactions, members),
      ...shiftItems(shifts, members).filter((i) => i.timestamp >= from && i.timestamp < to),
    ]
  }

  const upperBound = windowTo
  const items = await loadWindow(windowFrom, windowTo)
  if (rangeFrom && !eventId) {
    for (let scanned = 1; scanned < MAX_RANGE_WINDOWS && items.length < limit && windowFrom > rangeFrom; scanned++) {
      windowTo = windowFrom
      windowFrom = new Date(Math.max(rangeFrom.getTime(), windowTo.getTime() - TIMELINE_WINDOW_MS))
      items.push(...(await loadWindow(windowFrom, windowTo)))
    }
  }
  const moreWindows = !!rangeFrom && !eventId && windowFrom > rangeFrom

  const trimmed = items
    .filter((i) => !cursor || i.timestamp < upperBound)
    .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
    .slice(0, limit)
  const full = trimmed.length === limit
  const nextCursor = full ? trimmed[trimmed.length - 1].timestamp.toISOString() : moreWindows ? windowFrom.toISOString() : null

  return NextResponse.json({
    items: trimmed,
    nextCursor,
    hasMore: full || moreWindows,
  })
}
