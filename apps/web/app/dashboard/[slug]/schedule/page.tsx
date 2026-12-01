import { getServerSession } from "next-auth"
import { redirect, notFound } from "next/navigation"
import { authOptions } from "@/lib/auth"
import { resolveMyVenue } from "@/lib/api/venue-access"
import { VenueLayout } from "@/components/venue-layout"
import { ScheduleWeek } from "@/components/schedule-week"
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
import { buildWeek, weekStartOf } from "@/lib/schedule"

const DAY_MS = 24 * 60 * 60 * 1000

function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function shortDate(d: Date): string {
  return d.toLocaleString("en-GB", { timeZone: "UTC", day: "numeric", month: "short" })
}

export default async function SchedulePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ w?: string }>
}) {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect("/auth/signin")

  const { slug } = await params
  const { w } = await searchParams

  const venue = await resolveMyVenue(session.user.id, slug)
  if (!venue) notFound()

  const token = await getValidXvmApiToken(session.user.id)
  if (!token) redirect("/auth/signin")

  const [memberships, positions, me] = await Promise.all([
    listMemberships(token, venue.id),
    listPositions(token, venue.id),
    getMe(token),
  ])
  const currentMembership = memberships.find((m) => m.person.id === me.person?.id) ?? null

  const now = new Date()
  const requested = w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? new Date(`${w}T00:00:00Z`) : now
  const weekStart = weekStartOf(Number.isNaN(requested.getTime()) ? now : requested)
  const weekEnd = new Date(weekStart.getTime() + 7 * DAY_MS)
  const window = { from: new Date(weekStart.getTime() - DAY_MS).toISOString(), to: weekEnd.toISOString() }

  const [events, shifts, board, tasks] = await Promise.all([
    listEvents(token, venue.id, { ...window, includeCancelled: true }),
    listShifts(token, venue.id, window),
    listShiftBoard(token, venue.id, { ...window, openOnly: true }),
    listTasks(token, venue.id, { includeCompleted: true }).catch(() => []),
  ])

  const days = buildWeek({
    weekStart,
    now,
    events,
    shifts,
    board,
    tasks,
    names: new Map(memberships.map((m) => [m.id, m.person.display_name])),
    roles: new Map(positions.map((p) => [p.id, p.name])),
    currentMembershipId: currentMembership?.id ?? -1,
  })

  const thisWeek = dayKey(weekStartOf(now))
  const base = `/dashboard/${venue.slug}`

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
            Events, shifts and tasks on one calendar. This is a read-only prototype of a proposed layout, so you can compare it with the
            Events, Shifts and Tasks pages. Times are Server Time.
          </p>
        </div>

        <ScheduleWeek
          days={days}
          rangeLabel={`${shortDate(weekStart)} – ${shortDate(new Date(weekEnd.getTime() - DAY_MS))}`}
          prevHref={`${base}/schedule?w=${dayKey(new Date(weekStart.getTime() - 7 * DAY_MS))}`}
          nextHref={`${base}/schedule?w=${dayKey(weekEnd)}`}
          todayHref={dayKey(weekStart) === thisWeek ? null : `${base}/schedule`}
          monthHref={`${base}/shifts?view=calendar`}
        />
      </div>
    </VenueLayout>
  )
}
