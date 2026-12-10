"use client"

import { useEffect, useRef, useState } from "react"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Copy } from "lucide-react"
import { toast } from "sonner"
import { ApiError, apiRoute } from "@/lib/api-fetch"
import { contestCall } from "@/lib/contest-api"
import { formatGilExact, raffleSplit } from "@/lib/raffle-split"
import type { ResolvedEntry } from "@/lib/api/resolve-entry-names"
import { memberLabel, type DiscordMember } from "@/lib/discord-member-state"
import { MemberChip, useResolvedMembers } from "@/components/discord-members"

interface ContestEntriesDrawerProps {
  venueId: string
  contestType: "giveaway" | "raffle"
  contestId: number | null
  contestName: string
  rolled: boolean
  canManage: boolean
  raffle?: { costPerTicket: number; winnerBasisPoints: number }
  onTotals?: (totals: { entries: number; tickets: number }) => void
  onOpenChange: (open: boolean) => void
}

// A raffle is entered from Discord, so most entrants do not work at the venue and have no name from
// resolveEntryNames. Ask Discord for those. The venue's own name for a member wins where it exists.
function entrantLabel(entry: ResolvedEntry, member: DiscordMember | undefined): string {
  if (entry.display_name) return entry.display_name
  return memberLabel(entry.discord_user_id, member)
}

export function ContestEntriesDrawer({
  venueId,
  contestType,
  contestId,
  contestName,
  rolled,
  canManage,
  raffle,
  onTotals,
  onOpenChange,
}: ContestEntriesDrawerProps) {
  const [entries, setEntries] = useState<ResolvedEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [creditTarget, setCreditTarget] = useState<string | null>(null)
  const [creditAmount, setCreditAmount] = useState("1")

  // Reset entries/loading during render (not in the effect) when the open
  // contest changes, so opening a new contest never flashes stale entries.
  const contestKey = contestId === null ? null : `${contestType}:${contestId}`
  const prevContestKeyRef = useRef(contestKey)
  if (contestKey !== prevContestKeyRef.current) {
    prevContestKeyRef.current = contestKey
    if (contestKey !== null) {
      setEntries([])
      setLoading(true)
    }
  }

  useEffect(() => {
    if (contestId === null) return
    let cancelled = false
    contestCall<ResolvedEntry[]>(venueId, contestType, contestId, "entries")
      .then((data) => {
        if (!cancelled) setEntries(data)
      })
      .catch((e) => {
        if (!cancelled) toast.error(e instanceof ApiError ? e.message : "Failed to load entries.")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [venueId, contestType, contestId])

  function report(list: ResolvedEntry[]) {
    onTotals?.({ entries: list.length, tickets: list.reduce((sum, e) => sum + e.quantity, 0) })
  }

  async function submitCredit(discordUserId: string) {
    if (contestId === null || contestType !== "raffle") return
    const quantity = Number(creditAmount)
    if (!Number.isInteger(quantity) || quantity < 1) {
      toast.error("Quantity must be a positive whole number")
      return
    }
    try {
      const updated = await apiRoute<ResolvedEntry>(
        "/api/venues/[venueId]/contests/raffles/[raffleId]/entries/[discordUserId]",
        {
          params: { venueId, raffleId: contestId, discordUserId },
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ quantity }),
        }
      )
      const next = entries.map((e) => (e.discord_user_id === discordUserId ? { ...e, ...updated } : e))
      setEntries(next)
      report(next)
      toast.success(`Credited ${quantity} ticket(s)`)
      setCreditTarget(null)
      setCreditAmount("1")
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Failed to credit tickets.")
    }
  }

  async function removeEntry(discordUserId: string) {
    if (contestId === null || contestType !== "raffle") return
    try {
      await apiRoute("/api/venues/[venueId]/contests/raffles/[raffleId]/entries/[discordUserId]", {
        params: { venueId, raffleId: contestId, discordUserId },
        method: "DELETE",
      })
      const next = entries.filter((e) => e.discord_user_id !== discordUserId)
      setEntries(next)
      report(next)
      toast.success("Entry removed")
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Failed to remove entry.")
    }
  }

  const members = useResolvedMembers(
    venueId,
    entries.filter((entry) => !entry.display_name).map((entry) => entry.discord_user_id)
  )

  const split = raffle
    ? raffleSplit(entries.reduce((sum, e) => sum + e.quantity, 0), raffle.costPerTicket, raffle.winnerBasisPoints)
    : null

  const sorted = [...entries].sort((a, b) => {
    const rankA = a.winner_rank ?? Number.MAX_SAFE_INTEGER
    const rankB = b.winner_rank ?? Number.MAX_SAFE_INTEGER
    return rankA - rankB
  })

  return (
    <Sheet open={contestId !== null} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-lg overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{contestName}</SheetTitle>
          <SheetDescription>{entries.length} entrant(s)</SheetDescription>
          {split && !loading && (
            <p className="text-sm" data-testid="raffle-pot">
              Pot {formatGilExact(split.pot)} · winners {formatGilExact(split.winnersTake)} · venue{" "}
              {formatGilExact(split.venueTake)}
            </p>
          )}
        </SheetHeader>

        <div className="px-6 pb-6">
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading entries...</p>
          ) : sorted.length === 0 ? (
            <p className="text-sm text-muted-foreground">No entries yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Entrant</TableHead>
                  {contestType === "raffle" && <TableHead>Tickets</TableHead>}
                  <TableHead>Rank</TableHead>
                  {canManage && contestType === "raffle" && !rolled && <TableHead />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.map((entry) => (
                  <TableRow key={entry.discord_user_id}>
                    <TableCell className="flex items-center gap-1.5">
                      <MemberChip
                        label={entrantLabel(entry, members[entry.discord_user_id])}
                        avatarUrl={members[entry.discord_user_id]?.avatarUrl}
                      />
                      {/* The copy button is there because an opaque id has to be looked up
                          elsewhere, so it belongs on the rows that still show one. */}
                      {!entry.display_name && !members[entry.discord_user_id] && (
                        <button
                          type="button"
                          title="Copy Discord ID"
                          aria-label="Copy Discord ID"
                          onClick={() => {
                            navigator.clipboard
                              .writeText(entry.discord_user_id)
                              .then(() => toast.success("Discord ID copied"))
                              .catch(() => toast.error("Failed to copy Discord ID"))
                          }}
                        >
                          <Copy className="h-3 w-3 text-muted-foreground" />
                        </button>
                      )}
                    </TableCell>
                    {contestType === "raffle" && <TableCell>{entry.quantity}</TableCell>}
                    <TableCell>{entry.winner_rank ?? "—"}</TableCell>
                    {canManage && contestType === "raffle" && !rolled && (
                      <TableCell>
                        {creditTarget === entry.discord_user_id ? (
                          <div className="flex items-center gap-1.5">
                            <Input
                              type="number"
                              min={1}
                              value={creditAmount}
                              onChange={(e) => setCreditAmount(e.target.value)}
                              className="h-7 w-16"
                            />
                            <Button size="sm" variant="outline" onClick={() => submitCredit(entry.discord_user_id)}>
                              Add
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setCreditTarget(null)}>
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <Button size="sm" variant="outline" onClick={() => setCreditTarget(entry.discord_user_id)}>
                              Credit
                            </Button>
                            <Button size="sm" variant="destructive" onClick={() => removeEntry(entry.discord_user_id)}>
                              Remove
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
