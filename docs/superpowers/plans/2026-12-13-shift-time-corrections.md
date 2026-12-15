# Shift Time Corrections Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let owners and managers correct a clocked-out shift's end time and credit a missed shift as worked as scheduled, from the day dialog on the Shifts page.

**Architecture:** xvm-api already has `correct-end` and `credit-scheduled`. We add two client calls, two PATCH actions on the existing shift route, three extra fields on the calendar shift shape, one pure helper that turns a time-of-day into a timestamp, and two small components wired into the day dialog for managers only.

**Tech Stack:** Next.js (app router), TypeScript strict, zod 4, vitest, Radix dialogs from `components/ui`, sonner toasts, lucide-react icons.

Spec: `docs/superpowers/specs/2026-12-13-shift-time-corrections-design.md`. All paths below are relative to `apps/web` unless they start with `docs/`. Run commands from `apps/web` in the worktree `~/xvm-dashboard-shift-corrections` (branch `feat/shift-corrections`). Match the surrounding style: no semicolons, double quotes, no inline comments that explain what code does.

## File structure

- Modify `lib/api/xvm-api.ts`: add `correctShiftEnd` and `creditScheduledShift` after `clockOutShift`.
- Modify `app/api/venues/[venueId]/shifts/[shiftId]/route.ts` and its `route.test.ts`: two new PATCH actions.
- Modify `lib/shift-format.ts` and `lib/shift-format.test.ts`: `actualStart`, `actualEnd`, `autoClosed` on `ShiftRow`.
- Create `lib/shift-end.ts` and `lib/shift-end.test.ts`: `endAfterStart`, `formatWorked`.
- Create `components/credit-scheduled-button.tsx` and `components/correct-end-button.tsx`.
- Modify `components/shift-day-dialog.tsx`: render both buttons and the Estimated end badge for managers.
- Modify `docs/SHARED_ASSETS.md`, `CHANGELOG.md`, and the spec's error-handling line (Task 8).

---

### Task 1: Client calls

**Files:**
- Modify: `lib/api/xvm-api.ts` (after `clockOutShift`, near line 1847)

- [ ] **Step 1: Add the two functions**

Insert directly after `clockOutShift`:

```ts
export async function correctShiftEnd(
  personToken: string,
  venueId: string,
  shiftId: number,
  endedAt: string,
  note?: string | null
): Promise<ShiftRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ShiftRow>(
    `/venues/${venueId}/shifts/${shiftId}/correct-end`,
    { method: "POST", body: JSON.stringify({ ended_at: endedAt, note: note ?? null }) },
    personToken
  )
}

export async function creditScheduledShift(personToken: string, venueId: string, shiftId: number): Promise<ShiftRow> {
  if (!process.env.XVM_API_BASE_URL) throw new Error("XVM_API_BASE_URL is not set")
  return xvmFetch<ShiftRow>(`/venues/${venueId}/shifts/${shiftId}/credit-scheduled`, { method: "POST" }, personToken)
}
```

- [ ] **Step 2: Type-check the file**

Run: `npx tsc --noEmit 2>&1 | grep "lib/api/xvm-api.ts"`
Expected: no output.

- [ ] **Step 3: Commit**

```bash
git add lib/api/xvm-api.ts
git commit -m "Add client calls for correcting a shift's end and crediting a missed shift

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01EXEWEn8pRAvJKaFz2bhnWi"
```

---

### Task 2: Route actions

**Files:**
- Modify: `app/api/venues/[venueId]/shifts/[shiftId]/route.ts`
- Test: `app/api/venues/[venueId]/shifts/[shiftId]/route.test.ts`

- [ ] **Step 1: Write the failing tests**

In `route.test.ts`, add `correctEnd: vi.fn(), credit: vi.fn(),` to the `vi.hoisted` object, add `correctShiftEnd: m.correctEnd, creditScheduledShift: m.credit,` to the `@/lib/api/xvm-api` mock, and add both to the `for (const fn of [...])` list in `beforeEach`. Then append inside `describe("shift actions", ...)`:

```ts
  it("credits a missed shift against the venue resolved from the caller's xvm-api venues", async () => {
    const res = await patch({ action: "credit-scheduled" })
    expect(res.status).toBe(200)
    expect(m.credit).toHaveBeenCalledWith("tok", "ven_1", 5)
  })

  it("corrects a shift's end and forwards the note", async () => {
    const res = await patch({ action: "correct-end", endedAt: "2026-10-03T01:30:00.000Z", note: "Stayed to close" })
    expect(res.status).toBe(200)
    expect(m.correctEnd).toHaveBeenCalledWith("tok", "ven_1", 5, "2026-10-03T01:30:00.000Z", "Stayed to close")
  })

  it("corrects a shift's end without a note", async () => {
    await patch({ action: "correct-end", endedAt: "2026-10-03T01:30:00.000Z" })
    expect(m.correctEnd).toHaveBeenCalledWith("tok", "ven_1", 5, "2026-10-03T01:30:00.000Z", undefined)
  })

  it("rejects a correction with a bad time or a note over 150 characters", async () => {
    expect((await patch({ action: "correct-end", endedAt: "tonight" })).status).toBe(400)
    expect((await patch({ action: "correct-end" })).status).toBe(400)
    expect((await patch({ action: "correct-end", endedAt: "2026-10-03T01:30:00.000Z", note: "x".repeat(151) })).status).toBe(400)
    expect((await patch({ action: "correct-end", endedAt: "2026-10-03T01:30:00.000Z", note: "" })).status).toBe(400)
    expect(m.correctEnd).not.toHaveBeenCalled()
  })

  it("hands a refusal from xvm-api to the error response", async () => {
    m.credit.mockRejectedValue(new Error("refused"))
    expect((await patch({ action: "credit-scheduled" })).status).toBe(500)
  })
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run "app/api/venues/[venueId]/shifts/[shiftId]/route.test.ts"`
Expected: the new tests FAIL (the actions are rejected with 400 or not called).

- [ ] **Step 3: Implement**

In `route.ts`, add `correctShiftEnd,` and `creditScheduledShift,` to the `@/lib/api/xvm-api` import list. Replace `patchSchema` with:

```ts
const patchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.enum(["clock-in", "clock-out", "withdraw", "approve", "reject", "credit-scheduled"]) }),
  z.object({
    action: z.literal("correct-end"),
    endedAt: z.string().datetime(),
    note: z.string().min(1).max(150).optional(),
  }),
])
```

Add two cases to the `switch (parsed.data.action)` in `PATCH`, after `clock-out`:

```ts
      case "credit-scheduled":
        shift = await creditScheduledShift(token, lookup.venue.id, shiftId)
        break
      case "correct-end":
        shift = await correctShiftEnd(token, lookup.venue.id, shiftId, parsed.data.endedAt, parsed.data.note)
        break
```

Update the doc comment above `PATCH` so it reads "Withdraw/approve/reject/clock a seat, credit a missed one, or move a closed shift's end." Keep the rest of the comment.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run "app/api/venues/[venueId]/shifts/[shiftId]/route.test.ts"`
Expected: PASS, including the existing tests.

- [ ] **Step 5: Commit**

```bash
git add "app/api/venues/[venueId]/shifts/[shiftId]/route.ts" "app/api/venues/[venueId]/shifts/[shiftId]/route.test.ts"
git commit -m "Add correct-end and credit-scheduled shift actions to the shifts route

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01EXEWEn8pRAvJKaFz2bhnWi"
```

---

### Task 3: Real times on the calendar shift

**Files:**
- Modify: `lib/shift-format.ts` (`ShiftRow` at line 68, `toShiftRow`, `toOpenSlot`)
- Test: `lib/shift-format.test.ts`

- [ ] **Step 1: Write the failing test**

Append to `lib/shift-format.test.ts` (the file already imports `toShiftRow`, `toOpenSlot` and the `ApiShiftRow` type, and defines `board`):

```ts
describe("toShiftRow real times", () => {
  const api: ApiShiftRow = {
    id: 7,
    membership_id: 3,
    position_id: null,
    event_id: null,
    event_shift_id: null,
    scheduled_start: "2026-10-11T19:00:00Z",
    scheduled_end: "2026-10-11T23:00:00Z",
    actual_start: "2026-10-11T19:05:00Z",
    actual_end: "2026-10-11T23:40:00Z",
    auto_closed_at: "2026-10-12T01:00:00Z",
    claimed_at: null,
    approved_at: "2026-10-01T10:00:00Z",
    approved_by_person_id: null,
    cancelled_at: null,
    cancel_reason: null,
    notes: null,
    payroll_entry_id: null,
    worked_minutes: 275,
    status: "completed",
    created_at: "2026-10-01T10:00:00Z",
    updated_at: "2026-10-12T01:00:00Z",
  }

  it("carries the clock times and whether the end was estimated by the auto-close", () => {
    expect(toShiftRow(api, null)).toMatchObject({
      actualStart: "2026-10-11T19:05:00Z",
      actualEnd: "2026-10-11T23:40:00Z",
      autoClosed: true,
    })
  })

  it("marks a corrected or manually closed shift as not estimated", () => {
    expect(toShiftRow({ ...api, auto_closed_at: null }, null).autoClosed).toBe(false)
  })

  it("leaves the clock times empty for a shift nobody clocked into", () => {
    expect(toShiftRow({ ...api, actual_start: null, actual_end: null, auto_closed_at: null, status: "missed" }, null)).toMatchObject({
      actualStart: null,
      actualEnd: null,
      autoClosed: false,
    })
  })

  it("gives an open slot no clock times", () => {
    expect(toOpenSlot(board, false)).toMatchObject({ actualStart: null, actualEnd: null, autoClosed: false })
  })
})
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run lib/shift-format.test.ts`
Expected: FAIL (`actualStart` is undefined).

- [ ] **Step 3: Implement**

In `lib/shift-format.ts` add to the `ShiftRow` interface, after `scheduledEnd`:

```ts
  actualStart: string | null
  actualEnd: string | null
  autoClosed: boolean
```

In `toShiftRow`, after the `scheduledEnd:` line add:

```ts
    actualStart: shift.actual_start,
    actualEnd: shift.actual_end,
    autoClosed: shift.auto_closed_at !== null,
```

In `toOpenSlot`, after `scheduledEnd: shift.ends_at,` add:

```ts
    actualStart: null,
    actualEnd: null,
    autoClosed: false,
```

- [ ] **Step 4: Run tests and type-check**

Run: `npx vitest run lib/shift-format.test.ts && npx tsc --noEmit 2>&1 | grep -E "shift-format|shift-day-dialog|shifts-week-view|shifts/page"`
Expected: tests PASS, no type errors printed. If tsc reports another file constructing a `ShiftRow` literal, add the three fields there with `null, null, false`.

- [ ] **Step 5: Commit**

```bash
git add lib/shift-format.ts lib/shift-format.test.ts
git commit -m "Carry a shift's clock times and estimated-end flag on the calendar shift

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01EXEWEn8pRAvJKaFz2bhnWi"
```

---

### Task 4: End-time helper

**Files:**
- Create: `lib/shift-end.ts`
- Test: `lib/shift-end.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `lib/shift-end.test.ts`:

```ts
import { describe, it, expect } from "vitest"
import { endAfterStart, formatWorked } from "./shift-end"

describe("endAfterStart", () => {
  it("puts a later time on the same local day", () => {
    expect(endAfterStart("2026-01-15T20:00:00Z", "23:30", "UTC")?.toISOString()).toBe("2026-01-15T23:30:00.000Z")
  })

  it("rolls to the next day when the time has already passed", () => {
    expect(endAfterStart("2026-01-15T22:00:00Z", "02:15", "UTC")?.toISOString()).toBe("2026-01-16T02:15:00.000Z")
  })

  it("rolls a full day when the time equals the clock-in", () => {
    expect(endAfterStart("2026-01-15T22:00:00Z", "22:00", "UTC")?.toISOString()).toBe("2026-01-16T22:00:00.000Z")
  })

  it("reads the time in the given zone, not UTC", () => {
    expect(endAfterStart("2026-01-16T03:00:00Z", "23:30", "America/Los_Angeles")?.toISOString()).toBe("2026-01-16T07:30:00.000Z")
  })

  it("handles a zone with a half-hour offset", () => {
    expect(endAfterStart("2026-01-15T16:00:00Z", "23:00", "Asia/Kolkata")?.toISOString()).toBe("2026-01-15T17:30:00.000Z")
  })

  it("follows summer time", () => {
    expect(endAfterStart("2026-07-10T19:00:00Z", "23:00", "Europe/London")?.toISOString()).toBe("2026-07-10T22:00:00.000Z")
  })

  it("refuses text that is not an hour and minute", () => {
    for (const bad of ["", "24:00", "7:5", "12:60", "noon"]) expect(endAfterStart("2026-01-15T20:00:00Z", bad, "UTC")).toBeNull()
  })

  it("refuses a clock-in that is not a date", () => {
    expect(endAfterStart("not a date", "10:00", "UTC")).toBeNull()
  })
})

describe("formatWorked", () => {
  it("writes hours and zero-padded minutes", () => {
    expect(formatWorked("2026-01-15T19:00:00Z", "2026-01-15T23:00:00Z")).toBe("4h 00m")
    expect(formatWorked("2026-01-15T19:00:00Z", "2026-01-16T00:30:00Z")).toBe("5h 30m")
  })

  it("rounds down to whole minutes", () => {
    expect(formatWorked("2026-01-15T19:00:00Z", "2026-01-15T19:45:59Z")).toBe("0h 45m")
  })
})
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run lib/shift-end.test.ts`
Expected: FAIL (cannot resolve `./shift-end`).

- [ ] **Step 3: Implement**

Create `lib/shift-end.ts`:

```ts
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
```

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run lib/shift-end.test.ts`
Expected: PASS (10 tests). If the Los Angeles or Kolkata case fails, print the intermediate values from `wallTimeToUtc` before changing an expectation: the expectations were worked out by hand from the zone offsets (PST is UTC-8, IST is UTC+5:30, BST is UTC+1).

- [ ] **Step 5: Commit**

```bash
git add lib/shift-end.ts lib/shift-end.test.ts
git commit -m "Add a helper that turns a time of day into a shift end

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01EXEWEn8pRAvJKaFz2bhnWi"
```

---

### Task 5: Credit as scheduled button

**Files:**
- Create: `components/credit-scheduled-button.tsx`

This follows `components/clock-shift-button.tsx`: a confirm dialog, a PATCH, a toast on refusal, `router.refresh()` on success. The repo has no component test harness for these dialogs, so the check is the click-through in Task 9.

- [ ] **Step 1: Create the component**

```tsx
"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Check } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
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

interface CreditScheduledButtonProps {
  venueSlug: string
  shiftId: number
  staffName: string
  timeLabel: string
}

export function CreditScheduledButton({ venueSlug, shiftId, staffName, timeLabel }: CreditScheduledButtonProps) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function handleClick() {
    setLoading(true)
    try {
      const res = await fetch(`/api/venues/${venueSlug}/shifts/${shiftId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "credit-scheduled" }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        toast.error(body.error || `Failed (${res.status})`)
        return
      }
      router.refresh()
    } catch {
      toast.error("Network error.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="text-emerald-500 hover:text-emerald-400"
          disabled={loading}
          aria-label={`Credit ${staffName} as scheduled`}
          title={`Credit ${staffName} as scheduled`}
        >
          {loading ? "..." : <Check className="h-4 w-4" />}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Record {staffName} as working {timeLabel}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            This credits the shift as worked exactly as scheduled. It is written to the shift history.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleClick}>Credit shift</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
```

- [ ] **Step 2: Type-check and lint**

Run: `npx tsc --noEmit 2>&1 | grep credit-scheduled-button; npx eslint components/credit-scheduled-button.tsx`
Expected: no output from either.

- [ ] **Step 3: Commit**

```bash
git add components/credit-scheduled-button.tsx
git commit -m "Add a confirm button that credits a missed shift as scheduled

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01EXEWEn8pRAvJKaFz2bhnWi"
```

---

### Task 6: Edit end button

**Files:**
- Create: `components/correct-end-button.tsx`

- [ ] **Step 1: Create the component**

```tsx
"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { localTimeInput } from "@/lib/local-day"
import { endAfterStart, formatWorked } from "@/lib/shift-end"

interface CorrectEndButtonProps {
  venueSlug: string
  shiftId: number
  staffName: string
  actualStart: string
  actualEnd: string
  timeZone: string
}

export function CorrectEndButton({ venueSlug, shiftId, staffName, actualStart, actualEnd, timeZone }: CorrectEndButtonProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [time, setTime] = useState("")
  const [note, setNote] = useState("")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  const newEnd = endAfterStart(actualStart, time, timeZone)

  function handleOpenChange(next: boolean) {
    setOpen(next)
    if (next) {
      setTime(localTimeInput(actualEnd, timeZone))
      setNote("")
      setError("")
    }
  }

  async function handleSave() {
    if (!newEnd) {
      setError("Enter the end time as hours and minutes.")
      return
    }
    setSaving(true)
    setError("")
    try {
      const trimmed = note.trim()
      const res = await fetch(`/api/venues/${venueSlug}/shifts/${shiftId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "correct-end",
          endedAt: newEnd.toISOString(),
          ...(trimmed ? { note: trimmed } : {}),
        }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        setError(body.error || `Failed (${res.status})`)
        return
      }
      setOpen(false)
      router.refresh()
    } catch {
      setError("Network error.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Edit end time for ${staffName}`}
          title={`Edit end time for ${staffName}`}
        >
          <Pencil className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Edit end time</DialogTitle>
          <DialogDescription>
            When {staffName} actually finished. Times are in your time zone ({timeZone}).
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`end-time-${shiftId}`}>End time</Label>
            <Input id={`end-time-${shiftId}`} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            {newEnd && (
              <p className="text-xs text-muted-foreground">
                Worked {formatWorked(actualStart, newEnd.toISOString())}, was {formatWorked(actualStart, actualEnd)}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`end-note-${shiftId}`}>Note (optional)</Label>
            <Input
              id={`end-note-${shiftId}`}
              value={note}
              maxLength={150}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Why the time changed"
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving || !newEnd}>
            {saving ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
```

- [ ] **Step 2: Type-check and lint**

Run: `npx tsc --noEmit 2>&1 | grep correct-end-button; npx eslint components/correct-end-button.tsx`
Expected: no output from either.

- [ ] **Step 3: Commit**

```bash
git add components/correct-end-button.tsx
git commit -m "Add a dialog for correcting a shift's end time

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01EXEWEn8pRAvJKaFz2bhnWi"
```

---

### Task 7: Wire into the day dialog

**Files:**
- Modify: `components/shift-day-dialog.tsx`

- [ ] **Step 1: Add the imports**

After the `ClockShiftButton` import add:

```tsx
import { CorrectEndButton } from "@/components/correct-end-button"
import { CreditScheduledButton } from "@/components/credit-scheduled-button"
```

- [ ] **Step 2: Add the badge and the two buttons**

In the row's right-hand group, directly after the `<Badge variant="outline" className={statusBadgeClass[shift.status] ?? ""}>` element and before the `{shift.status === "CLAIMED" ? (` line, add:

```tsx
                  {canManage && shift.status === "COMPLETED" && shift.autoClosed && (
                    <Badge variant="outline" className="border-amber-500/20 bg-amber-500/10 text-amber-500">
                      Estimated end
                    </Badge>
                  )}
```

In the non-CLAIMED branch (the `<>` fragment), directly before the `{canManage && (<DeleteShiftButton` block, add:

```tsx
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
                          timeLabel={`${hourLabelFor(shift.scheduledStart, timeZone)}–${hourLabelFor(shift.scheduledEnd, timeZone)}`}
                        />
                      )}
```

- [ ] **Step 3: Type-check, lint and run the suite**

Run: `npx tsc --noEmit 2>&1 | grep -E "shift-day-dialog|correct-end|credit-scheduled"; npx eslint components/shift-day-dialog.tsx; npx vitest run`
Expected: no tsc or eslint output for these files; the full suite passes.

- [ ] **Step 4: Commit**

```bash
git add components/shift-day-dialog.tsx
git commit -m "Let managers correct a shift's end and credit a missed shift from the day dialog

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01EXEWEn8pRAvJKaFz2bhnWi"
```

---

### Task 8: Docs and spec sync

**Files:**
- Modify: `docs/SHARED_ASSETS.md` (line 71, after the `shift-format` row)
- Modify: `docs/superpowers/specs/2026-12-13-shift-time-corrections-design.md` (Desired behaviour and Error handling)

- [ ] **Step 1: Add the helper to the shared assets table**

After the `shift-format` row add:

```
| `shift-end` | `endAfterStart`, `formatWorked` | Turning a time of day into a shift end, and a worked-time label |
```

- [ ] **Step 2: Sync the spec with the credit confirmation**

In the spec's "Desired behaviour", replace the last bullet with:

```
- A refusal from xvm-api shows as the server's own sentence and nothing is saved: in the Edit end box for a correction, and as a toast for Credit as scheduled, which follows the clock buttons.
```

In "Error handling", replace the second bullet with:

```
- Every API refusal is shown as returned, in the Edit end box or a toast. The component does not translate or retry.
```

- [ ] **Step 3: Commit**

```bash
git add docs/SHARED_ASSETS.md docs/superpowers/specs/2026-12-13-shift-time-corrections-design.md
git commit -m "Document the shift end helper and sync the spec

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01EXEWEn8pRAvJKaFz2bhnWi"
```

---

### Task 9: Verify live, then open the PR

**Files:**
- Modify: `CHANGELOG.md`

Local stack recipe: copy `~/xvm-dashboard/apps/web/.env.local` to `apps/web/.env.local` in the worktree, set `XVM_API_BASE_URL=http://127.0.0.1:8000` and `XVM_API_DASHBOARD_SERVICE_TOKEN` to the seed's dashboard key, `docker start xiv-app-postgres-local xiv-app-redis-local`, flush redis, start the xvm-api from `~/xvm-api-livecheck` (`uv run python -m api`) and `pnpm dev` here. Re-seed first if the livecheck DB has no completed or missed shifts (`uv run python -m api.scripts.seed --yes --owner-discord-id <id>`, then fix the bridge rows and clear `xvm_api_credentials` as in the livecheck notes). Do not leave `.env.local` in the worktree.

- [ ] **Step 1: Make test data and run the stack**

In `~/xvm-api-livecheck/apiv2.db` (sqlite) pick two seats at The Lilypad Lounge for a past day: set one to `actual_start`/`actual_end` with `auto_closed_at` set (an estimated end), and make another an approved seat whose `scheduled_end` is more than 30 minutes ago with no clock times, so the API reports it as missed. Start the API and `pnpm dev`.

- [ ] **Step 2: Click through as a manager**

Open `/dashboard/the-lilypad-lounge/shifts`, open the day of each seat, and confirm:
1. The auto-closed row shows the **Estimated end** badge and a pencil button.
2. **Edit end** shows the current end time, the live line "Worked Xh YYm, was Xh YYm" changes as the time changes, and Save closes the box, refreshes, and drops the badge.
3. An end time that is in the future shows the server's sentence in the box and saves nothing.
4. The missed row shows a check button. Its confirm names the person and the time, and confirming turns the row COMPLETED.

- [ ] **Step 3: Click through as Staff**

Set the seeded membership to staff (`update memberships set tier='staff' where id=1`), reload, open the same days, and confirm no pencil, check or badge appears. Set it back afterwards.

- [ ] **Step 4: Tear down**

Stop `pnpm dev` and the API by their pids from `ss -ltnp`, stop both containers, delete `apps/web/.env.local`, and confirm `git status` is clean.

- [ ] **Step 5: Lint and push**

Run: `pnpm run lint && npx vitest run`
Expected: 0 errors; all tests pass. Then `git push -u origin feat/shift-corrections`.

- [ ] **Step 6: Open the PR, then add the changelog line**

```bash
gh pr create --base dev --head feat/shift-corrections --title "Let managers correct shift times" --body "..."
```

The body states what a manager can now do (edit a completed shift's end, credit a missed shift), that xvm-api enforces manager tier and writes the audit trail, what was verified locally (the four manager checks and the Staff check above), and that there is no history view yet. End it with the Claude Code attribution line. Run the body past the stop-slop skill first.

Then add under `### Added` in `[Unreleased]` in `CHANGELOG.md`:

```
- Managers can correct a shift's end time and credit a missed shift from the day dialog on the Shifts page. (#NNN)
```

with the real PR number, commit it as "Add changelog line for #NNN", and push.

- [ ] **Step 7: After merge**

Rewrite the help entry `~/help-hub-demo/entries/correct-a-clock-out-or-credit-a-shift.md` to describe the new buttons, run its review, and remove the worktrees whose PRs have merged.
