"use client"

import { useEffect, useRef, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { ArrowRight, Search } from "lucide-react"

import { useHelpLive } from "@/components/help-live"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

interface HelpEntry {
  slug: string
  title: string
  summary: string
  area: string
}

async function getEntries(path: string): Promise<HelpEntry[]> {
  const response = await fetch(`/api/help/${path}`)
  if (!response.ok) throw new Error("help request failed")
  const data = await response.json()
  return data.entries ?? data.results
}

function FroggeHelpPanel({ topic, header = false }: { topic: string; header?: boolean }) {
  const [open, setOpen] = useState(false)
  const [entries, setEntries] = useState<HelpEntry[]>([])
  const [loadFailed, setLoadFailed] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [slug, setSlug] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<HelpEntry[]>([])
  const [asking, setAsking] = useState(false)
  const [question, setQuestion] = useState("")
  const [sent, setSent] = useState(false)
  const [sendError, setSendError] = useState("")
  const recorded = useRef("")

  const searching = query.trim().length >= 2
  const selected = entries.find((entry) => entry.slug === slug) ?? results.find((entry) => entry.slug === slug) ?? entries[0]
  const others = entries.filter((entry) => entry.slug !== selected?.slug)

  useEffect(() => {
    if (!open) return
    getEntries(`entries?area=website&topic=${encodeURIComponent(topic)}`)
      .then((found) => {
        setEntries(found)
        setLoadFailed(false)
        setLoaded(true)
      })
      .catch(() => setLoadFailed(true))
  }, [open, topic])

  useEffect(() => {
    if (!searching) return
    const timer = setTimeout(() => {
      getEntries(`search?area=website&q=${encodeURIComponent(query.trim())}`)
        .then(setResults)
        .catch(() => setResults([]))
    }, 250)
    return () => clearTimeout(timer)
  }, [query, searching])

  function finishSearch() {
    const text = query.trim()
    if (text.length < 3 || recorded.current === text) return
    recorded.current = text
    getEntries(`search?area=website&q=${encodeURIComponent(text)}&record=true`).catch(() => {})
  }

  useEffect(() => {
    const timer = setTimeout(finishSearch, 2000)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query])

  async function send() {
    setSendError("")
    const text = question.trim()
    const response = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: "QUESTION",
        subject: text.replace(/\s+/g, " ").slice(0, 200),
        description: text,
        url: selected ? `${window.location.origin}/help/${selected.slug}` : window.location.href,
      }),
    })
    if (response.ok) setSent(true)
    else if (response.status === 401) setSendError("Sign in to ask the team.")
    else if (response.status === 429) setSendError("You have asked a few questions already. Try again in a minute.")
    else setSendError("That did not send. Try again.")
  }

  function handleOpenChange(next: boolean) {
    setOpen(next)
    if (!next) {
      setSlug(null)
      setQuery("")
      setAsking(false)
      setQuestion("")
      setSent(false)
      setSendError("")
    }
  }

  function pick(next: string) {
    setSlug(next)
    setQuery("")
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <Tooltip>
        <TooltipTrigger asChild>
          <SheetTrigger asChild>
            {header ? (
              <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground hover:bg-[var(--blue-007)]" aria-label="Help from Frogge">
                <Image src="/frogge-icon.png" alt="" width={22} height={22} className="size-[22px] rounded-full lg:mr-1" />
                <span className="hidden lg:inline">Help</span>
              </Button>
            ) : (
              <button
                type="button"
                aria-label="Help from Frogge"
                className="focus-visible:ring-primary hover:ring-primary/60 relative rounded-full outline-none transition after:absolute after:-inset-[11px] after:content-[''] hover:ring-2 focus-visible:ring-2"
              >
                <Image src="/frogge-icon.png" alt="" width={22} height={22} className="size-[22px] rounded-full" />
              </button>
            )}
          </SheetTrigger>
        </TooltipTrigger>
        <TooltipContent side={header ? undefined : "right"} className={header ? "lg:hidden" : undefined}>
          Ask Frogge
        </TooltipContent>
      </Tooltip>
      <SheetContent
        overlayClassName="z-[60]"
        onOpenAutoFocus={(event) => event.preventDefault()}
        className="z-[60] gap-0 p-0 sm:max-w-md max-sm:top-auto max-sm:h-[75vh] max-sm:rounded-t-2xl max-sm:border-t max-sm:border-l-0 max-sm:data-[state=closed]:slide-out-to-bottom max-sm:data-[state=open]:slide-in-from-bottom"
      >
        <div className="flex items-center gap-3 p-5 pr-12">
          <Image src="/frogge-icon.png" alt="" width={44} height={44} className="size-11 rounded-full" />
          <div className="min-w-0">
            <SheetTitle className="text-base leading-snug">{searching ? "Search results" : (selected?.title ?? "Help")}</SheetTitle>
            <SheetDescription className="text-xs">Frogge says</SheetDescription>
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 pb-5">
          <div className="relative">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && finishSearch()}
              placeholder="Search help"
              className="pl-9"
              aria-label="Search help"
            />
          </div>

          {searching ? (
            <div className="space-y-1">
              {results.length > 0 ? (
                results.map((entry) => (
                  <button
                    key={entry.slug}
                    type="button"
                    onClick={() => pick(entry.slug)}
                    className="hover:bg-accent w-full rounded-md px-3 py-2 text-left text-sm"
                  >
                    <span className="block font-medium">{entry.title}</span>
                    <span className="text-muted-foreground line-clamp-2 block text-xs">{entry.summary}</span>
                  </button>
                ))
              ) : (
                <p className="text-muted-foreground px-1 text-sm">Nothing matches that yet.</p>
              )}
            </div>
          ) : (
            loadFailed ? (
              <p className="text-muted-foreground px-1 text-sm">Help could not load right now.</p>
            ) : !loaded ? (
              <p className="text-muted-foreground px-1 text-sm">Loading...</p>
            ) : !selected ? (
              <p className="text-muted-foreground px-1 text-sm">No help for this yet. Try searching, or ask the team.</p>
            ) : (
              <>
                <div className="bg-card rounded-lg border p-4 text-sm leading-relaxed">
                  <p>{selected.summary}</p>
                  <Link
                    href={`/help/${selected.slug}`}
                    className="text-primary mt-3 inline-flex items-center gap-1 text-sm hover:underline"
                  >
                    Read the full article <ArrowRight className="size-3.5" />
                  </Link>
                </div>

                {others.length > 0 && (
                  <div>
                    <p className="text-muted-foreground mb-1 text-xs tracking-wider uppercase">Also on this page</p>
                    <div className="divide-y rounded-md border">
                      {others.map((entry) => (
                        <button
                          key={entry.slug}
                          type="button"
                          onClick={() => pick(entry.slug)}
                          className="hover:bg-accent flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm"
                        >
                          {entry.title}
                          <ArrowRight className="text-muted-foreground size-3.5 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )
          )}

          <div className="border-t pt-4">
            {sent ? (
              <p className="text-sm">Thanks, your question has gone to the team. We can&apos;t promise a reply, but we will use it to improve the answers.</p>
            ) : asking ? (
              <div className="space-y-2">
                <Textarea
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  placeholder="What do you want to know? A sentence or so helps us answer it."
                  rows={3}
                  maxLength={2000}
                  aria-label="Your question"
                />
                <p className="text-muted-foreground text-xs">
                  Sent with your account. We can&apos;t promise a reply, but every question helps us write better answers.
                </p>
                {sendError && <p className="text-destructive text-sm">{sendError}</p>}
                <div className="flex gap-2">
                  <Button size="sm" disabled={question.trim().length < 10} onClick={send}>
                    Send
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">
                Not what you meant?{" "}
                <button type="button" onClick={() => setAsking(true)} className="text-primary hover:underline">
                  Ask the team
                </button>
              </p>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}

export function FroggeHelp(props: { topic: string; header?: boolean }) {
  return useHelpLive() ? <FroggeHelpPanel {...props} /> : null
}
