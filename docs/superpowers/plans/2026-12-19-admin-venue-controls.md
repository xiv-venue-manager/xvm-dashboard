# Admin venue controls Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A platform admin can open and end helper sessions, suspend, lift and remove a venue, and revoke a key, from `/admin/venues`.

**Architecture:** One typed client function per xvm-api route in `lib/api/xvm-api.ts`. Thin Next route handlers under `app/api/admin/` behind `requirePlatformAdmin()` and `withRateLimit`, in the style of `app/api/admin/help/entries/[slug]/video/route.ts`. A client page at `app/admin/venues/page.tsx` that calls those handlers. The pure rules (id check, removal confirmation, minutes left) live in `lib/admin-venues.ts`.

**Tech Stack:** Next.js (read `node_modules/next/dist/docs/` before using any Next API this plan does not already show), TypeScript, zod, vitest, shadcn-style components in `components/ui`.

**Spec:** `docs/superpowers/specs/2026-12-19-admin-venue-controls-design.md`. xvm-api side: `docs/superpowers/plans/2026-12-18-helper-sessions.md` in xvm-api.

**Conventions for every task:** no code comments, no em dashes in any text. Never push without being asked. `pnpm run lint` is part of verification.

**Where to work:** the repo's CLAUDE.md puts every real code change in its own git worktree. The branch is `feat/admin-venue-controls`, based on `dev`, and it already holds the spec and this plan. Before Task 1, switch the main checkout back to `dev` (`git -C ~/xvm-dashboard switch dev`), then create the worktree on that branch with `superpowers:using-git-worktrees`, for example `git -C ~/xvm-dashboard worktree add ~/xvm-dashboard-admin-venues feat/admin-venue-controls`. Run `pnpm install` there. Every command below runs from `<worktree>/apps/web` unless stated, and "cd ~/xvm-dashboard" in a commit step means the worktree root.

---

## File structure

- Modify `lib/api/contract/openapi.json`, `lib/api/contract/SOURCE.md`: contract copy refreshed from xvm-api `dev`.
- Modify `lib/api/xvm-api.ts`: types and seven functions appended at the end, plus three notification kinds.
- Create `lib/api/xvm-api-venue-controls.test.ts`: method, path and body of each function.
- Create `lib/admin-venues.ts` and `lib/admin-venues.test.ts`: pure rules.
- Create route handlers and tests:
  - `app/api/admin/venues/lookup/route.ts`
  - `app/api/admin/venues/[venueId]/route.ts` (DELETE)
  - `app/api/admin/venues/[venueId]/helper-sessions/route.ts` (POST)
  - `app/api/admin/venues/[venueId]/suspension/route.ts` (PUT, DELETE)
  - `app/api/admin/helper-sessions/route.ts` (GET)
  - `app/api/admin/helper-sessions/[sessionId]/close/route.ts` (POST)
  - `app/api/admin/credentials/[credentialId]/revoke/route.ts` (POST)
- Create `app/admin/venues/page.tsx`: the page.
- Modify `app/admin/page.tsx` and `app/admin/page.test.ts`: the card.
- Modify `lib/activity-log.ts` and `lib/activity-log.test.ts`: the `platform` module and the `support` source.

One deviation from the spec: removal asks for the venue's id, not its name. A deactivated or suspended venue is not in any public list, so its name may be unknown to the page, and the id is always known. Task 1 amends the spec to say so.

---

### Task 1: Refresh the contract copy and amend the spec

**Files:**
- Modify: `lib/api/contract/openapi.json`
- Modify: `lib/api/contract/SOURCE.md`
- Modify: `docs/superpowers/specs/2026-12-19-admin-venue-controls-design.md`

- [ ] **Step 1: Fetch xvm-api and copy the contract**

```bash
cd ~/xvm-api && git fetch -q origin
git show origin/dev:contract/openapi.json > ~/xvm-dashboard/apps/web/lib/api/contract/openapi.json
git rev-parse --short origin/dev
```

Expected: a short commit hash (it was `481b988` when this plan was written). Use whatever it prints in the next step.

- [ ] **Step 2: Update SOURCE.md**

Replace the first paragraph of `lib/api/contract/SOURCE.md` so it reads (with the hash from step 1):

```markdown
`openapi.json` is a copy of `contract/openapi.json` from xiv-venue-manager/xvm-api at commit `481b988` on `dev`, which includes helper sessions and venue suspension (#309).
```

Keep the rest of the file as it is.

- [ ] **Step 3: Amend the spec**

In `docs/superpowers/specs/2026-12-19-admin-venue-controls-design.md`, replace decision 4 with:

```markdown
4. **Removal asks for the venue's id.** The API only refuses an active venue, so the page adds the typed confirmation. It asks for the id, not the name, because a deactivated or suspended venue is not in any public list and its name may be unknown.
```

and in the Pieces list, in the page bullet, replace "and remove (typed name)" with "and remove (typed id)". Replace the last bullet of the Tests section with:

```markdown
- The page's id check, the removal confirmation and the minutes-left rule are tested as small pure helpers. The once-only key display and the page's flows are checked by hand in the browser.
```

- [ ] **Step 4: Run the contract test**

Run: `pnpm exec vitest run lib/api/xvm-api.contract.test.ts`
Expected: PASS. If it reports drift in interfaces this plan does not touch, that drift came from API changes since `b1714cf`. Fix the mirror in `lib/api/xvm-api.ts` or record it in `KNOWN_DRIFT` in the test, with a line saying why, then re-run.

- [ ] **Step 5: Commit**

```bash
cd ~/xvm-dashboard && git add apps/web/lib/api/contract docs/superpowers/specs && git commit -m "Refresh the xvm-api contract copy

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 2: API client functions

**Files:**
- Create: `lib/api/xvm-api-venue-controls.test.ts`
- Modify: `lib/api/xvm-api.ts` (append; and the `NotificationKind` union near line 2425)

- [ ] **Step 1: Write the failing test**

Create `lib/api/xvm-api-venue-controls.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest"

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv("XVM_API_BASE_URL", "http://xvm.test")
  vi.stubGlobal("fetch", vi.fn())
})

type Call = readonly [string, readonly unknown[], string, string, unknown]

const calls: Call[] = [
  ["openHelperSession", ["ven_1", { standing: "view", reason: "Look" }], "POST", "/admin/venues/ven_1/helper-sessions", { standing: "view", reason: "Look" }],
  ["listHelperSessions", [], "GET", "/admin/helper-sessions", undefined],
  ["closeHelperSession", [4], "POST", "/admin/helper-sessions/4/close", undefined],
  ["suspendVenue", ["ven_1", { reason: "Why" }], "PUT", "/admin/venues/ven_1/suspension", { reason: "Why" }],
  ["liftVenueSuspension", ["ven_1"], "DELETE", "/admin/venues/ven_1/suspension", undefined],
  ["removeVenue", ["ven_1"], "DELETE", "/admin/venues/ven_1", undefined],
  ["adminRevokeCredential", [9], "POST", "/admin/credentials/9/revoke", undefined],
]

describe("venue controls client", () => {
  it.each(calls)("%s sends the right request with the admin's token", async (name, args, method, path, body) => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    const mod = (await import("./xvm-api")) as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>
    await mod[name]("tok", ...args)
    const [url, init] = vi.mocked(fetch).mock.calls[0]
    const sent = init as RequestInit
    expect(url).toBe(`http://xvm.test${path}`)
    expect(sent.method ?? "GET").toBe(method)
    expect(sent.headers).toMatchObject({ Authorization: "Bearer tok" })
    expect(sent.body).toBe(body === undefined ? undefined : JSON.stringify(body))
  })

  it("throws an XvmApiError carrying the refusal when xvm-api answers 409", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ detail: "This venue is already suspended." }), { status: 409 }))
    const { suspendVenue, XvmApiError, xvmErrorMessage } = await import("./xvm-api")
    const err = await suspendVenue("tok", "ven_1", { reason: "Why" }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(XvmApiError)
    expect(xvmErrorMessage(err as InstanceType<typeof XvmApiError>)).toBe("This venue is already suspended.")
  })
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `pnpm exec vitest run lib/api/xvm-api-venue-controls.test.ts`
Expected: FAIL, the functions are not exported (`mod[name] is not a function`).

- [ ] **Step 3: Add the three notification kinds**

In `lib/api/xvm-api.ts`, in the `NotificationKind` union, after `| "venue.opened"` add:

```ts
  | "venue.suspended"
  | "venue.suspension_lifted"
  | "support.session_opened"
```

- [ ] **Step 4: Append the types and functions**

Append to the end of `lib/api/xvm-api.ts`:

```ts
// ── Venue controls (platform admin) ────────────────────────────

export type HelperStanding = "view" | "manager"

export interface HelperSessionCreate {
  standing: HelperStanding
  reason: string
}

export interface HelperSessionRow {
  id: number
  venue_id: string
  opened_by_person_id: number | null
  standing: HelperStanding
  reason: string
  opened_at: string
  ends_at: string
  closed_at: string | null
}

export interface HelperSessionOpened {
  session: HelperSessionRow
  secret: string
}

export interface VenueSuspensionCreate {
  reason: string
}

export async function openHelperSession(
  personToken: string,
  venueId: string,
  data: HelperSessionCreate
): Promise<HelperSessionOpened> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<HelperSessionOpened>(
    `/admin/venues/${venueId}/helper-sessions`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function listHelperSessions(personToken: string): Promise<HelperSessionRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<HelperSessionRow[]>("/admin/helper-sessions", {}, personToken)
}

export async function closeHelperSession(personToken: string, sessionId: number): Promise<HelperSessionRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<HelperSessionRow>(`/admin/helper-sessions/${sessionId}/close`, { method: "POST" }, personToken)
}

export async function suspendVenue(personToken: string, venueId: string, data: VenueSuspensionCreate): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(
    `/admin/venues/${venueId}/suspension`,
    { method: "PUT", body: JSON.stringify(data) },
    personToken
  )
}

export async function liftVenueSuspension(personToken: string, venueId: string): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/admin/venues/${venueId}/suspension`, { method: "DELETE" }, personToken)
}

export async function removeVenue(personToken: string, venueId: string): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/admin/venues/${venueId}`, { method: "DELETE" }, personToken)
}

export async function adminRevokeCredential(personToken: string, credentialId: number): Promise<Credential> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<Credential>(`/admin/credentials/${credentialId}/revoke`, { method: "POST" }, personToken)
}
```

- [ ] **Step 5: Run the tests**

Run: `pnpm exec vitest run lib/api/xvm-api-venue-controls.test.ts lib/api/xvm-api.contract.test.ts`
Expected: PASS. If the contract test lists `HelperSessionRow`, `HelperSessionOpened`, `HelperSessionCreate` or `VenueSuspensionCreate` as unmapped, the contract copy from Task 1 is missing them: re-do Task 1. If it reports an enum drift on `standing`, record it in `KNOWN_DRIFT` with the reason.

- [ ] **Step 6: Commit**

```bash
cd ~/xvm-dashboard && git add apps/web/lib/api && git commit -m "Add the xvm-api calls for helper sessions and venue controls

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 3: The pure rules

**Files:**
- Create: `lib/admin-venues.ts`
- Create: `lib/admin-venues.test.ts`

- [ ] **Step 1: Write the failing test**

Create `lib/admin-venues.test.ts`:

```ts
import { describe, it, expect } from "vitest"
import { isVenueRef, minutesLeft, removalConfirmed } from "./admin-venues"

describe("isVenueRef", () => {
  it("accepts an id or a slug", () => {
    expect(isVenueRef("ven_a1b2c3d4e5f6g7h8")).toBe(true)
    expect(isVenueRef("velvet-chord")).toBe(true)
  })

  it("refuses an empty value, spaces, slashes and anything too long", () => {
    for (const value of ["", " ", "a b", "a/b", "../x", "a".repeat(65)]) expect(isVenueRef(value)).toBe(false)
  })
})

describe("removalConfirmed", () => {
  it("needs the exact id, ignoring surrounding spaces", () => {
    expect(removalConfirmed("ven_1", "ven_1")).toBe(true)
    expect(removalConfirmed("  ven_1 ", "ven_1")).toBe(true)
  })

  it("refuses anything else, and refuses when there is no id", () => {
    expect(removalConfirmed("ven_2", "ven_1")).toBe(false)
    expect(removalConfirmed("", "ven_1")).toBe(false)
    expect(removalConfirmed("", "")).toBe(false)
  })
})

describe("minutesLeft", () => {
  const now = Date.parse("2026-12-19T12:00:00Z")

  it("rounds a part minute up", () => {
    expect(minutesLeft("2026-12-19T12:41:10Z", now)).toBe(42)
  })

  it("is zero once the session has ended", () => {
    expect(minutesLeft("2026-12-19T11:59:00Z", now)).toBe(0)
  })
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `pnpm exec vitest run lib/admin-venues.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Write the implementation**

Create `lib/admin-venues.ts`:

```ts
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
```

- [ ] **Step 4: Run it to see it pass**

Run: `pnpm exec vitest run lib/admin-venues.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
cd ~/xvm-dashboard && git add apps/web/lib/admin-venues.ts apps/web/lib/admin-venues.test.ts && git commit -m "Add the rules for the admin venue page

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Helper session routes

**Files:**
- Create: `app/api/admin/venues/[venueId]/helper-sessions/route.ts` and `route.test.ts`
- Create: `app/api/admin/helper-sessions/route.ts` and `route.test.ts`
- Create: `app/api/admin/helper-sessions/[sessionId]/close/route.ts` and `route.test.ts`

- [ ] **Step 1: Write the failing test for opening**

Create `app/api/admin/venues/[venueId]/helper-sessions/route.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

const m = vi.hoisted(() => ({ gate: vi.fn(), open: vi.fn() }))

vi.mock("@/lib/admin-access", () => ({ requirePlatformAdmin: m.gate }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  openHelperSession: m.open,
}))

import { POST } from "./route"
import { XvmApiError } from "@/lib/api/xvm-api"

const call = (body: unknown, venueId = "ven_1") =>
  (POST as unknown as (r: Request, c: unknown) => Promise<Response>)(
    new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ venueId }) }
  )
const valid = { standing: "manager", reason: "Stuck shift at close" }
const opened = { session: { id: 3, venue_id: "ven_1" }, secret: "xvm_secret" }

beforeEach(() => {
  vi.clearAllMocks()
  m.gate.mockResolvedValue({ error: null, userId: "u1", token: "tok" })
})

describe("POST /api/admin/venues/[venueId]/helper-sessions", () => {
  it("returns the gate's response and calls nothing for a non-admin", async () => {
    m.gate.mockResolvedValue({ error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) })
    expect((await call(valid)).status).toBe(403)
    expect(m.open).not.toHaveBeenCalled()
  })

  it("treats a malformed venue id as not found", async () => {
    expect((await call(valid, "a/b")).status).toBe(404)
    expect(m.open).not.toHaveBeenCalled()
  })

  it("rejects a bad body without calling the API", async () => {
    for (const body of [
      { ...valid, standing: "owner" },
      { ...valid, reason: "" },
      { ...valid, reason: "   " },
      { ...valid, reason: "x".repeat(501) },
      { ...valid, extra: 1 },
    ]) {
      expect((await call(body)).status).toBe(400)
    }
    expect(m.open).not.toHaveBeenCalled()
  })

  it("opens the session with the admin's token and never lets the key be cached", async () => {
    m.open.mockResolvedValue(opened)
    const res = await call({ standing: "view", reason: "  Showing a new owner around  " })
    expect(res.status).toBe(201)
    expect(res.headers.get("Cache-Control")).toBe("no-store")
    expect(await res.json()).toEqual(opened)
    expect(m.open).toHaveBeenCalledWith("tok", "ven_1", { standing: "view", reason: "Showing a new owner around" })
  })

  it("passes xvm-api's refusal through with its status", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    m.open.mockRejectedValue(new XvmApiError(404, JSON.stringify({ detail: "No such venue." })))
    const res = await call(valid)
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe("No such venue.")
  })
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `pnpm exec vitest run 'app/api/admin/venues/[venueId]/helper-sessions'`
Expected: FAIL, `./route` not found.

- [ ] **Step 3: Write the route**

Create `app/api/admin/venues/[venueId]/helper-sessions/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { requirePlatformAdmin } from "@/lib/admin-access"
import { isVenueRef } from "@/lib/admin-venues"
import { xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { openHelperSession } from "@/lib/api/xvm-api"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"

const bodySchema = z
  .object({ standing: z.enum(["view", "manager"]), reason: z.string().trim().min(1).max(500) })
  .strict()

type Context = { params: Promise<{ venueId: string }> }

export const POST = withRateLimit<Context>(
  async (request: NextRequest, context) => {
    if (!context?.params) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const { venueId } = await context.params
    if (!isVenueRef(venueId)) return NextResponse.json({ error: "Not found" }, { status: 404 })
    const parsed = bodySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: "Validation error", details: parsed.error.issues }, { status: 400 })
    }
    try {
      const opened = await openHelperSession(gate.token, venueId, parsed.data)
      return NextResponse.json(opened, { status: 201, headers: { "Cache-Control": "no-store" } })
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin helper sessions] open error")
    }
  },
  { requests: 10, window: "1 m" }
)
```

- [ ] **Step 4: Run it to see it pass**

Run: `pnpm exec vitest run 'app/api/admin/venues/[venueId]/helper-sessions'`
Expected: PASS (5 tests).

- [ ] **Step 5: Write the failing test for listing**

Create `app/api/admin/helper-sessions/route.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

const m = vi.hoisted(() => ({ gate: vi.fn(), list: vi.fn() }))

vi.mock("@/lib/admin-access", () => ({ requirePlatformAdmin: m.gate }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  listHelperSessions: m.list,
}))

import { GET } from "./route"

beforeEach(() => {
  vi.clearAllMocks()
  m.gate.mockResolvedValue({ error: null, userId: "u1", token: "tok" })
})

describe("GET /api/admin/helper-sessions", () => {
  it("returns the gate's response and calls nothing for a non-admin", async () => {
    m.gate.mockResolvedValue({ error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) })
    expect((await (GET as unknown as () => Promise<Response>)()).status).toBe(403)
    expect(m.list).not.toHaveBeenCalled()
  })

  it("returns the live sessions", async () => {
    m.list.mockResolvedValue([{ id: 3, venue_id: "ven_1" }])
    const res = await (GET as unknown as () => Promise<Response>)()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual([{ id: 3, venue_id: "ven_1" }])
    expect(m.list).toHaveBeenCalledWith("tok")
  })
})
```

- [ ] **Step 6: Write the list route**

Create `app/api/admin/helper-sessions/route.ts`:

```ts
import { NextResponse } from "next/server"
import { requirePlatformAdmin } from "@/lib/admin-access"
import { xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { listHelperSessions } from "@/lib/api/xvm-api"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"

export const GET = withRateLimit(
  async () => {
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    try {
      return NextResponse.json(await listHelperSessions(gate.token))
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin helper sessions] list error")
    }
  },
  { requests: 60, window: "1 m" }
)
```

- [ ] **Step 7: Write the failing test for closing**

Create `app/api/admin/helper-sessions/[sessionId]/close/route.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

const m = vi.hoisted(() => ({ gate: vi.fn(), close: vi.fn() }))

vi.mock("@/lib/admin-access", () => ({ requirePlatformAdmin: m.gate }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  closeHelperSession: m.close,
}))

import { POST } from "./route"
import { XvmApiError } from "@/lib/api/xvm-api"

const call = (sessionId = "3") =>
  (POST as unknown as (r: Request, c: unknown) => Promise<Response>)(
    new Request("http://localhost/api", { method: "POST" }),
    { params: Promise.resolve({ sessionId }) }
  )

beforeEach(() => {
  vi.clearAllMocks()
  m.gate.mockResolvedValue({ error: null, userId: "u1", token: "tok" })
})

describe("POST /api/admin/helper-sessions/[sessionId]/close", () => {
  it("returns the gate's response and calls nothing for a non-admin", async () => {
    m.gate.mockResolvedValue({ error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) })
    expect((await call()).status).toBe(403)
    expect(m.close).not.toHaveBeenCalled()
  })

  it("treats a session id that is not a number as not found", async () => {
    expect((await call("abc")).status).toBe(404)
    expect(m.close).not.toHaveBeenCalled()
  })

  it("closes the session with the admin's token", async () => {
    m.close.mockResolvedValue({ id: 3, closed_at: "2026-12-19T12:00:00Z" })
    const res = await call("3")
    expect(res.status).toBe(200)
    expect(m.close).toHaveBeenCalledWith("tok", 3)
  })

  it("passes a session that has already ended through as 409", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    m.close.mockRejectedValue(new XvmApiError(409, JSON.stringify({ detail: "This helper session has already ended." })))
    const res = await call("3")
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe("This helper session has already ended.")
  })
})
```

- [ ] **Step 8: Write the close route**

Create `app/api/admin/helper-sessions/[sessionId]/close/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server"
import { requirePlatformAdmin } from "@/lib/admin-access"
import { xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { closeHelperSession } from "@/lib/api/xvm-api"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"

type Context = { params: Promise<{ sessionId: string }> }

export const POST = withRateLimit<Context>(
  async (_request: NextRequest, context) => {
    if (!context?.params) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const { sessionId } = await context.params
    if (!/^\d+$/.test(sessionId)) return NextResponse.json({ error: "Not found" }, { status: 404 })
    try {
      return NextResponse.json(await closeHelperSession(gate.token, Number(sessionId)))
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin helper sessions] close error")
    }
  },
  { requests: 30, window: "1 m" }
)
```

- [ ] **Step 9: Run all three**

Run: `pnpm exec vitest run app/api/admin/helper-sessions 'app/api/admin/venues/[venueId]/helper-sessions'`
Expected: PASS (11 tests).

- [ ] **Step 10: Commit**

```bash
cd ~/xvm-dashboard && git add apps/web/app/api/admin && git commit -m "Add the admin routes for helper sessions

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Suspension, removal and key revoke routes

**Files:**
- Create: `app/api/admin/venues/[venueId]/suspension/route.ts` and `route.test.ts`
- Create: `app/api/admin/venues/[venueId]/route.ts` and `route.test.ts`
- Create: `app/api/admin/credentials/[credentialId]/revoke/route.ts` and `route.test.ts`

- [ ] **Step 1: Write the failing test for suspend and lift**

Create `app/api/admin/venues/[venueId]/suspension/route.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

const m = vi.hoisted(() => ({ gate: vi.fn(), suspend: vi.fn(), lift: vi.fn() }))

vi.mock("@/lib/admin-access", () => ({ requirePlatformAdmin: m.gate }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  suspendVenue: m.suspend,
  liftVenueSuspension: m.lift,
}))

import { PUT, DELETE } from "./route"
import { XvmApiError } from "@/lib/api/xvm-api"

type Handler = (r: Request, c: unknown) => Promise<Response>
const ctx = (venueId: string) => ({ params: Promise.resolve({ venueId }) })
const put = (body: unknown, venueId = "ven_1") =>
  (PUT as unknown as Handler)(new Request("http://localhost/api", { method: "PUT", body: JSON.stringify(body) }), ctx(venueId))
const del = (venueId = "ven_1") =>
  (DELETE as unknown as Handler)(new Request("http://localhost/api", { method: "DELETE" }), ctx(venueId))

beforeEach(() => {
  vi.clearAllMocks()
  m.gate.mockResolvedValue({ error: null, userId: "u1", token: "tok" })
})

describe("PUT /api/admin/venues/[venueId]/suspension", () => {
  it("returns the gate's response and calls nothing for a non-admin", async () => {
    m.gate.mockResolvedValue({ error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) })
    expect((await put({ reason: "Abuse" })).status).toBe(403)
    expect(m.suspend).not.toHaveBeenCalled()
  })

  it("treats a malformed venue id as not found", async () => {
    expect((await put({ reason: "Abuse" }, "a/b")).status).toBe(404)
    expect(m.suspend).not.toHaveBeenCalled()
  })

  it("rejects a missing or oversized reason without calling the API", async () => {
    for (const body of [{}, { reason: "" }, { reason: "  " }, { reason: "x".repeat(501) }, { reason: "ok", extra: 1 }]) {
      expect((await put(body)).status).toBe(400)
    }
    expect(m.suspend).not.toHaveBeenCalled()
  })

  it("suspends with the trimmed reason and answers 204", async () => {
    m.suspend.mockResolvedValue(null)
    const res = await put({ reason: "  Harassment reports  " })
    expect(res.status).toBe(204)
    expect(m.suspend).toHaveBeenCalledWith("tok", "ven_1", { reason: "Harassment reports" })
  })

  it("passes a venue that is already suspended through as 409", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    m.suspend.mockRejectedValue(new XvmApiError(409, JSON.stringify({ detail: "This venue is already suspended." })))
    const res = await put({ reason: "Abuse" })
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe("This venue is already suspended.")
  })
})

describe("DELETE /api/admin/venues/[venueId]/suspension", () => {
  it("returns the gate's response and calls nothing for a non-admin", async () => {
    m.gate.mockResolvedValue({ error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) })
    expect((await del()).status).toBe(403)
    expect(m.lift).not.toHaveBeenCalled()
  })

  it("lifts the suspension and answers 204", async () => {
    m.lift.mockResolvedValue(null)
    const res = await del()
    expect(res.status).toBe(204)
    expect(m.lift).toHaveBeenCalledWith("tok", "ven_1")
  })

  it("passes a venue that is not suspended through as 409", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    m.lift.mockRejectedValue(new XvmApiError(409, JSON.stringify({ detail: "This venue isn't suspended." })))
    expect((await del()).status).toBe(409)
  })
})
```

- [ ] **Step 2: Write the suspension route**

Create `app/api/admin/venues/[venueId]/suspension/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { requirePlatformAdmin } from "@/lib/admin-access"
import { isVenueRef } from "@/lib/admin-venues"
import { xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { liftVenueSuspension, suspendVenue } from "@/lib/api/xvm-api"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"

const bodySchema = z.object({ reason: z.string().trim().min(1).max(500) }).strict()

type Context = { params: Promise<{ venueId: string }> }

export const PUT = withRateLimit<Context>(
  async (request: NextRequest, context) => {
    if (!context?.params) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const { venueId } = await context.params
    if (!isVenueRef(venueId)) return NextResponse.json({ error: "Not found" }, { status: 404 })
    const parsed = bodySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: "Validation error", details: parsed.error.issues }, { status: 400 })
    }
    try {
      await suspendVenue(gate.token, venueId, parsed.data)
      return new NextResponse(null, { status: 204 })
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin venues] suspend error")
    }
  },
  { requests: 10, window: "1 m" }
)

export const DELETE = withRateLimit<Context>(
  async (_request: NextRequest, context) => {
    if (!context?.params) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const { venueId } = await context.params
    if (!isVenueRef(venueId)) return NextResponse.json({ error: "Not found" }, { status: 404 })
    try {
      await liftVenueSuspension(gate.token, venueId)
      return new NextResponse(null, { status: 204 })
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin venues] lift error")
    }
  },
  { requests: 10, window: "1 m" }
)
```

- [ ] **Step 3: Run it**

Run: `pnpm exec vitest run 'app/api/admin/venues/[venueId]/suspension'`
Expected: PASS (8 tests).

- [ ] **Step 4: Write the failing test for removal**

Create `app/api/admin/venues/[venueId]/route.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

const m = vi.hoisted(() => ({ gate: vi.fn(), remove: vi.fn() }))

vi.mock("@/lib/admin-access", () => ({ requirePlatformAdmin: m.gate }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  removeVenue: m.remove,
}))

import { DELETE } from "./route"
import { XvmApiError } from "@/lib/api/xvm-api"

const call = (venueId = "ven_1") =>
  (DELETE as unknown as (r: Request, c: unknown) => Promise<Response>)(
    new Request("http://localhost/api", { method: "DELETE" }),
    { params: Promise.resolve({ venueId }) }
  )

beforeEach(() => {
  vi.clearAllMocks()
  m.gate.mockResolvedValue({ error: null, userId: "u1", token: "tok" })
})

describe("DELETE /api/admin/venues/[venueId]", () => {
  it("returns the gate's response and calls nothing for a non-admin", async () => {
    m.gate.mockResolvedValue({ error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) })
    expect((await call()).status).toBe(403)
    expect(m.remove).not.toHaveBeenCalled()
  })

  it("treats a malformed venue id as not found", async () => {
    expect((await call("a/b")).status).toBe(404)
    expect(m.remove).not.toHaveBeenCalled()
  })

  it("removes the venue and answers 204", async () => {
    m.remove.mockResolvedValue(null)
    const res = await call()
    expect(res.status).toBe(204)
    expect(m.remove).toHaveBeenCalledWith("tok", "ven_1")
  })

  it("passes an active venue through as 409", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    m.remove.mockRejectedValue(new XvmApiError(409, JSON.stringify({ detail: "Deactivate or suspend this venue first." })))
    const res = await call()
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe("Deactivate or suspend this venue first.")
  })
})
```

- [ ] **Step 5: Write the removal route**

Create `app/api/admin/venues/[venueId]/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server"
import { requirePlatformAdmin } from "@/lib/admin-access"
import { isVenueRef } from "@/lib/admin-venues"
import { xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { removeVenue } from "@/lib/api/xvm-api"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"

type Context = { params: Promise<{ venueId: string }> }

export const DELETE = withRateLimit<Context>(
  async (_request: NextRequest, context) => {
    if (!context?.params) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const { venueId } = await context.params
    if (!isVenueRef(venueId)) return NextResponse.json({ error: "Not found" }, { status: 404 })
    try {
      await removeVenue(gate.token, venueId)
      return new NextResponse(null, { status: 204 })
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin venues] remove error")
    }
  },
  { requests: 5, window: "1 m" }
)
```

- [ ] **Step 6: Write the failing test for key revoke**

Create `app/api/admin/credentials/[credentialId]/revoke/route.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

const m = vi.hoisted(() => ({ gate: vi.fn(), revoke: vi.fn() }))

vi.mock("@/lib/admin-access", () => ({ requirePlatformAdmin: m.gate }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  adminRevokeCredential: m.revoke,
}))

import { POST } from "./route"
import { XvmApiError } from "@/lib/api/xvm-api"

const call = (credentialId = "9") =>
  (POST as unknown as (r: Request, c: unknown) => Promise<Response>)(
    new Request("http://localhost/api", { method: "POST" }),
    { params: Promise.resolve({ credentialId }) }
  )

beforeEach(() => {
  vi.clearAllMocks()
  m.gate.mockResolvedValue({ error: null, userId: "u1", token: "tok" })
})

describe("POST /api/admin/credentials/[credentialId]/revoke", () => {
  it("returns the gate's response and calls nothing for a non-admin", async () => {
    m.gate.mockResolvedValue({ error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) })
    expect((await call()).status).toBe(403)
    expect(m.revoke).not.toHaveBeenCalled()
  })

  it("treats a credential id that is not a number as not found", async () => {
    expect((await call("abc")).status).toBe(404)
    expect(m.revoke).not.toHaveBeenCalled()
  })

  it("revokes the key with the admin's token", async () => {
    m.revoke.mockResolvedValue({ id: 9, revoked_at: "2026-12-19T12:00:00Z" })
    const res = await call("9")
    expect(res.status).toBe(200)
    expect(m.revoke).toHaveBeenCalledWith("tok", 9)
  })

  it("passes a key that is already revoked through as 409", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    m.revoke.mockRejectedValue(new XvmApiError(409, JSON.stringify({ detail: "This credential was already revoked." })))
    expect((await call("9")).status).toBe(409)
  })
})
```

- [ ] **Step 7: Write the revoke route**

Create `app/api/admin/credentials/[credentialId]/revoke/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server"
import { requirePlatformAdmin } from "@/lib/admin-access"
import { xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { adminRevokeCredential } from "@/lib/api/xvm-api"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"

type Context = { params: Promise<{ credentialId: string }> }

export const POST = withRateLimit<Context>(
  async (_request: NextRequest, context) => {
    if (!context?.params) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const { credentialId } = await context.params
    if (!/^\d+$/.test(credentialId)) return NextResponse.json({ error: "Not found" }, { status: 404 })
    try {
      return NextResponse.json(await adminRevokeCredential(gate.token, Number(credentialId)))
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin credentials] revoke error")
    }
  },
  { requests: 10, window: "1 m" }
)
```

- [ ] **Step 8: Run the three suites**

Run: `pnpm exec vitest run 'app/api/admin/venues/[venueId]' app/api/admin/credentials`
Expected: PASS (the suspension, removal and revoke tests, plus the helper-session tests under the same folder).

- [ ] **Step 9: Commit**

```bash
cd ~/xvm-dashboard && git add apps/web/app/api/admin && git commit -m "Add the admin routes to suspend, lift and remove a venue and revoke a key

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Venue lookup route

**Files:**
- Create: `app/api/admin/venues/lookup/route.ts` and `route.test.ts`

- [ ] **Step 1: Write the failing test**

Create `app/api/admin/venues/lookup/route.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextResponse } from "next/server"

const m = vi.hoisted(() => ({ gate: vi.fn(), byId: vi.fn(), bySlug: vi.fn() }))

vi.mock("@/lib/admin-access", () => ({ requirePlatformAdmin: m.gate }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/xvm-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/xvm-api")>()),
  getPublicVenue: m.byId,
  getPublicVenueBySlug: m.bySlug,
}))

import { GET } from "./route"
import { XvmApiError } from "@/lib/api/xvm-api"

const call = (ref: string) =>
  (GET as unknown as (r: Request) => Promise<Response>)(
    new Request(`http://localhost/api/admin/venues/lookup?ref=${encodeURIComponent(ref)}`)
  )
const venue = { id: "ven_1", slug: "velvet-chord", name: "The Velvet Chord" }
const missing = () => new XvmApiError(404, JSON.stringify({ detail: "No such venue." }))

beforeEach(() => {
  vi.clearAllMocks()
  m.gate.mockResolvedValue({ error: null, userId: "u1", token: "tok" })
})

describe("GET /api/admin/venues/lookup", () => {
  it("returns the gate's response and looks nothing up for a non-admin", async () => {
    m.gate.mockResolvedValue({ error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) })
    expect((await call("ven_1")).status).toBe(403)
    expect(m.byId).not.toHaveBeenCalled()
  })

  it("rejects a value that is neither an id nor a slug", async () => {
    expect((await call("a b")).status).toBe(400)
    expect(m.byId).not.toHaveBeenCalled()
  })

  it("finds a venue by id", async () => {
    m.byId.mockResolvedValue(venue)
    const res = await call("ven_1")
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ id: "ven_1", slug: "velvet-chord", name: "The Velvet Chord" })
    expect(m.bySlug).not.toHaveBeenCalled()
  })

  it("falls back to the slug when the id is unknown", async () => {
    m.byId.mockRejectedValue(missing())
    m.bySlug.mockResolvedValue(venue)
    const res = await call("velvet-chord")
    expect(res.status).toBe(200)
    expect((await res.json()).id).toBe("ven_1")
  })

  it("answers 404 when neither matches", async () => {
    m.byId.mockRejectedValue(missing())
    m.bySlug.mockRejectedValue(missing())
    const res = await call("nowhere")
    expect(res.status).toBe(404)
    expect((await res.json()).error).toMatch(/No active venue/)
  })

  it("passes any other failure through instead of reading it as not found", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    m.byId.mockRejectedValue(new XvmApiError(429, JSON.stringify({ detail: "Slow down." })))
    expect((await call("ven_1")).status).toBe(429)
  })
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `pnpm exec vitest run app/api/admin/venues/lookup`
Expected: FAIL, `./route` not found.

- [ ] **Step 3: Write the route**

Create `app/api/admin/venues/lookup/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server"
import { requirePlatformAdmin } from "@/lib/admin-access"
import { isVenueRef } from "@/lib/admin-venues"
import { xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { getPublicVenue, getPublicVenueBySlug, XvmApiError, type PublicVenue } from "@/lib/api/xvm-api"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"

async function orNull(read: () => Promise<PublicVenue>): Promise<PublicVenue | null> {
  try {
    return await read()
  } catch (err) {
    if (err instanceof XvmApiError && err.status === 404) return null
    throw err
  }
}

export const GET = withRateLimit(
  async (request: NextRequest) => {
    const gate = await requirePlatformAdmin()
    if (gate.error) return gate.error
    const ref = new URL(request.url).searchParams.get("ref")?.trim() ?? ""
    if (!isVenueRef(ref)) return NextResponse.json({ error: "Enter a venue id or slug." }, { status: 400 })
    try {
      const venue = (await orNull(() => getPublicVenue(ref))) ?? (await orNull(() => getPublicVenueBySlug(ref)))
      if (!venue) {
        return NextResponse.json({ error: "No active venue has that id or slug." }, { status: 404 })
      }
      return NextResponse.json({ id: venue.id, slug: venue.slug, name: venue.name })
    } catch (err) {
      return xvmApiErrorResponse(err, gate.userId, "[admin venues] lookup error")
    }
  },
  { requests: 30, window: "1 m" }
)
```

- [ ] **Step 4: Run it to see it pass**

Run: `pnpm exec vitest run app/api/admin/venues/lookup`
Expected: PASS (6 tests).

- [ ] **Step 5: Commit**

```bash
cd ~/xvm-dashboard && git add apps/web/app/api/admin/venues/lookup && git commit -m "Add the admin venue lookup route

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 7: The page and the admin card

**Files:**
- Create: `app/admin/venues/page.tsx`
- Modify: `app/admin/page.tsx`
- Modify: `app/admin/page.test.ts`

- [ ] **Step 1: Extend the admin home test**

In `app/admin/page.test.ts`, change the list of hrefs in the first test to:

```ts
    for (const href of ["/admin/announcements", "/admin/feedback", "/admin/reaction-role-templates", "/admin/team", "/admin/venues"]) {
```

Run: `pnpm exec vitest run app/admin/page.test.ts`
Expected: FAIL, `href="/admin/venues"` is not in the page.

- [ ] **Step 2: Add the card**

In `app/admin/page.tsx`, add `Building2` to the lucide import:

```tsx
import { Building2, ChevronRight, CircleHelp, ImageOff, MessageSquare, Megaphone, ShieldCheck, SmilePlus, Users, type LucideIcon } from "lucide-react"
```

and add this entry to the end of `ADMIN_PAGES`:

```tsx
  { href: "/admin/venues", title: "Venues", description: "Suspend, lift or remove a venue, open a helper session at one, and revoke a key.", icon: Building2 },
```

Run: `pnpm exec vitest run app/admin/page.test.ts`
Expected: PASS.

- [ ] **Step 3: Write the page**

Create `app/admin/venues/page.tsx`:

```tsx
"use client"

import { useCallback, useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"
import { Building2, Copy } from "lucide-react"
import { BackLink } from "@/components/back-link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { adminLoadErrorMessage } from "@/lib/admin-load-error"
import { isVenueRef, minutesLeft, removalConfirmed } from "@/lib/admin-venues"
import type { HelperSessionOpened, HelperSessionRow, HelperStanding } from "@/lib/api/xvm-api"

type Found = { id: string; slug: string; name: string }
type Sent = { ok: true; data: unknown } | { ok: false; error: string }

async function send(method: string, url: string, body?: unknown): Promise<Sent> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await res.text()
    let data: unknown = null
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      data = null
    }
    if (res.ok) return { ok: true, data }
    const message = data && typeof data === "object" && "error" in data ? (data as { error: unknown }).error : null
    return { ok: false, error: typeof message === "string" ? message : adminLoadErrorMessage(res.status) }
  } catch {
    return { ok: false, error: "Couldn't reach the server." }
  }
}

export default function AdminVenuesPage() {
  const { status } = useSession()
  const router = useRouter()
  const [ref, setRef] = useState("")
  const [found, setFound] = useState<Found | null>(null)
  const [standing, setStanding] = useState<HelperStanding>("view")
  const [sessionReason, setSessionReason] = useState("")
  const [suspendReason, setSuspendReason] = useState("")
  const [typed, setTyped] = useState("")
  const [credentialId, setCredentialId] = useState("")
  const [sessions, setSessions] = useState<HelperSessionRow[]>([])
  const [opened, setOpened] = useState<HelperSessionOpened | null>(null)
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  const targetId = found?.id ?? (isVenueRef(ref.trim()) ? ref.trim() : "")

  useEffect(() => {
    if (status === "unauthenticated") router.push("/auth/signin")
  }, [status, router])

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [])

  const loadSessions = useCallback(async () => {
    const result = await send("GET", "/api/admin/helper-sessions")
    if (result.ok) setSessions(result.data as HelperSessionRow[])
    else setNotice({ tone: "error", text: result.error })
  }, [])

  useEffect(() => {
    if (status === "authenticated") void loadSessions()
  }, [status, loadSessions])

  const run = async (action: () => Promise<Sent>, done: (data: unknown) => void, success: string) => {
    setBusy(true)
    setNotice(null)
    const result = await action()
    setBusy(false)
    if (!result.ok) return setNotice({ tone: "error", text: result.error })
    done(result.data)
    setNotice({ tone: "ok", text: success })
  }

  const lookup = async () => {
    setFound(null)
    setNotice(null)
    const result = await send("GET", `/api/admin/venues/lookup?ref=${encodeURIComponent(ref.trim())}`)
    if (result.ok) setFound(result.data as Found)
    else setNotice({ tone: "error", text: result.error })
  }

  const openSession = () =>
    run(
      () => send("POST", `/api/admin/venues/${targetId}/helper-sessions`, { standing, reason: sessionReason }),
      (data) => {
        setOpened(data as HelperSessionOpened)
        setSessionReason("")
        void loadSessions()
      },
      "Helper session opened. The venue's owners have been told."
    )

  const suspend = () =>
    run(
      () => send("PUT", `/api/admin/venues/${targetId}/suspension`, { reason: suspendReason }),
      () => setSuspendReason(""),
      "Venue suspended. Its owners have been told."
    )

  const lift = () =>
    run(() => send("DELETE", `/api/admin/venues/${targetId}/suspension`), () => {}, "Suspension lifted. Its owners have been told.")

  const remove = () =>
    run(
      () => send("DELETE", `/api/admin/venues/${targetId}`),
      () => {
        setTyped("")
        setFound(null)
        setRef("")
        void loadSessions()
      },
      "Venue removed."
    )

  const close = (id: number) => run(() => send("POST", `/api/admin/helper-sessions/${id}/close`), () => void loadSessions(), "Session ended.")

  const revoke = () =>
    run(
      () => send("POST", `/api/admin/credentials/${credentialId.trim()}/revoke`),
      () => setCredentialId(""),
      "Key revoked."
    )

  const copySecret = () => {
    if (opened) void navigator.clipboard.writeText(opened.secret)
  }

  return (
    <div className="page-inner max-w-3xl mx-auto space-y-8">
      <div>
        <BackLink to="Admin" href="/admin" />
        <h1 className="page-h1 flex items-center gap-2 mt-2">
          <Building2 className="h-6 w-6 text-[var(--xiv-blue)]" />
          Venues
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Act on a venue from outside, or open an hour-long helper session inside it. The venue's owners are told about each.
        </p>
      </div>

      {notice && (
        <p role="status" className={notice.tone === "ok" ? "text-sm text-[var(--xiv-blue)]" : "text-sm text-destructive"}>
          {notice.text}
        </p>
      )}

      {opened && (
        <section className="xiv-card rounded-xl p-5 space-y-2">
          <p className="font-semibold">Helper key for {opened.session.venue_id}</p>
          <p className="text-sm text-muted-foreground">This key will not be shown again. It works at this venue only, until the session ends.</p>
          <div className="flex gap-2">
            <Input readOnly value={opened.secret} className="font-mono text-xs" onFocus={(event) => event.target.select()} />
            <Button type="button" variant="outline" onClick={copySecret}>
              <Copy className="h-4 w-4" />
              Copy
            </Button>
          </div>
          <Button type="button" variant="ghost" onClick={() => setOpened(null)}>
            Done, I have it
          </Button>
        </section>
      )}

      <section className="xiv-card rounded-xl p-5 space-y-3">
        <Label htmlFor="venue-ref">Venue id or slug</Label>
        <div className="flex gap-2">
          <Input id="venue-ref" value={ref} onChange={(event) => { setRef(event.target.value); setFound(null) }} placeholder="ven_... or velvet-chord" />
          <Button type="button" variant="outline" onClick={lookup} disabled={!isVenueRef(ref.trim())}>
            Find
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          {found
            ? `${found.name} (${found.id})`
            : targetId
              ? `Acting on ${targetId}. Only an active venue is found by name, so use the id for a deactivated one.`
              : "Enter a venue id or slug."}
        </p>
      </section>

      <section className="xiv-card rounded-xl p-5 space-y-3">
        <p className="font-semibold">Open a helper session</p>
        <div className="flex gap-2">
          <Button type="button" variant={standing === "view" ? "default" : "outline"} onClick={() => setStanding("view")}>
            View only
          </Button>
          <Button type="button" variant={standing === "manager" ? "default" : "outline"} onClick={() => setStanding("manager")}>
            Manager
          </Button>
        </div>
        <Label htmlFor="session-reason">Reason</Label>
        <Textarea id="session-reason" value={sessionReason} maxLength={500} onChange={(event) => setSessionReason(event.target.value)} />
        <Button type="button" onClick={openSession} disabled={busy || !targetId || sessionReason.trim() === ""}>
          Open session
        </Button>
      </section>

      <section className="xiv-card rounded-xl p-5 space-y-3">
        <p className="font-semibold">Suspend or lift</p>
        <Label htmlFor="suspend-reason">Reason, shown to the owners</Label>
        <Textarea id="suspend-reason" value={suspendReason} maxLength={500} onChange={(event) => setSuspendReason(event.target.value)} />
        <div className="flex gap-2">
          <Button type="button" variant="destructive" onClick={suspend} disabled={busy || !targetId || suspendReason.trim() === ""}>
            Suspend
          </Button>
          <Button type="button" variant="outline" onClick={lift} disabled={busy || !targetId}>
            Lift suspension
          </Button>
        </div>
      </section>

      <section className="xiv-card rounded-xl p-5 space-y-3">
        <p className="font-semibold">Remove the venue</p>
        <p className="text-sm text-muted-foreground">Only a deactivated or suspended venue can be removed. This deletes it and everything under it, and cannot be undone.</p>
        <AlertDialog onOpenChange={(open) => !open && setTyped("")}>
          <AlertDialogTrigger asChild>
            <Button type="button" variant="destructive" disabled={busy || !targetId}>
              Remove venue
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remove {found?.name ?? targetId}?</AlertDialogTitle>
              <AlertDialogDescription>Type the venue id, {targetId}, to confirm.</AlertDialogDescription>
            </AlertDialogHeader>
            <Input value={typed} onChange={(event) => setTyped(event.target.value)} aria-label="Venue id" />
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction disabled={!removalConfirmed(typed, targetId)} onClick={remove}>
                Remove
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </section>

      <section className="xiv-card rounded-xl p-5 space-y-3">
        <p className="font-semibold">Live helper sessions</p>
        {sessions.length === 0 ? (
          <p className="text-sm text-muted-foreground">None open.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Venue</TableHead>
                <TableHead>Standing</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Left</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {sessions.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-mono text-xs">{row.venue_id}</TableCell>
                  <TableCell>{row.standing === "view" ? "View only" : "Manager"}</TableCell>
                  <TableCell>{row.reason}</TableCell>
                  <TableCell>{minutesLeft(row.ends_at, now)} min</TableCell>
                  <TableCell>
                    <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => close(row.id)}>
                      End
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section className="xiv-card rounded-xl p-5 space-y-3">
        <p className="font-semibold">Revoke a key</p>
        <Label htmlFor="credential-id">Key id</Label>
        <div className="flex gap-2">
          <Input id="credential-id" inputMode="numeric" value={credentialId} onChange={(event) => setCredentialId(event.target.value)} />
          <Button type="button" variant="destructive" onClick={revoke} disabled={busy || !/^\d+$/.test(credentialId.trim())}>
            Revoke
          </Button>
        </div>
      </section>
    </div>
  )
}
```

- [ ] **Step 4: Lint and typecheck the page**

Run: `pnpm exec eslint app/admin/venues/page.tsx app/admin/page.tsx && pnpm exec tsc --noEmit -p . 2>&1 | grep -E "admin/venues|admin-venues|venue-controls" ; echo "done"`
Expected: eslint prints nothing, the tsc filter prints nothing, then `done`. The repo has about 85 unrelated type errors from stale generated route types; only errors in the files named here count.

- [ ] **Step 5: Run the admin tests**

Run: `pnpm exec vitest run app/admin`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
cd ~/xvm-dashboard && git add apps/web/app/admin && git commit -m "Add the admin venues page

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Activity page labels

**Files:**
- Modify: `lib/activity-log.test.ts`
- Modify: `lib/activity-log.ts`

- [ ] **Step 1: Update the test**

In `lib/activity-log.test.ts`, replace the expected list in the first test with:

```ts
      ["events", "finance", "forms", "inventory", "memberships", "platform", "profiles", "quoteboard", "rooms", "shifts"].sort()
```

and add `ACTIVITY_SOURCE_LABELS` to the import list and this test after it:

```ts
describe("activity sources", () => {
  it("labels a helper session's changes as XVM support", () => {
    expect(ACTIVITY_SOURCE_LABELS.support).toBe("XVM support")
  })
})
```

Run: `pnpm exec vitest run lib/activity-log.test.ts`
Expected: FAIL.

- [ ] **Step 2: Add the labels**

In `lib/activity-log.ts`, add `"platform",` after `"memberships",` in `ACTIVITY_MODULES`, add `platform: "XVM",` after `memberships: "Staff",` in `ACTIVITY_MODULE_LABELS`, and add `support: "XVM support",` to the end of `ACTIVITY_SOURCE_LABELS`.

- [ ] **Step 3: Run it**

Run: `pnpm exec vitest run lib/activity-log.test.ts app/dashboard`
Expected: PASS. Nothing else enumerates the modules, but if a test under `app/dashboard` does, add `platform` to its expected list.

- [ ] **Step 4: Commit**

```bash
cd ~/xvm-dashboard && git add apps/web/lib/activity-log.ts apps/web/lib/activity-log.test.ts && git commit -m "Label helper session entries on the activity page

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Verify

- [ ] **Step 1: Whole suite and lint**

Run: `pnpm exec vitest run && pnpm run lint`
Expected: every test passes (the count was 2573 before this work and rises by the new tests), and lint reports no errors. Existing warnings are not ours.

- [ ] **Step 2: Type errors only in other files**

Run: `pnpm exec tsc --noEmit -p . 2>&1 | grep -c "error TS"`
Expected: the same count as on `dev` (85 when this plan was written). Compare with `git stash -u && pnpm exec tsc --noEmit -p . 2>&1 | grep -c "error TS"; git stash pop` if it differs.

- [ ] **Step 3: Check shared assets**

Read `docs/SHARED_ASSETS.md`. Nothing here is reusable beyond this page, so no entry is expected. If a helper turned out reusable, add it there in this PR.

- [ ] **Step 4: Check it in the browser**

Follow the note on checking the dashboard locally: a local xvm-api with the seed data and an existing Chrome session, with the seeded person made a platform admin. Then:
1. Open `/admin`, see the Venues card, open it.
2. Look up a seeded venue by slug, then by id.
3. Open a view-only helper session. Confirm the key shows once and goes away after "Done", the session appears in the table, and ending it removes the row.
4. Suspend a venue, then lift it. Confirm a second suspend shows the API's 409 text.
5. Try to remove an active venue. Confirm the API's refusal shows. Deactivate it, then remove it with the typed id.
6. Revoke a key by id, then revoke it again and see the 409 text.

Record what you saw in the PR description. If a step cannot be run, say which and why.

- [ ] **Step 5: Ask before pushing**

Do not push or open the PR yourself. Report the results of steps 1 to 4 and ask whether to push `feat/admin-venue-controls` and open the PR against `dev`. When approved, push over SSH, run `gh pr create --base dev`, and put "Part of #470" in the description (the issue stays open for the second half).
