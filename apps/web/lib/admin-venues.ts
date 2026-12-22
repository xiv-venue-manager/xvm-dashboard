const VENUE_REF = /^[A-Za-z0-9_-]{1,64}$/

export function isVenueRef(value: string): boolean {
  return VENUE_REF.test(value)
}

export function removalConfirmed(typed: string, venueId: string): boolean {
  return venueId !== "" && typed.trim() === venueId
}

export function minutesLeft(endsAt: string, now: number): number {
  return Math.max(0, Math.ceil((Date.parse(endsAt) - now) / 60000))
}
