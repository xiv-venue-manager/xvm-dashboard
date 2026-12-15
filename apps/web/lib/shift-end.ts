import { localDayKey } from "./local-day"

const TIME_OF_DAY = /^([01]\d|2[0-3]):([0-5]\d)$/

function offsetMs(instant: Date, timeZone: string): number {
  const asIfUtc = new Date(instant.toLocaleString("en-US", { timeZone: "UTC" }))
  const asIfZoned = new Date(instant.toLocaleString("en-US", { timeZone }))
  return asIfZoned.getTime() - asIfUtc.getTime()
}

function wallTimeToUtc(day: string, time: string, timeZone: string): Date {
  const guess = new Date(`${day}T${time}:00.000Z`)
  const first = new Date(guess.getTime() - offsetMs(guess, timeZone))
  return new Date(guess.getTime() - offsetMs(first, timeZone))
}

function nextDay(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

export function endAfterStart(startIso: string, time: string, timeZone: string): Date | null {
  if (!TIME_OF_DAY.test(time)) return null
  const start = new Date(startIso)
  if (Number.isNaN(start.getTime())) return null
  const startDay = localDayKey(start, timeZone)
  for (const day of [startDay, nextDay(startDay)]) {
    const candidate = wallTimeToUtc(day, time, timeZone)
    if (candidate.getTime() > start.getTime()) return candidate
  }
  return null
}

export function formatWorked(startIso: string, endIso: string): string {
  const minutes = Math.floor((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000)
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`
}
