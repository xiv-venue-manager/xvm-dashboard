import { EVENT_LIST_WINDOW_MS, getEventRoster, listEvents } from "@/lib/api/xvm-api"

const MAX_SOURCES = 10
const READ_BATCH = 10

export interface CopySource {
  id: number
  title: string
  startsAt: string
  positions: number
  shifts: number
}

export async function listCopySources(token: string, xvmApiVenueId: string, eventId: number): Promise<CopySource[]> {
  const now = Date.now()
  const events = await listEvents(token, xvmApiVenueId, {
    from: new Date(now - EVENT_LIST_WINDOW_MS / 2).toISOString(),
    to: new Date(now + EVENT_LIST_WINDOW_MS / 2).toISOString(),
  })
  const candidates = events
    .filter((event) => event.id !== null && event.id !== eventId && event.cancelled_at === null)
    .sort((a, b) => {
      const aStarted = Date.parse(a.starts_at) <= now
      const bStarted = Date.parse(b.starts_at) <= now
      if (aStarted !== bStarted) return aStarted ? -1 : 1
      return aStarted ? Date.parse(b.starts_at) - Date.parse(a.starts_at) : Date.parse(a.starts_at) - Date.parse(b.starts_at)
    })

  const sources: CopySource[] = []
  for (let i = 0; i < candidates.length && sources.length < MAX_SOURCES; i += READ_BATCH) {
    const batch = await Promise.all(
      candidates.slice(i, i + READ_BATCH).map(async (event) => {
        const roster = (await getEventRoster(token, xvmApiVenueId, event.id as number)).filter(
          (position) => position.archived_at === null
        )
        return {
          id: event.id as number,
          title: event.title,
          startsAt: event.starts_at,
          positions: roster.length,
          shifts: roster.reduce((sum, position) => sum + position.shifts.filter((s) => s.cancelled_at === null).length, 0),
        }
      })
    )
    sources.push(...batch.filter((source) => source.positions > 0))
  }
  return sources.slice(0, MAX_SOURCES)
}
