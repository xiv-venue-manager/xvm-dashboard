# Admin venue controls

**Goal:** A platform admin can open and end helper sessions, suspend, lift and remove a venue, and revoke a key, from the dashboard's admin area. This is the first of two pieces of xvm-dashboard#470. The second, acting at the venue under a helper key with a banner, follows in its own PR.

**API:** xvm-api#309 (merged to `dev`, plan in `docs/superpowers/plans/2026-12-18-helper-sessions.md` in that repo). Every route here needs the caller's `platform_admin` scope and no standing at the venue.

Status: designed 2026-12-19.

## Decisions

1. **Controls first, acting at the venue second.** The admin page works on its own and carries none of the risk of changing how the dashboard picks a venue and a key.
2. **No admin venue list exists in the API.** The only venue lists are public and show active venues. A deactivated or suspended venue, the kind an admin lifts or removes, cannot be browsed. The page takes a venue id or slug, and an xvm-api issue asks for `GET /admin/venues`.
3. **A session's key is shown once.** The page holds it in memory, never stores it, and never logs it.
4. **Removal asks for the venue's id.** The API only refuses an active venue, so the page adds the typed confirmation. It asks for the id, not the name, because a deactivated or suspended venue is not in any public list and its name may be unknown.

## Pieces

- **Contract copy.** `lib/api/contract/openapi.json` is copied from xvm-api `dev`, `SOURCE.md` names the commit, and the contract test passes.
- **API client.** One typed function per route in `lib/api/xvm-api.ts`, in the style of the existing admin ones, taking the admin's own token:
  - open, list and close a helper session
  - suspend and lift a suspension
  - remove a venue
  - revoke a credential
- **Route handlers.** Under `app/api/admin/`, each behind `requirePlatformAdmin()` and `withRateLimit`, with the body checked by zod and API errors passed through `xvmApiErrorResponse`. The key returned by opening a session passes straight back to the page.
- **Page.** `/admin/venues`, and a card for it on the admin home.
  - A box takes a venue id or slug and shows the venue's name when it resolves.
  - Actions on that venue: open a helper session (standing and reason), suspend (reason), lift, and remove (typed id).
  - A table of live sessions, with an end button on each row.
  - The key appears once with a copy button and a notice that it will not be shown again.
  - The API's 409 messages read as plain text: `venue_suspended`, already suspended, not suspended, still active.
- **Labels.** The activity page learns the source `support` and the module `platform`, and notifications learn `support.session_opened`, `venue.suspended` and `venue.suspension_lifted`. If this reaches into many files, it moves to the second PR.

## Tests

- Each route handler: refuses a signed-out caller, refuses a caller without `platform_admin`, rejects a bad body, and passes the API's errors and status through.
- The client functions are covered by the contract test.
- The page's id check, the removal confirmation and the minutes-left rule are tested as small pure helpers. The once-only key display and the page's flows are checked by hand in the browser.

## Out of scope

- Acting at a venue under a helper key, the "helping" banner, and the venue and token resolution changes that needs. This is the second PR.
- An admin venue list and suspension state. These need an xvm-api route.
- Demoting an admin. If the dashboard ever does it, it clears the flag and revokes the person's live keys in one action (xvm-api#309).
