# Shift time corrections design

Managers can fix a shift's recorded time from the day dialog on the Shifts page: move the end of a clocked-out shift, or credit a rostered shift nobody clocked into as worked exactly as scheduled. Both actions already exist in xvm-api. The dashboard has nothing that calls them, so a wrong clock-out or a forgotten clock-in cannot be fixed from the website.

## Context

xvm-api merged both endpoints in #280 (Manager tier, written to the shift audit trail):

- `POST /venues/{venue_id}/shifts/{shift_id}/correct-end` takes `{ended_at, note?}`. The shift must be closed, the new end must be after the clock-in, not in the future, and within the shift length cap. The note is 1 to 150 characters. A paid payroll entry refuses the change with 409 `paid`, a running shift with 409 `shift_open`. An unpaid payroll entry is recalculated. The shift's `auto_closed_at` clears, since the end is no longer an estimate.
- `POST /venues/{venue_id}/shifts/{shift_id}/credit-scheduled` takes no body. It records an approved rostered shift that has ended and has no clock times as worked from its scheduled start to its scheduled end. It refuses a shift that is still pending approval, cancelled, already clocked, or overlapped by another of the member's clocks, and a shift that has not ended yet (422).

The dashboard already has `clockInShift`, `clockOutShift` and `getShiftAudit` in `lib/api/xvm-api.ts`, a PATCH route at `app/api/venues/[venueId]/shifts/[shiftId]/route.ts` that forwards one action per call, and a manager-only day dialog (`components/shift-day-dialog.tsx`) that renders a status badge and action buttons per shift.

## Desired behaviour

All of this is for owners and managers. Staff see no new controls.

- A COMPLETED shift in the day dialog gets an **Edit end** button. It opens a box with the end time as a time-of-day field in the browser's time zone, an optional note, and a line showing the worked time before and after ("Worked 5h 30m, was 4h 00m"). Saving sends the correction and refreshes the page.
- A COMPLETED shift whose end was estimated by the auto-close (`auto_closed_at` is set) shows an **Estimated end** badge, so a manager can spot the rows worth fixing.
- A MISSED shift gets a **Credit as scheduled** button. It asks for confirmation first, stating what will be recorded ("Record <name> as working 20:00 to 23:00?").
- A refusal from xvm-api shows as the server's own sentence and nothing is saved: in the Edit end box for a correction, and as a toast for Credit as scheduled, which follows the clock buttons.

Out of scope: a change-history view, a separate "needs a look" list, any API change, and editing a shift's start time. The audit trail is already written by xvm-api, so a history view can follow without a migration.

## Components

**Client calls** (`lib/api/xvm-api.ts`): `correctShiftEnd(token, venueId, shiftId, endedAt, note?)` and `creditScheduledShift(token, venueId, shiftId)`, written like `clockOutShift`.

**Route** (`app/api/venues/[venueId]/shifts/[shiftId]/route.ts`): the PATCH body becomes a discriminated union. The existing actions are unchanged. New: `{action: "correct-end", endedAt, note?}` and `{action: "credit-scheduled"}`. `endedAt` is validated as an ISO datetime and `note` as 1 to 150 characters when present. The route adds no role check. xvm-api enforces the manager tier, and `xvmApiErrorResponse` already forwards its message and status.

**Shift shape** (`lib/shift-format.ts`, `toShiftRow`): the calendar shift gains `actualStart`, `actualEnd` and `autoClosed` (true when `auto_closed_at` is set), so the dialog can show and edit real times. Nothing else reads these new fields.

**End-time helper** (`lib/shift-end.ts`): a pure function that takes the shift's `actualStart`, a `HH:MM` string and an IANA time zone, and returns the ISO timestamp of the first moment after the start that has that local time. This handles an overnight shift without asking for a date. It returns an error when the time string is not valid. It makes no network calls.

**UI** (`components/`): `CorrectEndButton` and `CreditScheduledButton`, each a small dialog, placed beside `ClockShiftButton` in the day dialog rows. They call the route through the same fetch and refresh pattern `ClockShiftButton` uses. The day dialog renders `CorrectEndButton` for COMPLETED rows and `CreditScheduledButton` for MISSED rows only when `canManage` is true, and the **Estimated end** badge for COMPLETED rows with `autoClosed`.

## Data flow

A manager opens a day, presses **Edit end**, enters a time and an optional note. The helper builds the timestamp from the shift's `actualStart` and the browser time zone. The component PATCHes `{action: "correct-end", endedAt, note}`. The route forwards to xvm-api and returns the updated shift or the server's error. On success the dialog closes and `router.refresh()` reloads the page, so the row shows the new worked time and no estimated badge.

**Credit as scheduled** follows the same path with `{action: "credit-scheduled"}` after the confirmation. The row turns COMPLETED.

## Error handling

- Invalid time text is caught by the helper and shown under the field before any request.
- Every API refusal is shown as returned, in the Edit end box or a toast. The component does not translate or retry.
- A failed request leaves the dialog open with the entered values intact.

## Testing

- Unit tests for the helper: same-day end, overnight roll to the next day, an end equal to the start (it rolls a full day and the server decides whether that is within the cap), invalid time text, and a time zone with a non-whole-hour offset.
- Route tests for the two new actions: each forwards to the right client call, an invalid `endedAt` or an over-long note gives 400, and an xvm-api 409 or 422 passes through with its message.
- `pnpm run lint` and the existing suite stay green.
- A local click-through as a manager: correct a COMPLETED shift's end and see the new hours, credit a MISSED shift and see it turn COMPLETED, and sign in as Staff and see no new buttons.

## Delivery

One PR into `dev` with a single changelog line under Added ("Managers can correct a shift's end time and credit a missed shift from the day dialog on the Shifts page."). The help entry `correct-a-clock-out-or-credit-a-shift` is rewritten afterwards to describe the new buttons.
