"use client"

import { useRef, useState } from "react"
import { CalendarDays, Search, X } from "lucide-react"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import {
  browserDateOrder,
  dateFormatHint,
  describeRange,
  formatPickedDates,
  parseTypedDates,
} from "@/lib/timeline-search"

export type SearchMode = "keywords" | "dates"

function Chip({ label, onClear, clearLabel }: { label: string; onClear: () => void; clearLabel: string }) {
  return (
    <span className="flex items-center gap-1 rounded-full border border-[var(--blue-015)] bg-[var(--card)] py-1 pl-3 pr-1.5 text-xs text-muted-foreground">
      {label}
      <button
        type="button"
        aria-label={clearLabel}
        onClick={onClear}
        className="rounded-full p-0.5 hover:bg-[var(--blue-007)] hover:text-foreground"
      >
        <X className="size-3" />
      </button>
    </span>
  )
}

export function TimelineSearchBar({
  mode,
  onModeChange,
  search,
  onSearchChange,
  dateText,
  onDateTextChange,
}: {
  mode: SearchMode
  onModeChange: (mode: SearchMode) => void
  search: string
  onSearchChange: (search: string) => void
  dateText: string
  onDateTextChange: (dateText: string) => void
}) {
  const [calendarOpen, setCalendarOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const keywords = mode === "keywords"
  const order = !keywords || dateText.trim() ? browserDateOrder() : "dayFirst"
  const picked = dateText.trim() ? parseTypedDates(dateText, order)?.range : undefined
  const pickedLabel = describeRange(picked)
  const boxClass =
    "h-[42px] w-full rounded-[var(--radius-md)] border border-[var(--blue-015)] bg-[var(--card)] pl-[78px] pr-3.5 text-[0.88rem] outline-none transition-colors placeholder:text-[var(--fg-faint)] focus:border-[var(--blue-035)] focus-visible:border-[var(--blue-035)]"
  const modes = [
    { value: "keywords" as const, label: "Search by keyword", Icon: Search },
    { value: "dates" as const, label: "Search by date", Icon: CalendarDays },
  ]

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <div ref={boxRef} className="relative flex w-full min-w-[240px] max-w-[340px] flex-1 items-center">
        <div role="group" aria-label="Search by" className="absolute left-1.5 z-10 flex items-center gap-0.5">
          {modes.map(({ value, label, Icon }) => (
            <button
              key={value}
              type="button"
              title={label}
              aria-label={label}
              aria-pressed={mode === value}
              onClick={() => {
                onModeChange(value)
                if (value === "dates") setCalendarOpen(true)
              }}
              className={`flex size-8 items-center justify-center rounded-md transition-colors ${
                mode === value
                  ? "bg-[var(--blue-010)] text-[var(--xiv-blue)]"
                  : "text-[var(--fg-faint)] hover:bg-[var(--blue-007)] hover:text-[var(--xiv-blue)]"
              }`}
            >
              <Icon className="size-4" />
            </button>
          ))}
        </div>
        {keywords ? (
          <input
            type="search"
            aria-label="Search the timeline"
            placeholder="Search the timeline…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className={boxClass}
          />
        ) : (
          <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
            <PopoverAnchor asChild>
              <input
                type="text"
                aria-label="Dates"
                autoComplete="off"
                placeholder={dateFormatHint(order)}
                value={dateText}
                onChange={(e) => onDateTextChange(e.target.value)}
                onFocus={() => setCalendarOpen(true)}
                onClick={() => setCalendarOpen(true)}
                className={boxClass}
              />
            </PopoverAnchor>
            <PopoverContent
              align="start"
              className="w-auto p-0"
              onOpenAutoFocus={(e) => e.preventDefault()}
              onInteractOutside={(e) => {
                if (boxRef.current?.contains(e.target as Node)) e.preventDefault()
              }}
            >
              <Calendar
                mode="range"
                selected={picked}
                defaultMonth={picked?.from}
                onSelect={(range) => {
                  onDateTextChange(formatPickedDates(range, order))
                  if (range?.from && range.to && range.to.getTime() !== range.from.getTime()) setCalendarOpen(false)
                }}
              />
              <div className="flex items-center justify-between border-t border-[var(--blue-008)] px-3 py-2 text-xs text-muted-foreground">
                <span>Click a day, then another for a range.</span>
                {dateText.trim() !== "" && (
                  <button type="button" onClick={() => onDateTextChange("")} className="text-[var(--xiv-blue)] hover:underline">
                    Clear
                  </button>
                )}
              </div>
            </PopoverContent>
          </Popover>
        )}
      </div>

      {!keywords && search.trim() !== "" && (
        <Chip label={`“${search.trim()}”`} clearLabel="Clear keywords" onClear={() => onSearchChange("")} />
      )}
      {keywords && pickedLabel && <Chip label={pickedLabel} clearLabel="Clear dates" onClear={() => onDateTextChange("")} />}
    </div>
  )
}
