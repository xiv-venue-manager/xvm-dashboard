"use client"

import { useState, useEffect, useRef } from "react"
import type { MembershipRole } from "@/lib/roles"
import { formatServerTime } from "@/lib/server-time"
import { formatLocalTime, LocalTime } from "@/components/server-time"
import { Button } from "@/components/ui/button"
import { useMounted } from "@/lib/use-mounted"
import { useDensity } from "@/lib/use-density"
import { DensityToggle } from "@/components/density-toggle"
import {
  browserDateOrder,
  dateFormatHint,
  describeRange,
  filterByDates,
  parseTypedDates,
  rangeBounds,
  searchItems,
  timelineQuery,
} from "@/lib/timeline-search"
import { TimelineSearchBar, type SearchMode } from "@/components/timeline-search-bar"

type TimelineFilter = "all" | "sales" | "patrons" | "staff"

interface TimelinePatronData {
  characterName: string | null
  world: string | null
  action: string
  countChange: number | null
  event: { id: string; title: string } | null
  loggedBy: { id: string; name: string | null } | null
}

interface TimelineShiftData {
  staffName: string
  roleName: string
  shiftId: string
}

interface TimelineSaleStaff {
  id?: string
  membershipId?: string
  name: string
  displayName: string | null
  image: string | null
  characters: { characterName: string }[]
  memberships: {
    nickname: string | null
    role: MembershipRole
    customRole: { name: string; color: string } | null
  }[]
}

export type TimelineItem =
  | {
      id: string
      type: "sale"
      timestamp: string
      data: {
        amount: number
        customerName: string | null
        notes: string | null
        service: { id: string; name: string } | null
        event: { id: string; title: string } | null
        staff: TimelineSaleStaff | null
      }
    }
  | {
      id: string
      type: "patron_enter"
      timestamp: string
      data: TimelinePatronData
    }
  | {
      id: string
      type: "patron_exit"
      timestamp: string
      data: TimelinePatronData
    }
  | {
      id: string
      type: "shift_start"
      timestamp: string
      data: TimelineShiftData
    }
  | {
      id: string
      type: "shift_end"
      timestamp: string
      data: TimelineShiftData
    }

interface TimelineFeedProps {
  venueId: string
  initialFilter?: TimelineFilter
}

const filterLabels: Record<TimelineFilter, string> = {
  all: "All",
  sales: "Sales",
  patrons: "Patrons",
  staff: "Staff",
}

function matchesFilter(item: TimelineItem, filter: TimelineFilter): boolean {
  if (filter === "all") return true
  if (filter === "sales") return item.type === "sale"
  if (filter === "patrons") return item.type === "patron_enter" || item.type === "patron_exit"
  if (filter === "staff") return item.type === "shift_start" || item.type === "shift_end"
  return true
}

async function fetchTimeline(venueId: string, query: string, cursor?: string) {
  const params = new URLSearchParams(query)
  if (cursor) params.set("cursor", cursor)

  const res = await fetch("/api/venues/" + venueId + "/timeline?" + params)
  if (!res.ok) return null
  return res.json()
}

export function TimelineFeed({ venueId, initialFilter = "all" }: TimelineFeedProps) {
  const [items, setItems] = useState<TimelineItem[]>([])
  const [filter, setFilter] = useState<TimelineFilter>(initialFilter)
  const [search, setSearch] = useState("")
  const [searchMode, setSearchMode] = useState<SearchMode>("keywords")
  const [dateText, setDateText] = useState("")
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [liveCount, setLiveCount] = useState(0)
  const [density, setDensity] = useDensity()
  const mounted = useMounted()
  const filterRef = useRef(filter)
  useEffect(() => {
    filterRef.current = filter
  }, [filter])

  const dateOrder = search.trim() || dateText.trim() ? browserDateOrder() : "dayFirst"
  const typedInKeywords = search.trim() ? parseTypedDates(search, dateOrder) : null
  const typedInDates = dateText.trim() ? parseTypedDates(dateText, dateOrder) : null
  const typedDates = typedInKeywords ?? typedInDates
  const activeRange = typedDates?.range
  const bounds = rangeBounds(activeRange)
  const query = timelineQuery(filter, bounds)

  useEffect(() => {
    // Resets the spinner/live-count for the in-flight fetchTimeline() call below, not derivable from props/state during render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true)
    setLiveCount(0)
    let stale = false
    fetchTimeline(venueId, query).then((data) => {
      if (stale) return
      if (data) {
        setItems(data.items)
        setNextCursor(data.nextCursor)
        setHasMore(data.hasMore)
      }
      setLoading(false)
    })
    return () => {
      stale = true
    }
  }, [venueId, query])

  // SSE subscription
  useEffect(() => {
    const eventSource = new EventSource("/api/stream/" + venueId)

    eventSource.onmessage = (e) => {
      try {
        const event = JSON.parse(e.data)
        if (event.type === "connected" || event.type === "sale_total") return

        const item: TimelineItem = {
          id: event.id,
          type: event.type,
          timestamp: event.timestamp,
          data: event.data,
        }

        setItems((prev) => [item, ...prev])
        if (matchesFilter(item, filterRef.current)) {
          setLiveCount((c) => c + 1)
        }
      } catch {}
    }

    eventSource.onerror = () => {
      // EventSource auto-reconnects
    }

    return () => eventSource.close()
  }, [venueId])

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return
    setLoadingMore(true)
    const data = await fetchTimeline(venueId, query, nextCursor)
    if (data) {
      setItems((prev) => [...prev, ...data.items])
      setNextCursor(data.nextCursor)
      setHasMore(data.hasMore)
    }
    setLoadingMore(false)
  }

  const formatDay = mounted ? formatLocalTime : formatServerTime
  const filteredItems = items.filter((item) => matchesFilter(item, filter))
  const searching = search.trim() !== "" || !!typedInDates
  const visibleItems = searchItems(filterByDates(filteredItems, activeRange, formatDay), typedInKeywords ? "" : search)

  const grouped = visibleItems.reduce<{ day: string; items: TimelineItem[] }[]>((acc, item) => {
    const day = formatDay(item.timestamp, "dayheader")
    const last = acc[acc.length - 1]
    if (last && last.day === day) last.items.push(item)
    else acc.push({ day, items: [item] })
    return acc
  }, [])

  return (
    <div data-density={density}>
      {/* Filter tabs */}
      <div className="flex items-center gap-3 mb-6 flex-wrap">
        <div className="flex gap-1 bg-[var(--card)] border border-[var(--blue-015)] rounded-full p-1">
          {(Object.keys(filterLabels) as TimelineFilter[]).map((f) => (
            <button
              key={f}
              onClick={() => {
                setFilter(f)
                setLiveCount(0)
              }}
              className={`text-sm font-semibold px-4 py-1.5 rounded-full transition-colors ${
                filter === f
                  ? "bg-[var(--xiv-blue)] text-[var(--xiv-navy)]"
                  : "text-muted-foreground hover:text-foreground hover:bg-[var(--blue-007)]"
              }`}
            >
              {filterLabels[f]}
            </button>
          ))}
        </div>
        {liveCount > 0 && (
          <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
            <span className="xiv-live-dot scale-75" />+{liveCount} live
          </span>
        )}
        <TimelineSearchBar
          mode={searchMode}
          onModeChange={setSearchMode}
          search={search}
          onSearchChange={setSearch}
          dateText={dateText}
          onDateTextChange={setDateText}
        />
        <DensityToggle value={density} onChange={setDensity} />
      </div>
      {searchMode === "dates" && dateText.trim() !== "" && !typedInDates && (
        <p className="text-xs text-muted-foreground mb-3">
          That isn&apos;t a date yet. Try {dateFormatHint(dateOrder)}, or pick days from the calendar.
        </p>
      )}
      {searching && !loading && (
        <p className="text-xs text-muted-foreground mb-3">
          {activeRange?.from
            ? `${visibleItems.length} ${visibleItems.length === 1 ? "match" : "matches"} for ${
                describeRange(typedDates?.range)
              }${hasMore ? " so far. Load more for the rest." : "."}`
            : `${visibleItems.length} ${visibleItems.length === 1 ? "match" : "matches"} in the ${filteredItems.length} loaded entries${
                hasMore ? ". Load more to search further back." : "."
              }`}
        </p>
      )}

      {/* Timeline */}
      {loading ? (
        <div className="text-center py-12 text-muted-foreground">Loading…</div>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-xl border border-[var(--blue-018)] bg-[var(--card)] py-12 text-center">
          <p className="text-sm text-muted-foreground">
            {searching
              ? "Nothing matches in the loaded entries."
              : `No activity yet.${filter !== "all" ? " Try a different filter." : ""}`}
          </p>
          {searching && hasMore && (
            <Button variant="outline" className="mt-4" onClick={loadMore} disabled={loadingMore}>
              {loadingMore ? "Loading…" : "Load more"}
            </Button>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--blue-018)] bg-[var(--card)] overflow-hidden">
          <div className="py-2">
            {density === "compact"
              ? visibleItems.map((item, idx) => (
                  <TimelineRow key={item.id} item={item} isLast={idx === visibleItems.length - 1} withDate />
                ))
              : grouped.map(({ day, items: dayItems }) => (
                  <div key={day}>
                    <div className="tl-day">{day}</div>
                    {dayItems.map((item, idx) => (
                      <TimelineRow key={item.id} item={item} isLast={idx === dayItems.length - 1} />
                    ))}
                  </div>
                ))}
          </div>

          {hasMore && (
            <div className="text-center py-4 border-t border-[var(--blue-008)]">
              <Button variant="outline" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? "Loading…" : "Load more"}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function TimelineRow({ item, isLast, withDate = false }: { item: TimelineItem; isLast: boolean; withDate?: boolean }) {
  const timeEl = <LocalTime date={item.timestamp} formatStr={withDate ? "datetime" : "time"} />

  if (item.type === "sale") {
    const { amount, customerName, service, staff } = item.data
    return (
      <div className={`tl-item${isLast ? " last" : ""}`}>
        <div className="tl-time">{timeEl}</div>
        <div className="tl-node em">
          <div className="tl-title">
            <strong>Sale logged</strong>
            {service && <> — {service.name}</>} <span className="gil">{Number(amount).toLocaleString("en-US")} gil</span>
          </div>
          {(customerName || staff?.name) && (
            <div className="tl-desc">
              {customerName && <>{customerName}</>}
              {staff?.name && (
                <>
                  {customerName ? " · " : ""}by {staff.name}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    )
  }

  // Shift events
  if (item.type === "shift_start" || item.type === "shift_end") {
    const { staffName, roleName } = item.data
    const isStart = item.type === "shift_start"
    return (
      <div className={`tl-item${isLast ? " last" : ""}`}>
        <div className="tl-time">{timeEl}</div>
        <div className="tl-node">
          <div className="tl-title">
            <strong>{staffName ?? "Staff"}</strong> {isStart ? "clocked in" : "clocked out"}
            {roleName ? <span className="text-muted-foreground font-normal"> — {roleName}</span> : null}
          </div>
        </div>
      </div>
    )
  }

  const { characterName, world } = item.data
  const isEnter = item.type === "patron_enter"

  return (
    <div className={`tl-item${isLast ? " last" : ""}`}>
      <div className="tl-time">{timeEl}</div>
      <div className={`tl-node${isEnter ? "" : " am"}`}>
        <div className="tl-title">
          <strong>{characterName ? String(characterName) : "Unknown"}</strong>
          {world ? <span className="text-muted-foreground font-normal"> · {String(world)}</span> : null}{" "}
          {isEnter ? "entered the venue" : "left the venue"}
        </div>
      </div>
    </div>
  )
}
