# Copy a roster from another event

## Why

Partake-synced events (every TFA event) are standalone rows with no recurrence rule, so a roster built for one night cannot be carried to the next. "Apply to future occurrences" only works on website series and xvm-api refuses anything else. Managers rebuild the same positions and shifts by hand each time.

## Scope

A manager opens an event with an empty roster, picks another event at the same venue that has a roster, and copies it over. Positions and non-cancelled shifts copy, and shift times move by the gap between the two events' start times. Seats and the people in them do not copy. This mirrors xvm-api's `copy_roster` (series promotion, #267).

Out of scope: auto-copy when Partake imports an event (needs a hook in the xvm-api sync, written up for Allegro separately) and an atomic server endpoint (same).

## No API change

Uses endpoints that already exist: `GET /events/{id}/roster`, `POST /events/{id}/positions`, `POST /events/{id}/positions/{id}/shifts`. The copy is a run of separate calls, not one transaction, so a failure midway leaves a partial roster. The route is safe to call again: positions already on the target are reused, not duplicated, and a position that already has shifts is left alone. The UI hides the control once the target has a roster, so after a partial failure the notice says how many failed and the rest are added by hand.

## Steps

1. **`lib/event-roster-copy.ts`** (pure): `planRosterCopy(sourceRoster, sourceStart, targetStart)` returns `[{ positionId, sortOrder, shifts: [{ starts_at, ends_at, capacity }] }]`. Skips archived positions and cancelled shifts, offsets each shift by `targetStart - sourceStart`, keeps capacity. Vitest first: archived position skipped, cancelled shift skipped, offset forward and backward, empty source gives an empty plan.
2. **`addEventPosition`** in `lib/api/xvm-api.ts`: return the created row's id if the 201 body carries it, otherwise re-read the roster and match on `position_id`. Check the response schema in xvm-api's `routers/roster.py` first.
3. **`POST /api/venues/[venueId]/events/[eventId]/roster/copy-from`** with `{ sourceEventId }`, via `withVenueAction` like `apply-to-future`. Guards: source and target belong to this venue, the source has a live roster, the target is not cancelled or archived. Returns `{ positions, shifts, skipped, failed }`. Route test beside it, same pattern as `apply-to-future/route.test.ts`.
4. **Event page** (`app/dashboard/[slug]/events/[eventId]/page.tsx`): for managers on an event whose roster is empty, list candidate sources: other events in the existing 59-day window, rosters read in parallel, keeping those with at least one live position. Pass `{ id, title, startsAt, positions, shifts }[]` down.
5. **`components/event-roster.tsx`**: when `canManage`, the roster is empty and there are candidates, show a source select and a confirm-guarded "Copy roster" button next to "Add position". Reuse `confirmable`, the notice line and `router.refresh()`. The notice reads "Copied 7 positions and 14 shifts." with a failure note if any call failed.
6. **Docs**: one line in `app/guide/events/page.tsx` (it currently describes series copy only), a `CHANGELOG.md` entry, and `docs/SHARED_ASSETS.md` if `planRosterCopy` is reusable.

## Verify

`pnpm typecheck`, `pnpm run lint`, `vitest run`, then a live check against the local stack (`docs/LOCAL_DEV.md`): copy a populated event onto an empty one and confirm positions and shifts land at the shifted times with no seats, copy again and confirm nothing duplicates, and break one call to confirm the partial-failure message.
