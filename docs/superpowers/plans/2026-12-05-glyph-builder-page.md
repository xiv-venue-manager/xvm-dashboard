# Glyph Builder Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `/dashboard/[slug]/glyph-builder` page where members compose Party Finder descriptions from text and FFXIV symbols and copy them, and managers save, rename and delete messages through xvm-api.

**Architecture:** The editor is one `<textarea>` holding a plain string; symbols are real private-use characters drawn with the self-hosted game font. Pure functions in `lib/glyph-message.ts` convert the string to xvm-api tokens on save and back on open, and count length with the game's rule (text 1, each symbol 3, cap 192). Next route handlers proxy the xvm-api glyph-message endpoints, shaped exactly like the rooms routes. A server page loads the list and hands it to a client board.

**Tech Stack:** Next.js App Router, React, TypeScript strict, zod, Vitest (node environment, no component tests), Tailwind, shadcn-style `components/ui`, lucide-react.

Spec: `docs/superpowers/specs/2026-12-05-glyph-builder-page-design.md`. Worktree: `~/xvm-dashboard-glyph-builder`, branch `feat/glyph-builder`, stacked on `feat/discord-pages` (#420) with the #421 commit carried in. Run every command from `apps/web` unless it says otherwise.

Conventions that apply to every task: no code comments, no semicolons, double quotes, match the surrounding file. End every commit message with these two trailer lines:

```
Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01EXEWEmZNkuc9gzhAAUfVEk
```

## File structure

| File | Responsibility |
|---|---|
| `lib/glyph-message.ts` (new) | Pure: `textToTokens`, `tokensToText`, `glyphLength`, `insertAt`, `counterTone`, the two constants |
| `lib/glyph-message.test.ts` (new) | Tests for the above |
| `lib/glyph-symbols.ts` (modify) | Add `searchGlyphSymbols` |
| `lib/glyph-symbols.test.ts` (modify) | Test for it |
| `lib/api/xvm-api.ts` (modify) | Types and four client functions for glyph messages |
| `lib/api/glyph-message-input.ts` (new) | zod schemas shared by the two route files |
| `app/api/venues/[venueId]/glyph-messages/route.ts` + `route.test.ts` (new) | GET list, POST create |
| `app/api/venues/[venueId]/glyph-messages/[messageId]/route.ts` + `route.test.ts` (new) | PATCH, DELETE |
| `components/glyph-palette.tsx` (new) | Category select, name search, symbol grid |
| `components/glyph-builder-board.tsx` (new) | Saved list, name, textarea, counter, actions, dialogs |
| `app/dashboard/[slug]/glyph-builder/page.tsx` (new) | Server page |
| `components/venue-sidebar.tsx` (modify) | Nav item in the Discord group |
| `docs/SHARED_ASSETS.md` (modify) | Rows for the new lib files and components |
| spec file (modify) | Palette is a dropdown, not tabs |

---

### Task 1: Pure message functions

**Files:**
- Create: `apps/web/lib/glyph-message.ts`
- Create: `apps/web/lib/glyph-message.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `lib/glyph-message.test.ts`:

```ts
import { describe, it, expect } from "vitest"
import {
  GLYPH_MESSAGE_LIMIT,
  GLYPH_SYMBOL_COST,
  counterTone,
  glyphLength,
  insertAt,
  textToTokens,
  tokensToText,
} from "./glyph-message"
import { glyphSymbolByKey } from "./glyph-symbols"

const sym = (key: string) => String.fromCodePoint(glyphSymbolByKey(key)!.codepoint)
const A = sym("BoxedLetterA")
const B = sym("BoxedLetterB")
const LINE = sym("HorizontalLine")

describe("constants", () => {
  it("match the game's measured Party Finder rules", () => {
    expect(GLYPH_MESSAGE_LIMIT).toBe(192)
    expect(GLYPH_SYMBOL_COST).toBe(3)
  })
})

describe("textToTokens", () => {
  it("returns no tokens for an empty string", () => {
    expect(textToTokens("")).toEqual([])
  })

  it("keeps plain text as one text token", () => {
    expect(textToTokens("Come visit")).toEqual([{ type: "text", value: "Come visit" }])
  })

  it("splits text around a symbol", () => {
    expect(textToTokens(`Come ${A} tonight`)).toEqual([
      { type: "text", value: "Come " },
      { type: "symbol", value: "BoxedLetterA" },
      { type: "text", value: " tonight" },
    ])
  })

  it("puts adjacent symbols side by side with no empty text between them", () => {
    expect(textToTokens(`${A}${B}`)).toEqual([
      { type: "symbol", value: "BoxedLetterA" },
      { type: "symbol", value: "BoxedLetterB" },
    ])
  })

  it("handles a symbol at the start and at the end", () => {
    expect(textToTokens(`${A}hi${B}`)).toEqual([
      { type: "symbol", value: "BoxedLetterA" },
      { type: "text", value: "hi" },
      { type: "symbol", value: "BoxedLetterB" },
    ])
  })

  it("turns a box-drawing character into a symbol token", () => {
    expect(textToTokens(`a${LINE}b`)).toEqual([
      { type: "text", value: "a" },
      { type: "symbol", value: "HorizontalLine" },
      { type: "text", value: "b" },
    ])
  })
})

describe("tokensToText", () => {
  it("joins text and symbol codepoints", () => {
    expect(
      tokensToText([
        { type: "text", value: "Come " },
        { type: "symbol", value: "BoxedLetterA" },
      ])
    ).toBe(`Come ${A}`)
  })

  it("skips a symbol key that is not in the catalog", () => {
    expect(
      tokensToText([
        { type: "text", value: "a" },
        { type: "symbol", value: "NoSuchKey" },
        { type: "text", value: "b" },
      ])
    ).toBe("ab")
  })

  it("is the inverse of textToTokens", () => {
    for (const text of ["", "plain", `${A}`, `${A}${B}`, `x${A}y${LINE}z`, "emoji 😀 stays text"]) {
      expect(tokensToText(textToTokens(text))).toBe(text)
    }
  })
})

describe("glyphLength", () => {
  it("is 0 for an empty string", () => {
    expect(glyphLength("")).toBe(0)
  })

  it("counts text at face length, matching the in-game 172 left for 20 letters", () => {
    expect(GLYPH_MESSAGE_LIMIT - glyphLength("x".repeat(20))).toBe(172)
  })

  it("counts each symbol as 3, matching the in-game 132 left for 20 symbols", () => {
    expect(GLYPH_MESSAGE_LIMIT - glyphLength(A.repeat(20))).toBe(132)
  })

  it("charges a mix by kind", () => {
    expect(glyphLength(`Hi${A}!`)).toBe(6)
  })

  it("charges a box-drawing symbol 3", () => {
    expect(glyphLength(LINE)).toBe(3)
  })

  it("counts a character outside the BMP once, like the bot's Python length", () => {
    expect(glyphLength("😀")).toBe(1)
  })

  it("reaches exactly the limit at 64 symbols and at 189 letters plus one symbol", () => {
    expect(glyphLength(A.repeat(64))).toBe(GLYPH_MESSAGE_LIMIT)
    expect(glyphLength(`${"x".repeat(189)}${A}`)).toBe(GLYPH_MESSAGE_LIMIT)
  })
})

describe("insertAt", () => {
  it("inserts at the caret and returns the caret after it", () => {
    expect(insertAt("abcd", 2, 2, A)).toEqual({ text: `ab${A}cd`, caret: 3 })
  })

  it("replaces a selection", () => {
    expect(insertAt("abcd", 1, 3, A)).toEqual({ text: `a${A}d`, caret: 2 })
  })

  it("appends at the end", () => {
    expect(insertAt("ab", 2, 2, A)).toEqual({ text: `ab${A}`, caret: 3 })
  })
})

describe("counterTone", () => {
  it("is ok below 90 percent, warn from 90 percent to the limit, over past it", () => {
    expect(counterTone(172)).toBe("ok")
    expect(counterTone(173)).toBe("warn")
    expect(counterTone(192)).toBe("warn")
    expect(counterTone(193)).toBe("over")
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm exec vitest run lib/glyph-message.test.ts`
Expected: FAIL, "Failed to resolve import ./glyph-message".

- [ ] **Step 3: Write the implementation**

Create `lib/glyph-message.ts`:

```ts
import type { GlyphToken } from "@/lib/api/xvm-api"
import { allGlyphSymbols } from "@/lib/glyph-symbols"

export const GLYPH_MESSAGE_LIMIT = 192
export const GLYPH_SYMBOL_COST = 3

const keyByCodepoint = new Map(allGlyphSymbols().map((symbol) => [symbol.codepoint, symbol.key]))
const codepointByKey = new Map(allGlyphSymbols().map((symbol) => [symbol.key, symbol.codepoint]))

export function textToTokens(text: string): GlyphToken[] {
  const tokens: GlyphToken[] = []
  let run = ""
  for (const char of text) {
    const key = keyByCodepoint.get(char.codePointAt(0)!)
    if (key === undefined) {
      run += char
      continue
    }
    if (run) {
      tokens.push({ type: "text", value: run })
      run = ""
    }
    tokens.push({ type: "symbol", value: key })
  }
  if (run) tokens.push({ type: "text", value: run })
  return tokens
}

export function tokensToText(tokens: GlyphToken[]): string {
  return tokens
    .map((token) => {
      if (token.type === "text") return token.value
      const codepoint = codepointByKey.get(token.value)
      return codepoint === undefined ? "" : String.fromCodePoint(codepoint)
    })
    .join("")
}

export function glyphLength(text: string): number {
  let total = 0
  for (const char of text) {
    total += keyByCodepoint.has(char.codePointAt(0)!) ? GLYPH_SYMBOL_COST : 1
  }
  return total
}

export function insertAt(text: string, start: number, end: number, insert: string) {
  return { text: text.slice(0, start) + insert + text.slice(end), caret: start + insert.length }
}

export function counterTone(length: number): "ok" | "warn" | "over" {
  if (length > GLYPH_MESSAGE_LIMIT) return "over"
  return length >= Math.ceil(GLYPH_MESSAGE_LIMIT * 0.9) ? "warn" : "ok"
}
```

This imports `GlyphToken` from `xvm-api.ts`, which Task 2 adds. The tests do not need it at runtime (type-only import), so they pass now; typecheck passes after Task 2.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm exec vitest run lib/glyph-message.test.ts`
Expected: PASS, 21 tests.

- [ ] **Step 5: Commit**

```bash
git add lib/glyph-message.ts lib/glyph-message.test.ts
git commit -m "feat(glyph-builder): add message conversion and length rules"
```

---

### Task 2: xvm-api client functions and types

**Files:**
- Modify: `apps/web/lib/api/xvm-api.ts` (append at the end of the file)

The names `GlyphToken`, `GlyphMessageRow`, `GlyphMessageCreate`, `GlyphMessageUpdate` match the OpenAPI schema names so the contract-drift check can pair them.

- [ ] **Step 1: Append the types and functions**

Add at the end of `lib/api/xvm-api.ts`:

```ts
// ── Glyph messages API ─────────────────────────────────────────

export interface GlyphToken {
  type: "text" | "symbol"
  value: string
}

export interface GlyphMessageRow {
  id: number
  name: string
  tokens: GlyphToken[]
  rendered_length: number
  created_at: string
  updated_at: string
}

export interface GlyphMessageCreate {
  name: string
  tokens?: GlyphToken[]
}

export interface GlyphMessageUpdate {
  name?: string | null
  tokens?: GlyphToken[] | null
}

export async function listGlyphMessages(personToken: string, venueId: string): Promise<GlyphMessageRow[]> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<GlyphMessageRow[]>(`/venues/${venueId}/glyph-messages`, {}, personToken)
}

export async function createGlyphMessage(
  personToken: string,
  venueId: string,
  data: GlyphMessageCreate
): Promise<GlyphMessageRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<GlyphMessageRow>(
    `/venues/${venueId}/glyph-messages`,
    { method: "POST", body: JSON.stringify(data) },
    personToken
  )
}

export async function updateGlyphMessage(
  personToken: string,
  venueId: string,
  messageId: number,
  data: GlyphMessageUpdate
): Promise<GlyphMessageRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<GlyphMessageRow>(
    `/venues/${venueId}/glyph-messages/${messageId}`,
    { method: "PATCH", body: JSON.stringify(data) },
    personToken
  )
}

export async function deleteGlyphMessage(personToken: string, venueId: string, messageId: number): Promise<void> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<void>(`/venues/${venueId}/glyph-messages/${messageId}`, { method: "DELETE" }, personToken)
}
```

- [ ] **Step 2: Typecheck and run the contract-drift check**

Run: `pnpm run typecheck`
Expected: no errors.

Run: `grep -rln "contract-drift" . --include='*.ts' --exclude-dir=node_modules --exclude-dir=.next`
Expected: the files that use `lib/api/contract-drift.ts`. Run the test file it lists with `pnpm exec vitest run <that file>`.
Expected: PASS. If it reports `GlyphToken`, `GlyphMessageRow`, `GlyphMessageCreate` or `GlyphMessageUpdate` as drifted, change the interface to match the schema it names (the OpenAPI shapes are in `lib/api/contract/openapi.json`, schemas `GlyphMessageRow`, `GlyphMessageCreate`, `GlyphMessageUpdate`, `GlyphToken`).

- [ ] **Step 3: Commit**

```bash
git add lib/api/xvm-api.ts
git commit -m "feat(glyph-builder): add xvm-api glyph message client"
```

---

### Task 3: Route handlers

**Files:**
- Create: `apps/web/lib/api/glyph-message-input.ts`
- Create: `apps/web/app/api/venues/[venueId]/glyph-messages/route.ts`
- Create: `apps/web/app/api/venues/[venueId]/glyph-messages/route.test.ts`
- Create: `apps/web/app/api/venues/[venueId]/glyph-messages/[messageId]/route.ts`
- Create: `apps/web/app/api/venues/[venueId]/glyph-messages/[messageId]/route.test.ts`

The manager-only split for writes is enforced by xvm-api, which answers 403; `xvmApiErrorResponse` passes that status through, so the routes need no role check of their own. The page has no single-message GET route because the list already carries every message's tokens.

- [ ] **Step 1: Shared input schemas**

Create `lib/api/glyph-message-input.ts`:

```ts
import { z } from "zod"

export const glyphNameSchema = z.string().trim().min(1).max(100)

export const glyphTokensSchema = z
  .array(z.object({ type: z.enum(["text", "symbol"]), value: z.string().min(1).max(192) }))
  .max(192)
```

- [ ] **Step 2: Write the failing collection tests**

Create `app/api/venues/[venueId]/glyph-messages/route.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest"

const m = vi.hoisted(() => ({
  session: vi.fn(),
  token: vi.fn(),
  requireVenue: vi.fn(),
  list: vi.fn(),
  create: vi.fn(),
}))

vi.mock("next-auth", () => ({ getServerSession: m.session }))
vi.mock("@/lib/auth", () => ({ authOptions: {} }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/venue-access", () => ({ requireMyVenue: m.requireVenue }))
vi.mock("@/lib/api/xvm-api-store", () => ({
  getValidXvmApiToken: m.token,
  xvmApiErrorResponse: () => new Response(null, { status: 500 }),
}))
vi.mock("@/lib/api/xvm-api", () => ({ listGlyphMessages: m.list, createGlyphMessage: m.create }))

import { GET, POST } from "./route"

type Handler = (req: Request, ctx: { params: Promise<{ venueId: string }> }) => Promise<Response>
const ctx = { params: Promise.resolve({ venueId: "gilded-lily" }) }
const get = () => (GET as unknown as Handler)(new Request("http://localhost/api"), ctx)
const post = (body: unknown) =>
  (POST as unknown as Handler)(new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) }), ctx)

beforeEach(() => {
  vi.resetAllMocks()
  m.session.mockResolvedValue({ user: { id: "u1" } })
  m.token.mockResolvedValue("tok")
  m.requireVenue.mockResolvedValue({ ok: true, venue: { id: "ven_1" } })
  m.list.mockResolvedValue([{ id: 4, name: "Open night" }])
  m.create.mockResolvedValue({ id: 5, name: "Late shift" })
})

describe("glyph messages collection", () => {
  it("lists the messages of the venue resolved from the caller's venues", async () => {
    const res = await get()
    expect(res.status).toBe(200)
    expect(m.requireVenue).toHaveBeenCalledWith("u1", "gilded-lily", expect.any(String))
    expect(m.list).toHaveBeenCalledWith("tok", "ven_1")
  })

  it("creates a message with its tokens against the resolved venue", async () => {
    const tokens = [
      { type: "text", value: "Come " },
      { type: "symbol", value: "BoxedLetterA" },
    ]
    const res = await post({ name: "  Late shift ", tokens })
    expect(res.status).toBeLessThan(300)
    expect(m.create).toHaveBeenCalledWith("tok", "ven_1", { name: "Late shift", tokens })
  })

  it("creates a message with no tokens", async () => {
    expect((await post({ name: "Blank" })).status).toBeLessThan(300)
    expect(m.create).toHaveBeenCalledWith("tok", "ven_1", { name: "Blank" })
  })

  it("rejects a blank name before calling xvm-api", async () => {
    expect((await post({ name: "  " })).status).toBe(400)
    expect(m.create).not.toHaveBeenCalled()
  })

  it("rejects an empty token value and an unknown token type", async () => {
    expect((await post({ name: "x", tokens: [{ type: "text", value: "" }] })).status).toBe(400)
    expect((await post({ name: "x", tokens: [{ type: "image", value: "a" }] })).status).toBe(400)
    expect(m.create).not.toHaveBeenCalled()
  })

  it("answers 401 without a session", async () => {
    m.session.mockResolvedValue(null)
    expect((await get()).status).toBe(401)
    expect((await post({ name: "x" })).status).toBe(401)
  })

  it("answers 503 when the xvm-api link is missing", async () => {
    m.token.mockResolvedValue(null)
    expect((await get()).status).toBe(503)
    expect((await post({ name: "x" })).status).toBe(503)
  })

  it("answers 404 for a venue the caller cannot see, on list and create", async () => {
    m.requireVenue.mockResolvedValue({ ok: false, response: new Response(null, { status: 404 }) })
    expect((await get()).status).toBe(404)
    expect((await post({ name: "x" })).status).toBe(404)
    expect(m.list).not.toHaveBeenCalled()
    expect(m.create).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 3: Run to verify failure**

Run: `pnpm exec vitest run "app/api/venues/[venueId]/glyph-messages/route.test.ts"`
Expected: FAIL, "Failed to resolve import ./route".

- [ ] **Step 4: Write the collection route**

Create `app/api/venues/[venueId]/glyph-messages/route.ts`:

```ts
import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { z } from "zod"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"
import { getValidXvmApiToken, xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { requireMyVenue } from "@/lib/api/venue-access"
import { listGlyphMessages, createGlyphMessage } from "@/lib/api/xvm-api"
import { glyphNameSchema, glyphTokensSchema } from "@/lib/api/glyph-message-input"

const createSchema = z.object({
  name: glyphNameSchema,
  tokens: glyphTokensSchema.optional(),
})

export const GET = withRateLimit<{ params: Promise<{ venueId: string }> }>(
  async (request, context) => {
    if (!context?.params) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const token = await getValidXvmApiToken(session.user.id)
    if (!token) {
      return NextResponse.json({ error: "xvm-api link not established yet" }, { status: 503 })
    }

    const { venueId } = await context.params

    const lookup = await requireMyVenue(session.user.id, venueId, "[glyph-messages] /me/venues read error")
    if (!lookup.ok) return lookup.response

    try {
      const messages = await listGlyphMessages(token, lookup.venue.id)
      return NextResponse.json(messages)
    } catch (err) {
      return xvmApiErrorResponse(err, session.user.id, "[glyph-messages] GET error")
    }
  },
  { requests: 30, window: "1 m" }
)

export const POST = withRateLimit<{ params: Promise<{ venueId: string }> }>(
  async (request, context) => {
    if (!context?.params) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const token = await getValidXvmApiToken(session.user.id)
    if (!token) {
      return NextResponse.json({ error: "xvm-api link not established yet" }, { status: 503 })
    }

    const { venueId } = await context.params

    const lookup = await requireMyVenue(session.user.id, venueId, "[glyph-messages] /me/venues read error")
    if (!lookup.ok) return lookup.response

    let input: z.infer<typeof createSchema>
    try {
      input = createSchema.parse(await request.json())
    } catch (err) {
      if (err instanceof z.ZodError) {
        return NextResponse.json({ error: "Invalid request", details: err.flatten() }, { status: 400 })
      }
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    try {
      const message = await createGlyphMessage(token, lookup.venue.id, {
        name: input.name,
        ...(input.tokens !== undefined && { tokens: input.tokens }),
      })
      return NextResponse.json(message)
    } catch (err) {
      return xvmApiErrorResponse(err, session.user.id, "[glyph-messages] POST error")
    }
  },
  { requests: 30, window: "1 m" }
)
```

- [ ] **Step 5: Run to verify the collection tests pass**

Run: `pnpm exec vitest run "app/api/venues/[venueId]/glyph-messages/route.test.ts"`
Expected: PASS, 8 tests.

- [ ] **Step 6: Write the failing item tests**

Create `app/api/venues/[venueId]/glyph-messages/[messageId]/route.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from "vitest"

const m = vi.hoisted(() => ({
  session: vi.fn(),
  token: vi.fn(),
  requireVenue: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
}))

vi.mock("next-auth", () => ({ getServerSession: m.session }))
vi.mock("@/lib/auth", () => ({ authOptions: {} }))
vi.mock("@/lib/middleware/with-rate-limit", () => ({ withRateLimit: (handler: unknown) => handler }))
vi.mock("@/lib/api/venue-access", () => ({ requireMyVenue: m.requireVenue }))
vi.mock("@/lib/api/xvm-api-store", () => ({
  getValidXvmApiToken: m.token,
  xvmApiErrorResponse: () => new Response(null, { status: 500 }),
}))
vi.mock("@/lib/api/xvm-api", () => ({ updateGlyphMessage: m.update, deleteGlyphMessage: m.remove }))

import { PATCH, DELETE } from "./route"

type Handler = (req: Request, ctx: { params: Promise<{ venueId: string; messageId: string }> }) => Promise<Response>
const ctxFor = (messageId: string) => ({ params: Promise.resolve({ venueId: "gilded-lily", messageId }) })
const patch = (body: unknown, messageId = "7") =>
  (PATCH as unknown as Handler)(
    new Request("http://localhost/api", { method: "PATCH", body: JSON.stringify(body) }),
    ctxFor(messageId)
  )
const del = (messageId = "7") =>
  (DELETE as unknown as Handler)(new Request("http://localhost/api", { method: "DELETE" }), ctxFor(messageId))

beforeEach(() => {
  vi.resetAllMocks()
  m.session.mockResolvedValue({ user: { id: "u1" } })
  m.token.mockResolvedValue("tok")
  m.requireVenue.mockResolvedValue({ ok: true, venue: { id: "ven_1" } })
  m.update.mockResolvedValue({ id: 7, name: "Open night" })
  m.remove.mockResolvedValue(undefined)
})

describe("glyph message item", () => {
  it("replaces the name and tokens of the addressed message", async () => {
    const tokens = [{ type: "text", value: "hi" }]
    const res = await patch({ name: " Open night ", tokens })
    expect(res.status).toBe(200)
    expect(m.update).toHaveBeenCalledWith("tok", "ven_1", 7, { name: "Open night", tokens })
  })

  it("sends only the fields that were given", async () => {
    expect((await patch({ name: "Renamed" })).status).toBe(200)
    expect(m.update).toHaveBeenCalledWith("tok", "ven_1", 7, { name: "Renamed" })
  })

  it("rejects a blank name and a bad token before calling xvm-api", async () => {
    expect((await patch({ name: " " })).status).toBe(400)
    expect((await patch({ tokens: [{ type: "text", value: "" }] })).status).toBe(400)
    expect(m.update).not.toHaveBeenCalled()
  })

  it("rejects a message id that is not an integer", async () => {
    expect((await patch({ name: "x" }, "abc")).status).toBe(400)
    expect((await del("abc")).status).toBe(400)
    expect(m.update).not.toHaveBeenCalled()
    expect(m.remove).not.toHaveBeenCalled()
  })

  it("deletes the addressed message", async () => {
    const res = await del()
    expect(res.status).toBe(200)
    expect(m.remove).toHaveBeenCalledWith("tok", "ven_1", 7)
  })

  it("answers 401 without a session", async () => {
    m.session.mockResolvedValue(null)
    expect((await patch({ name: "x" })).status).toBe(401)
    expect((await del()).status).toBe(401)
  })

  it("answers 404 for a venue the caller cannot see", async () => {
    m.requireVenue.mockResolvedValue({ ok: false, response: new Response(null, { status: 404 }) })
    expect((await patch({ name: "x" })).status).toBe(404)
    expect((await del()).status).toBe(404)
    expect(m.update).not.toHaveBeenCalled()
    expect(m.remove).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 7: Run to verify failure**

Run: `pnpm exec vitest run "app/api/venues/[venueId]/glyph-messages/[messageId]/route.test.ts"`
Expected: FAIL, "Failed to resolve import ./route".

- [ ] **Step 8: Write the item route**

Create `app/api/venues/[venueId]/glyph-messages/[messageId]/route.ts`:

```ts
import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { z } from "zod"
import { withRateLimit } from "@/lib/middleware/with-rate-limit"
import { getValidXvmApiToken, xvmApiErrorResponse } from "@/lib/api/xvm-api-store"
import { requireMyVenue } from "@/lib/api/venue-access"
import { updateGlyphMessage, deleteGlyphMessage } from "@/lib/api/xvm-api"
import { glyphNameSchema, glyphTokensSchema } from "@/lib/api/glyph-message-input"

const updateSchema = z.object({
  name: glyphNameSchema.optional(),
  tokens: glyphTokensSchema.optional(),
})

function parseMessageId(messageId: string) {
  const id = Number(messageId)
  return Number.isInteger(id) ? id : null
}

export const PATCH = withRateLimit<{
  params: Promise<{ venueId: string; messageId: string }>
}>(
  async (request, context) => {
    if (!context?.params) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const token = await getValidXvmApiToken(session.user.id)
    if (!token) {
      return NextResponse.json({ error: "xvm-api link not established yet" }, { status: 503 })
    }

    const { venueId, messageId } = await context.params
    const id = parseMessageId(messageId)
    if (id === null) {
      return NextResponse.json({ error: "Invalid message id" }, { status: 400 })
    }

    const lookup = await requireMyVenue(session.user.id, venueId, "[glyph-messages/[messageId]] /me/venues read error")
    if (!lookup.ok) return lookup.response

    let data: Parameters<typeof updateGlyphMessage>[3]
    try {
      const parsed = updateSchema.parse(await request.json())
      data = {
        ...(parsed.name !== undefined && { name: parsed.name }),
        ...(parsed.tokens !== undefined && { tokens: parsed.tokens }),
      }
    } catch (err) {
      if (err instanceof z.ZodError) {
        return NextResponse.json({ error: "Invalid request", details: err.flatten() }, { status: 400 })
      }
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    try {
      const message = await updateGlyphMessage(token, lookup.venue.id, id, data)
      return NextResponse.json(message)
    } catch (err) {
      return xvmApiErrorResponse(err, session.user.id, "[glyph-messages/:id] PATCH error")
    }
  },
  { requests: 30, window: "1 m" }
)

export const DELETE = withRateLimit<{
  params: Promise<{ venueId: string; messageId: string }>
}>(
  async (request, context) => {
    if (!context?.params) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const token = await getValidXvmApiToken(session.user.id)
    if (!token) {
      return NextResponse.json({ error: "xvm-api link not established yet" }, { status: 503 })
    }

    const { venueId, messageId } = await context.params
    const id = parseMessageId(messageId)
    if (id === null) {
      return NextResponse.json({ error: "Invalid message id" }, { status: 400 })
    }

    const lookup = await requireMyVenue(session.user.id, venueId, "[glyph-messages/[messageId]] /me/venues read error")
    if (!lookup.ok) return lookup.response

    try {
      await deleteGlyphMessage(token, lookup.venue.id, id)
      return NextResponse.json({ success: true })
    } catch (err) {
      return xvmApiErrorResponse(err, session.user.id, "[glyph-messages/:id] DELETE error")
    }
  },
  { requests: 30, window: "1 m" }
)
```

- [ ] **Step 9: Run both route test files**

Run: `pnpm exec vitest run "app/api/venues/[venueId]/glyph-messages"`
Expected: PASS, 15 tests across 2 files.

- [ ] **Step 10: Commit**

```bash
git add lib/api/glyph-message-input.ts "app/api/venues/[venueId]/glyph-messages"
git commit -m "feat(glyph-builder): add glyph message route handlers"
```

---

### Task 4: Symbol search and the palette

**Files:**
- Modify: `apps/web/lib/glyph-symbols.ts`
- Modify: `apps/web/lib/glyph-symbols.test.ts`
- Create: `apps/web/components/glyph-palette.tsx`

- [ ] **Step 1: Write the failing search test**

In `lib/glyph-symbols.test.ts`, change the import line to add `searchGlyphSymbols`:

```ts
import { GLYPH_CATEGORIES, allGlyphSymbols, glyphSymbolByKey, searchGlyphSymbols } from "./glyph-symbols"
```

Append at the end of the file:

```ts
describe("searchGlyphSymbols", () => {
  it("matches the display name ignoring case and surrounding space", () => {
    const keys = searchGlyphSymbols("  boxed letter a ").map((symbol) => symbol.key)
    expect(keys).toContain("BoxedLetterA")
  })

  it("matches the key", () => {
    expect(searchGlyphSymbols("HorizontalLine").map((symbol) => symbol.key)).toContain("HorizontalLine")
  })

  it("returns nothing for text that matches no symbol", () => {
    expect(searchGlyphSymbols("zzzzzz")).toEqual([])
  })

  it("returns nothing for a blank query", () => {
    expect(searchGlyphSymbols("   ")).toEqual([])
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `pnpm exec vitest run lib/glyph-symbols.test.ts`
Expected: FAIL, `searchGlyphSymbols is not a function`.

- [ ] **Step 3: Implement the search**

Append to `lib/glyph-symbols.ts`:

```ts
export function searchGlyphSymbols(query: string): GlyphSymbol[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return []
  return allGlyphSymbols().filter(
    (symbol) => symbol.name.toLowerCase().includes(needle) || symbol.key.toLowerCase().includes(needle)
  )
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `pnpm exec vitest run lib/glyph-symbols.test.ts`
Expected: PASS, 9 tests.

- [ ] **Step 5: Write the palette component**

Create `components/glyph-palette.tsx`:

```tsx
"use client"

import { useState } from "react"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { GlyphIcon } from "@/components/glyph-icon"
import { GLYPH_CATEGORIES, searchGlyphSymbols, type GlyphSymbol } from "@/lib/glyph-symbols"

export function GlyphPalette({ onInsert }: { onInsert: (symbol: GlyphSymbol) => void }) {
  const [category, setCategory] = useState(GLYPH_CATEGORIES[0].name)
  const [query, setQuery] = useState("")
  const searching = query.trim() !== ""
  const symbols = searching
    ? searchGlyphSymbols(query)
    : (GLYPH_CATEGORIES.find((entry) => entry.name === category)?.symbols ?? [])

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Select value={category} onValueChange={setCategory} disabled={searching}>
          <SelectTrigger aria-label="Symbol category" className="sm:w-60">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {GLYPH_CATEGORIES.map((entry) => (
              <SelectItem key={entry.name} value={entry.name}>
                {entry.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search symbols by name"
          aria-label="Search symbols by name"
        />
      </div>

      {symbols.length === 0 ? (
        <p className="text-sm text-muted-foreground">No symbols match.</p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1.5">
          {symbols.map((symbol) => (
            <button
              key={symbol.key}
              type="button"
              title={symbol.name}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onInsert(symbol)}
              className="flex h-11 items-center justify-center rounded-md border border-[var(--blue-015)] bg-[var(--card)] text-2xl hover:bg-[var(--blue-007)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--xiv-blue)]"
            >
              <GlyphIcon codepoint={symbol.codepoint} label={symbol.name} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
```

`onMouseDown` with `preventDefault` keeps the textarea's caret and selection while a symbol is clicked.

- [ ] **Step 6: Typecheck**

Run: `pnpm run typecheck`
Expected: no errors.

- [ ] **Step 7: Commit**

```bash
git add lib/glyph-symbols.ts lib/glyph-symbols.test.ts components/glyph-palette.tsx
git commit -m "feat(glyph-builder): add symbol search and the palette"
```

---

### Task 5: The board

**Files:**
- Create: `apps/web/components/glyph-builder-board.tsx`

Behaviour this component must have: members can open, edit and copy but never see Save or Delete, and the name field is disabled for them; managers also save, rename (edit name and save) and delete; unsaved edits trigger a discard prompt before switching; Save is disabled when over the limit, when the name is blank, when nothing changed, or when a new message would be the 101st; the counter turns amber from 173 and red past 192.

- [ ] **Step 1: Write the component**

Create `components/glyph-builder-board.tsx`:

```tsx
"use client"

import { useRef, useState } from "react"
import { Copy, Plus, Save, Trash2 } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { GlyphPalette } from "@/components/glyph-palette"
import type { GlyphMessageRow } from "@/lib/api/xvm-api"
import {
  GLYPH_MESSAGE_LIMIT,
  counterTone,
  glyphLength,
  insertAt,
  textToTokens,
  tokensToText,
} from "@/lib/glyph-message"
import type { GlyphSymbol } from "@/lib/glyph-symbols"

const MAX_MESSAGES = 100
const EDITOR_FONT = "var(--font-ffxiv-glyphs), var(--font-inter), system-ui, sans-serif"
const NOT_CONNECTED_MESSAGE = "Ask the venue owner to connect this venue to xvm-api first."

async function describeError(res: Response, fallback: string): Promise<string> {
  const body = await res.json().catch(() => ({}))
  if (body?.error === "not_connected") return NOT_CONNECTED_MESSAGE
  return body?.error || body?.detail || fallback
}

const TONE_CLASS = {
  ok: "text-muted-foreground",
  warn: "text-amber-400",
  over: "text-destructive",
} as const

export function GlyphBuilderBoard({
  venueSlug,
  canManage,
  initialMessages,
}: {
  venueSlug: string
  canManage: boolean
  initialMessages: GlyphMessageRow[]
}) {
  const [messages, setMessages] = useState(initialMessages)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [name, setName] = useState("")
  const [text, setText] = useState("")
  const [saved, setSaved] = useState({ name: "", text: "" })
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [pendingOpen, setPendingOpen] = useState<{ id: number | null } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const length = glyphLength(text)
  const tone = counterTone(length)
  const dirty = name !== saved.name || text !== saved.text
  const roomForNew = selectedId !== null || messages.length < MAX_MESSAGES
  const canSave =
    canManage && !busy && dirty && name.trim() !== "" && length <= GLYPH_MESSAGE_LIMIT && roomForNew
  const endpoint = `/api/venues/${venueSlug}/glyph-messages`

  function load(id: number | null) {
    const message = id === null ? null : (messages.find((entry) => entry.id === id) ?? null)
    const nextName = message?.name ?? ""
    const nextText = message ? tokensToText(message.tokens) : ""
    setSelectedId(message ? message.id : null)
    setName(nextName)
    setText(nextText)
    setSaved({ name: nextName, text: nextText })
    setError(null)
    setNotice(null)
  }

  function open(id: number | null) {
    if (dirty) {
      setPendingOpen({ id })
      return
    }
    load(id)
  }

  function insertSymbol(symbol: GlyphSymbol) {
    const element = textareaRef.current
    const start = element?.selectionStart ?? text.length
    const end = element?.selectionEnd ?? text.length
    const next = insertAt(text, start, end, String.fromCodePoint(symbol.codepoint))
    setText(next.text)
    requestAnimationFrame(() => {
      element?.focus()
      element?.setSelectionRange(next.caret, next.caret)
    })
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setError(null)
      setNotice("Copied")
    } catch {
      setNotice(null)
      setError("Could not copy. Select the text and copy it by hand.")
    }
  }

  async function save() {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const res = await fetch(selectedId === null ? endpoint : `${endpoint}/${selectedId}`, {
        method: selectedId === null ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), tokens: textToTokens(text) }),
      })
      if (!res.ok) {
        setError(await describeError(res, "Failed to save message"))
        return
      }
      const row: GlyphMessageRow = await res.json()
      setMessages((prev) =>
        selectedId === null ? [...prev, row] : prev.map((entry) => (entry.id === row.id ? row : entry))
      )
      setSelectedId(row.id)
      setName(row.name)
      setSaved({ name: row.name, text })
      setNotice("Saved")
    } catch {
      setError("Network error saving message")
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (selectedId === null) return
    setConfirmDelete(false)
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const res = await fetch(`${endpoint}/${selectedId}`, { method: "DELETE" })
      if (!res.ok) {
        setError(await describeError(res, "Failed to delete message"))
        return
      }
      setMessages((prev) => prev.filter((entry) => entry.id !== selectedId))
      load(null)
      setNotice("Deleted")
    } catch {
      setError("Network error deleting message")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
      <aside className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Saved messages
          </span>
          <span className="text-xs text-muted-foreground">
            {messages.length} of {MAX_MESSAGES}
          </span>
        </div>
        <Button type="button" variant="outline" className="w-full" onClick={() => open(null)}>
          <Plus className="h-4 w-4" />
          New message
        </Button>
        {messages.length === 0 ? (
          <p className="text-sm text-muted-foreground">No saved messages yet.</p>
        ) : (
          <ul className="space-y-1">
            {messages.map((message) => (
              <li key={message.id}>
                <button
                  type="button"
                  onClick={() => open(message.id)}
                  aria-current={message.id === selectedId}
                  className={`flex w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-sm ${
                    message.id === selectedId
                      ? "border-[var(--xiv-blue)] bg-[var(--blue-007)]"
                      : "border-[var(--blue-015)] hover:bg-[var(--blue-007)]"
                  }`}
                >
                  <span className="truncate">{message.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {message.rendered_length}/{GLYPH_MESSAGE_LIMIT}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <div className="space-y-6">
        <section className="space-y-3">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Message name"
            aria-label="Message name"
            maxLength={100}
            disabled={!canManage}
          />
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Textarea
            ref={textareaRef}
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={4}
            aria-label="Message"
            placeholder="Type a message, then add symbols from the palette"
            style={{ fontFamily: EDITOR_FONT }}
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <span className={`text-sm font-semibold tabular-nums ${TONE_CLASS[tone]}`}>
                {length} / {GLYPH_MESSAGE_LIMIT}
              </span>
              <p className="text-xs text-muted-foreground">
                Each symbol counts as 3. The in-game box shows about two lines, so a long message may not fit on
                screen even under the limit.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {notice && <span className="text-sm text-muted-foreground">{notice}</span>}
              <Button type="button" variant="outline" onClick={copy} disabled={text === ""}>
                <Copy className="h-4 w-4" />
                Copy
              </Button>
              {canManage && selectedId !== null && (
                <Button type="button" variant="outline" onClick={() => setConfirmDelete(true)} disabled={busy}>
                  <Trash2 className="h-4 w-4" />
                  Delete
                </Button>
              )}
              {canManage && (
                <Button type="button" onClick={save} disabled={!canSave}>
                  <Save className="h-4 w-4" />
                  Save
                </Button>
              )}
            </div>
          </div>
        </section>

        <GlyphPalette onInsert={insertSymbol} />
      </div>

      <AlertDialog open={pendingOpen !== null} onOpenChange={(openState) => !openState && setPendingOpen(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>The message in the box has changes that are not saved.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingOpen) load(pendingOpen.id)
                setPendingOpen(null)
              }}
            >
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this message?</AlertDialogTitle>
            <AlertDialogDescription>
              {name ? `"${name}" will be removed for everyone at this venue.` : "This message will be removed."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={remove}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
```

- [ ] **Step 2: Typecheck and lint**

Run: `pnpm run typecheck && pnpm run lint`
Expected: no type errors, 0 lint errors. If `Alert` has no `destructive` variant, open `components/ui/alert.tsx`, use the variant name it defines for errors, and match how `components/rooms-board.tsx` renders its `error` Alert.

- [ ] **Step 3: Commit**

```bash
git add components/glyph-builder-board.tsx
git commit -m "feat(glyph-builder): add the board component"
```

---

### Task 6: Page, sidebar item, docs

**Files:**
- Create: `apps/web/app/dashboard/[slug]/glyph-builder/page.tsx`
- Modify: `apps/web/components/venue-sidebar.tsx`
- Modify: `docs/SHARED_ASSETS.md`
- Modify: `docs/superpowers/specs/2026-12-05-glyph-builder-page-design.md`

- [ ] **Step 1: The server page**

Create `app/dashboard/[slug]/glyph-builder/page.tsx`:

```tsx
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { redirect, notFound } from "next/navigation"
import { resolveMyVenue } from "@/lib/api/venue-access"
import { VenueLayout } from "@/components/venue-layout"
import { GlyphBuilderBoard } from "@/components/glyph-builder-board"
import { getValidXvmApiToken, invalidateXvmApiCredential, isXvmAuthFailure } from "@/lib/api/xvm-api-store"
import { listGlyphMessages, type GlyphMessageRow } from "@/lib/api/xvm-api"

export default async function GlyphBuilderPage({ params }: { params: Promise<{ slug: string }> }) {
  const session = await getServerSession(authOptions)
  if (!session?.user) redirect("/auth/signin")

  const { slug } = await params

  const venue = await resolveMyVenue(session.user.id, slug)
  if (!venue) notFound()
  const userRole = venue.role

  let messages: GlyphMessageRow[] = []
  const token = await getValidXvmApiToken(session.user.id)
  if (token) {
    try {
      messages = await listGlyphMessages(token, venue.id)
    } catch (err) {
      console.error("[glyph-builder page] listGlyphMessages error:", err)
      if (isXvmAuthFailure(err)) {
        await invalidateXvmApiCredential(session.user.id)
      }
    }
  }

  return (
    <VenueLayout venueSlug={venue.slug} venueName={venue.name} userRole={userRole}>
      <div className="page-inner">
        <div className="mb-6 md:mb-8">
          <div className="flex items-center gap-2 mb-1.5">
            <span className="w-[7px] h-[7px] bg-[rgba(0,180,255,0.7)] rotate-45 shadow-[0_0_10px_rgba(0,180,255,0.5)] flex-shrink-0" />
            <span className="text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-[var(--xiv-blue)]">
              {venue.name} &middot; {venue.dataCenter} &middot; {venue.world}
            </span>
          </div>
          <h1 className="page-h1">Glyph Builder</h1>
        </div>

        <GlyphBuilderBoard
          venueSlug={venue.slug}
          canManage={["OWNER", "MANAGER"].includes(userRole)}
          initialMessages={messages}
        />
      </div>
    </VenueLayout>
  )
}
```

- [ ] **Step 2: The sidebar item**

In `components/venue-sidebar.tsx`, add `Sparkles,` to the lucide-react import list, directly after the `Crown,` line.

Then replace this line in the Discord group:

```tsx
        { href: `/dashboard/${venueSlug}/vips`, label: "VIPs", icon: Crown },
```

with:

```tsx
        { href: `/dashboard/${venueSlug}/vips`, label: "VIPs", icon: Crown },
        { href: `/dashboard/${venueSlug}/glyph-builder`, label: "Glyph Builder", icon: Sparkles },
```

- [ ] **Step 3: Shared assets rows**

From the repo root, run:

```bash
python3 - <<'EOF'
p = "docs/SHARED_ASSETS.md"
lines = open(p).read().split("\n")
out = []
for line in lines:
    out.append(line)
    if line.startswith("| `glyph-icon` |"):
        out.append("| `glyph-palette` | `GlyphPalette`: category dropdown, name search and a grid of `glyph-icon` buttons for the whole symbol catalog; calls `onInsert(symbol)` and keeps the editor's caret on click |")
        out.append("| `glyph-builder-board` | `GlyphBuilderBoard`: the Glyph Builder page body. Saved-message list, name, game-font textarea, live counter, Copy, and manager-only Save and Delete against `/api/venues/[venueId]/glyph-messages` |")
    if line.startswith("| `glyph-symbols` |"):
        out.append("| `glyph-message` | `textToTokens`, `tokensToText`, `glyphLength`, `insertAt`, `counterTone`, `GLYPH_MESSAGE_LIMIT`, `GLYPH_SYMBOL_COST` | Glyph Builder message rules. A message is one string whose symbols are real private-use characters; `textToTokens` turns it into xvm-api tokens (text runs and symbol keys) and `tokensToText` is the inverse. `glyphLength` charges text 1 and each symbol 3, the game's Party Finder rule, confirmed in game; the cap is 192 |")
        out.append("| `api/glyph-message-input` | `glyphNameSchema`, `glyphTokensSchema` | zod input schemas for the glyph-message route handlers |")
open(p, "w").write("\n".join(out))
EOF
git diff --stat docs/SHARED_ASSETS.md
```

Expected: 1 file changed, 4 insertions. The new rows land directly after the `glyph-icon` and `glyph-symbols` rows.

- [ ] **Step 4: Spec fix, palette is a dropdown**

In `docs/superpowers/specs/2026-12-05-glyph-builder-page-design.md`, replace `Category tabs, a search-by-name field` with `A category dropdown (17 categories do not fit a row of tabs), a search-by-name field that searches every category`.

- [ ] **Step 5: Typecheck, lint, full tests**

Run: `pnpm run typecheck && pnpm run lint && pnpm exec vitest run`
Expected: typecheck clean, lint 0 errors, every test file passes (including the sidebar and contract-drift tests).

- [ ] **Step 6: Commit**

```bash
git add "app/dashboard/[slug]/glyph-builder" components/venue-sidebar.tsx ../../docs
git commit -m "feat(glyph-builder): add the Glyph Builder page and nav item"
```

---

### Task 7: Live check, in-game check, push

**Files:** none.

- [ ] **Step 1: Start the local stack**

Follow `docs/LOCAL_DEV.md` (local Postgres and Redis, `pnpm dev` on `localhost:3000`) and the local xvm-api seed used for earlier dashboard live checks (memory note `reference_dashboard_local_browser_check`). Sign in as a user who is MANAGER at a seeded venue.

- [ ] **Step 2: Manager click-through**

Open `/dashboard/<slug>/glyph-builder` and check each item:

1. The sidebar shows "Glyph Builder" in the Discord group and highlights on this page.
2. Type `Come `, click a boxed letter in the palette: it appears in the box as the game glyph, the caret sits after it, and the counter reads 8 / 192.
3. Put the caret in the middle of the text and insert another symbol: it goes at the caret. Select a word and insert: the word is replaced.
4. Press Backspace once after a symbol: one symbol is removed, not half of one.
5. Search `roman`: the grid shows matches from several categories and the dropdown is disabled; clear it and the dropdown works again.
6. Enter a name and Save: the message appears in the list with its used/192, and the notice says Saved.
7. Reload the page, open it: the box shows exactly what was saved, symbols included.
8. Paste about 70 symbols (type a few, copy, paste repeatedly): the counter turns amber near the cap, red past 192, Save is disabled while Copy still works.
9. Save a second message with the same name in different case: the API's duplicate-name error shows under the name field and nothing is added.
10. Edit a saved message, then click another message: the discard dialog appears; Keep editing stays, Discard switches.
11. Rename a message by editing the name and saving; Delete another and confirm: it leaves the list.
12. Click Copy, paste into a plain text field elsewhere: the real private-use characters paste.

- [ ] **Step 3: Member click-through**

Sign in as a plain member of the same venue. Confirm: messages open and the box edits, Copy works, there is no Save or Delete button, and the name field is disabled.

- [ ] **Step 4: Narrow screen**

Resize to about 390px wide. The list stacks above the editor and the palette grid wraps without horizontal scroll.

- [ ] **Step 5: In-game checks (Ehno)**

1. Re-run the GlyphProbe "Copy box line U+2501" button into the Party Finder description box and note the "left" number. Expected 132. If it is not 132, the box-drawing symbols cost something other than 3: stop and tell the user before continuing, because `glyphLength` charges every catalog symbol 3.
2. Copy one saved message from the page, paste it into the Party Finder description box, and confirm the box's "left" number equals 192 minus the page's counter and that the symbols appear as symbols.

- [ ] **Step 6: Record the U+2501 result in the spec**

Replace the sentence `U+2501 itself is still to be re-checked.` in the spec's Rules section with `U+2501 itself also leaves 132.` (use the real number if different), then:

```bash
git add ../../docs/superpowers/specs/2026-12-05-glyph-builder-page-design.md
git commit -m "docs(glyph-builder): record the U+2501 in-game check"
```

- [ ] **Step 7: Push and open the PR**

```bash
git push -u origin feat/glyph-builder
gh pr create --base feat/discord-pages --title "Glyph Builder page" --body "<body>"
```

Write the body in plain prose after a stop-slop pass. It must say: this stacks on #420 for the Discord sidebar group and carries the #421 commit for the font and catalog, which drops out on rebase after #421 merges; what the page does for members and managers; the in-game measurements (text 1, every symbol kind 3, cap 192, about two lines visible); the checks run (typecheck, lint, full vitest, live click-through as manager and member, in-game paste); and the open items for Allegro (the 52 extras need bot emoji, xvm-api#273 can be closed or reworded since the dashboard hosts the catalog). Issue #335 closes by hand once this reaches `main`, since the Closes keyword only fires there. End the body with the attribution line the session reminder gives.

Do not self-merge; wait for Allegro's review.

---

## Self-review against the spec

- **Access:** members read, edit and copy; Save, Delete and the name field are manager-only (Task 5 board, Task 7 step 3). The sidebar item has no `roles` restriction (Task 6 step 2).
- **Rules:** token shape, render rule, 3-per-symbol cost, 192 cap, replace-whole-list PATCH, unique names and the 100 cap are covered by Tasks 1, 3 and 5 (`roomForNew`, API duplicate-name error shown in the Alert).
- **Editor:** textarea with the game font first (Task 5 `EDITOR_FONT`), palette inserts at the caret (Task 4, Task 5 `insertSymbol`), conversion in Task 1.
- **Layout:** list, name, textarea, counter tones, Copy, palette with search (Tasks 4 and 5); over-limit disables Save only; two-line note under the counter; single column below `lg`.
- **Saved messages:** discard dialog, POST or PATCH, Alert on failure, delete confirm, rename by editing the name (Task 5).
- **Code section:** every listed file has a task. The spec's `[slug]` route folder was corrected to `[venueId]` in the spec during planning.
- **Testing:** unit tests for the pure functions (Task 1), search (Task 4), both route files (Task 3); live and in-game checks (Task 7); typecheck, lint, full vitest (Task 6 step 5).
- **Names:** `GlyphToken`, `GlyphMessageRow`, `GlyphMessageCreate`, `GlyphMessageUpdate`, `listGlyphMessages`, `createGlyphMessage`, `updateGlyphMessage`, `deleteGlyphMessage`, `glyphNameSchema`, `glyphTokensSchema`, `searchGlyphSymbols`, `insertAt`, `counterTone` are spelled the same in every task.
