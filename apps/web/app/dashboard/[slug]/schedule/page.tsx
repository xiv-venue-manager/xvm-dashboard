import { getServerSession } from "next-auth"
import { redirect, notFound } from "next/navigation"
import { authOptions } from "@/lib/auth"
import { resolveMyVenue } from "@/lib/api/venue-access"
import { VenueLayout } from "@/components/venue-layout"
import { ScheduleView } from "@/components/schedule-view"
import { getValidXvmApiToken } from "@/lib/api/xvm-api-store"
import {
  getMe,
  listEvents,
  listMemberships,
  listPositions,
  listShiftBoard,
  listShifts,
  listTasks,
} from "@/lib/api/xvm-api"
import { buildDays, monthRange, todayIn, weekStartOf } from "@/lib/schedule"

const DAY_MS = 24 * 60 * 60 * 1000

function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function monthKey(d: Date): string {
  return d.toISOString().slice(0, 7)
}

function shortDate(d: Date): string {
  return d.toLocaleString("en-GB", { timeZone: "UTC", day: "numeric", month: "short" })
}

export default async function SchedulePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ w?: string; view?: string; m?: string }>
}) {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect("/auth/signin")

  const { slug } = await params
  const { w, view, m } = await searchParams
  const mode = view === "month" ? "month" : "week"

  const venue = await resolveMyVenue(session.user.id, slug)
  if (!venue) notFound()

  const token = await getValidXvmApiToken(session.user.id)
  if (!token) redirect("/auth/signin")

  const [memberships, positions, me] = await Promise.all([
    listMemberships(token, venue.id),
    listPositions(token, venue.id),
    getMe(token),
  ])
  const currentMembership = memberships.find((x) => x.person.id === me.person?.id) ?? null

  const now = new Date()
  const base = `/dashboard/${venue.slug}`
  const timeZone = venue.timezone
  const today = todayIn(now, timeZone)
  const valid = (d: Date) => (Number.isNaN(d.getTime()) ? today : d)

  let start: Date
  let count: number
  let month: number | undefined
  let rangeLabel: string
  let prevHref: string
  let nextHref: string
  let todayHref: string | null

  if (mode === "month") {
    const anchor = valid(m && /^\d{4}-\d{2}$/.test(m) ? new Date(`${m}-01T00:00:00Z`) : today)
    const grid = monthRange(anchor)
    start = grid.start
    count = grid.count
    month = grid.month
    const first = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 1))
    const before = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() - 1, 1))
    const after = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 1))
    rangeLabel = first.toLocaleString("en-GB", { timeZone: "UTC", month: "long", year: "numeric" })
    prevHref = `${base}/schedule?view=month&m=${monthKey(before)}`
    nextHref = `${base}/schedule?view=month&m=${monthKey(after)}`
    todayHref = monthKey(first) === monthKey(today) ? null : `${base}/schedule?view=month`
  } else {
    const requested = valid(w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? new Date(`${w}T00:00:00Z`) : today)
    start = weekStartOf(requested)
    count = 7
    const end = new Date(start.getTime() + 7 * DAY_MS)
    rangeLabel = `${shortDate(start)} – ${shortDate(new Date(end.getTime() - DAY_MS))}`
    prevHref = `${base}/schedule?w=${dayKey(new Date(start.getTime() - 7 * DAY_MS))}`
    nextHref = `${base}/schedule?w=${dayKey(end)}`
    todayHref = dayKey(start) === dayKey(weekStartOf(today)) ? null : `${base}/schedule`
  }

  const window = {
    from: new Date(start.getTime() - DAY_MS).toISOString(),
    to: new Date(start.getTime() + (count + 1) * DAY_MS).toISOString(),
  }
  const [events, shifts, board, tasks] = await Promise.all([
    listEvents(token, venue.id, { ...window, includeCancelled: true }),
    listShifts(token, venue.id, window),
    listShiftBoard(token, venue.id, { ...window, openOnly: true }),
    listTasks(token, venue.id, { includeCompleted: true }).catch(() => []),
  ])

  const days = buildDays({
    start,
    count,
    month,
    now,
    base,
    timeZone,
    events,
    shifts,
    board,
    tasks,
    names: new Map(memberships.map((x) => [x.id, x.person.display_name])),
    roles: new Map(positions.map((p) => [p.id, p.name])),
    currentMembershipId: currentMembership?.id ?? -1,
  })

  const inView = new Date(start.getTime() + (mode === "month" ? 10 : 3) * DAY_MS)
  const weekHref =
    mode === "month" && monthKey(inView) !== monthKey(today) ? `${base}/schedule?w=${dayKey(start)}` : `${base}/schedule`
  const monthHref = `${base}/schedule?view=month&m=${monthKey(inView)}`
  const canCreate = venue.role === "OWNER" || venue.role === "MANAGER"

  return (
    <VenueLayout venueSlug={venue.slug} venueName={venue.name} userRole={venue.role}>
      <div className="page-inner">
        <div className="mb-6 md:mb-8">
          <div className="flex items-center gap-2 mb-1.5">
            <span className="w-[7px] h-[7px] bg-[rgba(0,180,255,0.7)] rotate-45 shadow-[0_0_10px_rgba(0,180,255,0.5)] flex-shrink-0" />
            <span className="text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-[var(--xiv-blue)]">
              {venue.name} &middot; {venue.dataCenter} &middot; {venue.world}
            </span>
          </div>
          <h1 className="page-h1">Schedule</h1>
          <p className="text-[0.95rem] text-muted-foreground mt-[10px] max-w-[620px] leading-[1.6]">
            Events, shifts and tasks on one calendar. This is a prototype of a proposed layout, so you can compare it with the Events,
            Shifts and Tasks pages. {timeZone === "UTC" ? "Times are in Server Time (UTC), because this venue has no timezone set." : `Times are in the venue's timezone, ${timeZone.replaceAll("_", " ")}.`}
          </p>
        </div>

        <ScheduleView
          mode={mode}
          days={days}
          rangeLabel={rangeLabel}
          prevHref={prevHref}
          nextHref={nextHref}
          todayHref={todayHref}
          weekHref={weekHref}
          monthHref={monthHref}
          venueSlug={venue.slug}
          timeZone={timeZone}
          canCreate={canCreate}
          newEventHref={`${base}/events/new`}
          newTaskHref={`${base}/tasks`}
        />
      </div>
    </VenueLayout>
  )
}
