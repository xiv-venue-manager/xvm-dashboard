import type { RosterPosition } from "@/lib/api/xvm-api"

export interface PlannedShift {
  starts_at: string
  ends_at: string
  capacity: number
}

export interface PlannedPosition {
  positionId: number
  shifts: PlannedShift[]
}

export function planRosterCopy(source: RosterPosition[], offsetMs: number): PlannedPosition[] {
  return source
    .filter((position) => position.archived_at === null)
    .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
    .map((position) => ({
      positionId: position.position_id,
      shifts: position.shifts
        .filter((shift) => shift.cancelled_at === null)
        .map((shift) => ({
          starts_at: new Date(new Date(shift.starts_at).getTime() + offsetMs).toISOString(),
          ends_at: new Date(new Date(shift.ends_at).getTime() + offsetMs).toISOString(),
          capacity: shift.capacity,
        })),
    }))
}
