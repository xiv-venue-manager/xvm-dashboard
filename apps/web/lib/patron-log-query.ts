export type PatronLogFilters = {
  eventId: string
  from: string
  to: string
  character: string
  classification: string
}

export const PATRON_LOG_RESET_QUERY = "?tab=log"

export function patronLogQuery(filters: PatronLogFilters): string {
  const params = new URLSearchParams({ tab: "log" })
  if (filters.eventId) {
    params.set("eventId", filters.eventId)
  } else {
    if (filters.from) params.set("from", filters.from)
    if (filters.to) params.set("to", filters.to)
  }
  if (filters.character) params.set("character", filters.character)
  if (filters.classification !== "all") params.set("classification", filters.classification)
  return `?${params.toString()}`
}
