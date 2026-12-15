// apps/web/components/shift-day-dialog.tsx
"use client"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { ClockShiftButton } from "@/components/clock-shift-button"
import { CorrectEndButton } from "@/components/correct-end-button"
import { CreditScheduledButton } from "@/components/credit-scheduled-button"
import { DeleteShiftButton } from "@/components/delete-shift-button"
import { OpenShiftChip } from "@/components/open-shift-chip"
import { ClaimedShiftChip } from "@/components/claimed-shift-chip"
import {
  dayKeyFor,
  utcDayKey,
  hourLabelFor,
  statusBadgeClass,
  staffNameOf,
  type CalendarShift,
  type StaffNameLookup,
} from "@/lib/shift-format"
import { browserTimeZone } from "@/lib/local-day"
import { useMounted } from "@/lib/use-mounted"

interface ShiftDayDialogProps {
  date: Date | null
  onOpenChange: (open: boolean) => void
  shifts: CalendarShift[]
  canManage: boolean
  currentMembershipId: number
  venueSlug: string
  staffNames: StaffNameLookup
}

export function ShiftDayDialog({
  date,
  onOpenChange,
  shifts,
  canManage,
  currentMembershipId,
  venueSlug,
  staffNames,
}: ShiftDayDialogProps) {
  const mounted = useMounted()
  const timeZone = mounted ? browserTimeZone() : null

  const open = date !== null
  const dayShifts = date
    ? shifts.filter((s) => dayKeyFor(new Date(s.scheduledStart), timeZone) === utcDayKey(date))
    : []
  const visibleShifts = canManage ? dayShifts : dayShifts.filter((s) => s.membershipId === currentMembershipId)

  const dateLabel = date
    ? date.toLocaleString("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })
    : ""

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{dateLabel}</DialogTitle>
          <DialogDescription>{canManage ? "All shifts scheduled this day" : "Your shifts this day"}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2 max-h-[60vh] overflow-y-auto">
          {visibleShifts.length === 0 && (
            <div className="py-6 text-center text-sm text-muted-foreground">
              {canManage ? "No shifts scheduled for this day." : "You have no shifts this day."}
            </div>
          )}

          {visibleShifts.map((shift) => {
            if (shift.status === "OPEN" && date) {
              return (
                <div
                  key={shift.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--blue-008)] px-3 py-2.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="av-sm flex-shrink-0 border border-dashed border-amber-500/40 bg-amber-500/10 text-amber-400">
                      !
                    </span>
                    <div className="text-sm">
                      <div className="font-medium text-amber-400">
                        Open{shift.roleName ? ` · ${shift.roleName}` : ""}
                        {shift.seatsLeft && shift.seatsLeft > 1 ? ` · ${shift.seatsLeft} seats` : ""}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {hourLabelFor(shift.scheduledStart, timeZone)}–{hourLabelFor(shift.scheduledEnd, timeZone)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    {shift.heldByMe ? (
                      <span className="text-xs text-muted-foreground">You hold a seat</span>
                    ) : (
                      <OpenShiftChip
                        eventShiftId={shift.eventShiftId ?? 0}
                        venueSlug={venueSlug}
                        timeLabel={`${hourLabelFor(shift.scheduledStart, timeZone)}–${hourLabelFor(shift.scheduledEnd, timeZone)}`}
                      />
                    )}
                  </div>
                </div>
              )
            }

            return (
              <div
                key={shift.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--blue-008)] px-3 py-2.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {canManage && (
                    <Avatar className="h-7 w-7 flex-shrink-0">
                      <AvatarImage src={undefined} />
                      <AvatarFallback className="text-[0.62rem] font-bold">
                        {staffNameOf(shift.membershipId, staffNames).slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  )}
                  <div className="min-w-0">
                    {canManage && (
                      <div className="text-sm font-medium truncate">
                        {staffNameOf(shift.membershipId, staffNames)}
                      </div>
                    )}
                    <div className="text-xs text-muted-foreground">
                      {hourLabelFor(shift.scheduledStart, timeZone)}–{hourLabelFor(shift.scheduledEnd, timeZone)}
                      {shift.roleName ? ` · ${shift.roleName}` : ""}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <Badge variant="outline" className={statusBadgeClass[shift.status] ?? ""}>
                    {shift.status}
                  </Badge>
                  {canManage && shift.status === "COMPLETED" && shift.autoClosed && (
                    <Badge variant="outline" className="border-amber-500/20 bg-amber-500/10 text-amber-500">
                      Estimated end
                    </Badge>
                  )}
                  {shift.status === "CLAIMED" ? (
                    <ClaimedShiftChip
                      shiftId={shift.id}
                      venueSlug={venueSlug}
                      timeLabel={`${hourLabelFor(shift.scheduledStart, timeZone)}–${hourLabelFor(shift.scheduledEnd, timeZone)}`}
                      canManage={canManage}
                    />
                  ) : (
                    <>
                      {(canManage || shift.membershipId === currentMembershipId) && shift.status === "SCHEDULED" && (
                        <ClockShiftButton
                          venueSlug={venueSlug}
                          shiftId={shift.id}
                          action="clock-in"
                          staffName={canManage ? staffNameOf(shift.membershipId, staffNames) : "yourself"}
                        />
                      )}
                      {(canManage || shift.membershipId === currentMembershipId) && shift.status === "ACTIVE" && (
                        <ClockShiftButton
                          venueSlug={venueSlug}
                          shiftId={shift.id}
                          action="clock-out"
                          staffName={canManage ? staffNameOf(shift.membershipId, staffNames) : "yourself"}
                        />
                      )}
                      {canManage && timeZone && shift.status === "COMPLETED" && shift.actualStart && shift.actualEnd && (
                        <CorrectEndButton
                          venueSlug={venueSlug}
                          shiftId={shift.id}
                          staffName={staffNameOf(shift.membershipId, staffNames)}
                          actualStart={shift.actualStart}
                          actualEnd={shift.actualEnd}
                          timeZone={timeZone}
                        />
                      )}
                      {canManage && shift.status === "MISSED" && (
                        <CreditScheduledButton
                          venueSlug={venueSlug}
                          shiftId={shift.id}
                          staffName={staffNameOf(shift.membershipId, staffNames)}
                          timeLabel={`${hourLabelFor(shift.scheduledStart, timeZone)} to ${hourLabelFor(shift.scheduledEnd, timeZone)}`}
                        />
                      )}
                      {canManage && (
                        <DeleteShiftButton
                          venueSlug={venueSlug}
                          shiftId={shift.id}
                          hasPayroll={!!shift.payrollEntryId}
                        />
                      )}
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </DialogContent>
    </Dialog>
  )
}
