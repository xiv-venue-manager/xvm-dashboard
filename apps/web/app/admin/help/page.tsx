"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react"
import { useSession } from "next-auth/react"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import { ChevronDown, ChevronRight, ChevronUp, ChevronsUp, GripVertical, Plus, Search } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PageLoading } from "@/components/ui/loading-spinner"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import type { HelpEntryRow, HelpEntryWrite, HelpMissRow } from "@/lib/api/xvm-api"
import { helpVideoProblem } from "@/lib/help-video"

const AREAS: HelpEntryRow["area"][] = ["website", "plugin", "bot"]
const AUDIENCES: { value: HelpEntryRow["audience"]; label: string }[] = [
  { value: "public", label: "Public: anyone, without signing in" },
  { value: "staff", label: "Staff and above" },
  { value: "manager", label: "Managers and above" },
  { value: "owner", label: "Owners only" },
]
const NO_TOPIC = "(no topic)"
const SHORT_ANSWER_WORDS = 40
const MAX_TOPIC_SUGGESTIONS = 8
const OPEN_BY_DEFAULT_UP_TO = 8
const ANY = "any"

interface Draft {
  slug: string
  title: string
  summary: string
  body: string
  topics: string
  area: HelpEntryRow["area"]
  audience: HelpEntryRow["audience"]
  published: boolean
}

const EMPTY_DRAFT: Draft = {
  slug: "",
  title: "",
  summary: "",
  body: "",
  topics: "",
  area: "website",
  audience: "staff",
  published: false,
}

function slugFrom(title: string) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
}

function wordCount(text: string) {
  return text.trim() ? text.trim().split(/\s+/).length : 0
}

function topicList(text: string) {
  return text
    .split(",")
    .map((topic) => topic.trim())
    .filter(Boolean)
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { headers: { "Content-Type": "application/json" }, ...init })
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new Error(body?.error ?? body?.message ?? "Something went wrong")
  }
  return response.status === 204 ? (null as T) : ((await response.json()) as T)
}

export default function AdminHelpPage() {
  const { data: session, status } = useSession()
  const router = useRouter()
  const [entries, setEntries] = useState<HelpEntryRow[]>([])
  const [misses, setMisses] = useState<HelpMissRow[]>([])
  const [loading, setLoading] = useState(true)
  const [order, setOrder] = useState<Record<string, string[]>>({})
  const [dragging, setDragging] = useState<{ group: string; slug: string } | null>(null)
  const [editing, setEditing] = useState<string | "new" | null>(null)
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const videoInputRef = useRef<HTMLInputElement>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [search, setSearch] = useState("")
  const [areaFilter, setAreaFilter] = useState<string>(ANY)
  const [audienceFilter, setAudienceFilter] = useState<string>(ANY)
  const [statusFilter, setStatusFilter] = useState<string>(ANY)
  const [expanded, setExpanded] = useState<Set<string> | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const load = useCallback(async () => {
    try {
      const [found, missed] = await Promise.all([
        call<HelpEntryRow[]>("/api/admin/help/entries"),
        call<HelpMissRow[]>("/api/admin/help/search-misses"),
      ])
      setEntries(found)
      setMisses(missed)
      setOrder({})
      setSelected(new Set())
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load help")
      if (error instanceof Error && /admins/.test(error.message)) router.push("/dashboard")
    } finally {
      setLoading(false)
    }
  }, [router])

  useEffect(() => {
    if (status === "unauthenticated") router.push("/auth/signin")
  }, [status, router])

  useEffect(() => {
    // Genuine data fetch (sets entries/loading state), not derivable from props/state during render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (session) load()
  }, [session, load])

  const groups = useMemo(() => {
    const byTopic = new Map<string, HelpEntryRow[]>()
    for (const entry of entries) {
      const key = entry.topics[0] ?? NO_TOPIC
      byTopic.set(key, [...(byTopic.get(key) ?? []), entry])
    }
    return [...byTopic.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([topic, rows]) => {
        const wanted = order[topic]
        const sorted = wanted
          ? wanted.map((slug) => rows.find((row) => row.slug === slug)).filter((row): row is HelpEntryRow => !!row)
          : rows
        return { topic, rows: sorted, dirty: !!wanted }
      })
  }, [entries, order])

  const needle = search.trim().toLowerCase()
  const filtering = needle !== "" || areaFilter !== ANY || audienceFilter !== ANY || statusFilter !== ANY
  const matchesFilters = (entry: HelpEntryRow) =>
    (needle === "" ||
      [entry.title, entry.summary, entry.slug, ...entry.topics].some((text) => text.toLowerCase().includes(needle))) &&
    (areaFilter === ANY || entry.area === areaFilter) &&
    (audienceFilter === ANY || entry.audience === audienceFilter) &&
    (statusFilter === ANY || entry.published === (statusFilter === "published"))
  const shown = filtering ? groups.map((group) => ({ ...group, rows: group.rows.filter(matchesFilters) })).filter((group) => group.rows.length > 0) : groups
  const shownCount = shown.reduce((total, group) => total + group.rows.length, 0)
  const isOpen = (topic: string) => filtering || (expanded ? expanded.has(topic) : groups.length <= OPEN_BY_DEFAULT_UP_TO)
  const toggleGroup = (topic: string) =>
    setExpanded((current) => {
      const next = new Set(current ?? (groups.length <= OPEN_BY_DEFAULT_UP_TO ? groups.map((group) => group.topic) : []))
      if (!next.delete(topic)) next.add(topic)
      return next
    })
  const toggleSelected = (slug: string, on: boolean) =>
    setSelected((current) => {
      const next = new Set(current)
      if (on) next.add(slug)
      else next.delete(slug)
      return next
    })
  const bulkPublish = async (published: boolean) => {
    const slugs = [...selected]
    try {
      await Promise.all(
        slugs.map((slug) => call(`/api/admin/help/entries/${slug}`, { method: "PATCH", body: JSON.stringify({ published }) }))
      )
      toast.success(`${slugs.length} ${slugs.length === 1 ? "entry" : "entries"} ${published ? "published" : "set to draft"}`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update every entry")
    }
    await load()
  }

  const move = (topic: string, slugs: string[], slug: string, to: number) => {
    const next = slugs.filter((item) => item !== slug)
    next.splice(Math.max(0, Math.min(to, next.length)), 0, slug)
    setOrder((current) => ({ ...current, [topic]: next }))
  }

  const saveOrder = async (slugs: string[]) => {
    try {
      await call("/api/admin/help/order", { method: "PUT", body: JSON.stringify({ slugs }) })
      toast.success("Order saved")
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the order")
    }
  }

  const open = (slug: string | "new", prefill?: Partial<Draft>) => {
    const entry = entries.find((row) => row.slug === slug)
    setDraft(
      entry
        ? {
            slug: entry.slug,
            title: entry.title,
            summary: entry.summary,
            body: entry.body,
            topics: entry.topics.join(", "),
            area: entry.area,
            audience: entry.audience,
            published: entry.published,
          }
        : { ...EMPTY_DRAFT, ...prefill }
    )
    setConfirmDelete(false)
    setEditing(slug)
  }

  const save = async () => {
    setSaving(true)
    const payload: HelpEntryWrite = {
      title: draft.title,
      summary: draft.summary,
      body: draft.body,
      area: draft.area,
      audience: draft.audience,
      topics: topicList(draft.topics),
      published: draft.published,
    }
    try {
      if (editing === "new") {
        await call("/api/admin/help/entries", { method: "POST", body: JSON.stringify({ ...payload, slug: draft.slug }) })
      } else {
        await call(`/api/admin/help/entries/${editing}`, { method: "PATCH", body: JSON.stringify(payload) })
      }
      toast.success("Saved")
      setEditing(null)
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save")
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    try {
      await call(`/api/admin/help/entries/${editing}`, { method: "DELETE" })
      toast.success("Entry deleted")
      setEditing(null)
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete")
    }
  }

  const uploadVideo = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return
    const problem = helpVideoProblem(file)
    if (problem) {
      toast.error(problem)
      input.value = ""
      return
    }
    setUploading(true)
    try {
      const body = new FormData()
      body.append("file", file)
      const response = await fetch(`/api/admin/help/entries/${editing}/video`, { method: "PUT", body })
      if (!response.ok) {
        const failure = await response.json().catch(() => null)
        throw new Error(failure?.error ?? "Could not upload the video")
      }
      toast.success("Video saved")
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not upload the video")
    } finally {
      setUploading(false)
      input.value = ""
    }
  }

  const removeVideo = async () => {
    setUploading(true)
    try {
      await call(`/api/admin/help/entries/${editing}/video`, { method: "DELETE" })
      toast.success("Video removed")
      await load()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not remove the video")
    } finally {
      setUploading(false)
    }
  }

  const dismiss = async (miss: HelpMissRow) => {
    try {
      await call(`/api/admin/help/search-misses/${miss.id}`, { method: "DELETE" })
      setMisses((current) => current.filter((row) => row.id !== miss.id))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not dismiss")
    }
  }

  if (status === "loading" || loading) return <PageLoading text="Loading help..." />

  const entryVideo = entries.find((row) => row.slug === editing)?.video_url ?? null
  const words = wordCount(draft.summary)
  const topicUse = new Map<string, number>()
  for (const entry of entries) for (const topic of entry.topics) topicUse.set(topic, (topicUse.get(topic) ?? 0) + 1)
  const knownTopics = [...topicUse.keys()]
  const chosen = topicList(draft.topics)
  const typing = (draft.topics.split(",").pop() ?? "").trim().toLowerCase()
  const matches = knownTopics
    .filter((topic) => !chosen.includes(topic) && topic.toLowerCase().includes(typing))
    .sort((a, b) => (topicUse.get(b) ?? 0) - (topicUse.get(a) ?? 0) || a.localeCompare(b))
  const stillTyping = typing !== "" && matches.length > 0
  const newTopics = chosen.filter(
    (topic) => !knownTopics.includes(topic) && !(stillTyping && topic.toLowerCase() === typing)
  )
  const suggestions = matches.slice(0, MAX_TOPIC_SUGGESTIONS)

  return (
    <div className="page-inner max-w-6xl mx-auto">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="page-h1">Help</h1>
          <p className="text-muted-foreground mt-1 mb-8 text-sm">
            Drag entries to set the order. The top entry in a topic is the answer people see first.
          </p>
        </div>
        <Button onClick={() => open("new")}>
          <Plus className="h-4 w-4" /> New entry
        </Button>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search title, answer, slug or topic"
            aria-label="Search entries"
            className="pl-9"
          />
        </div>
        <Select value={areaFilter} onValueChange={setAreaFilter}>
          <SelectTrigger className="w-36" aria-label="Filter by where it shows">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Any area</SelectItem>
            {AREAS.map((area) => (
              <SelectItem key={area} value={area}>
                {area}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={audienceFilter} onValueChange={setAudienceFilter}>
          <SelectTrigger className="w-40" aria-label="Filter by who it is for">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Any audience</SelectItem>
            {AUDIENCES.map((audience) => (
              <SelectItem key={audience.value} value={audience.value}>
                {audience.value}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-36" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Any status</SelectItem>
            <SelectItem value="published">Published</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
          </SelectContent>
        </Select>
        {!filtering && groups.length > 1 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExpanded(groups.every((group) => isOpen(group.topic)) ? new Set() : new Set(groups.map((group) => group.topic)))}
          >
            {groups.every((group) => isOpen(group.topic)) ? "Collapse all" : "Expand all"}
          </Button>
        )}
      </div>
      {filtering && (
        <p className="-mt-3 mb-4 text-xs text-muted-foreground">
          {shownCount} of {entries.length} shown. Reordering is off while filtering.
        </p>
      )}
      {selected.size > 0 && (
        <div className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-lg border bg-card px-4 py-2.5 text-sm shadow-lg">
          <span>{selected.size} selected</span>
          <Button size="sm" onClick={() => bulkPublish(true)}>
            Publish
          </Button>
          <Button size="sm" variant="outline" onClick={() => bulkPublish(false)}>
            Set to draft
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            Clear
          </Button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-2">
          {groups.length === 0 && (
            <Card>
              <CardContent className="py-10 text-center text-muted-foreground">No entries yet.</CardContent>
            </Card>
          )}
          {groups.length > 0 && shown.length === 0 && (
            <Card>
              <CardContent className="py-10 text-center text-muted-foreground">Nothing matches those filters.</CardContent>
            </Card>
          )}
          {shown.map(({ topic, rows, dirty }) => {
            const slugs = rows.map((row) => row.slug)
            const open_ = isOpen(topic)
            return (
              <Card key={topic} className="gap-0 py-0">
                <CardHeader className="flex items-center justify-between px-4 py-2.5">
                  <button
                    type="button"
                    onClick={() => toggleGroup(topic)}
                    aria-expanded={open_}
                    disabled={filtering}
                    className="flex items-center gap-2 text-left"
                  >
                    {open_ ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
                    <span>
                      <CardTitle className="font-mono text-sm text-[var(--xiv-blue)]">
                        {topic} <span className="font-sans font-normal text-muted-foreground">· {rows.length}</span>
                      </CardTitle>
                    </span>
                  </button>
                  {dirty && !filtering && (
                    <Button size="sm" onClick={() => saveOrder(slugs)}>
                      Save order
                    </Button>
                  )}
                </CardHeader>
                {open_ && (
                <CardContent className="space-y-1 px-4 pb-3">
                  {rows.map((entry, index) => (
                    <div
                      key={entry.slug}
                      draggable={!filtering}
                      onDragStart={() => setDragging({ group: topic, slug: entry.slug })}
                      onDragOver={(event) => dragging?.group === topic && event.preventDefault()}
                      onDrop={() => {
                        if (dragging && dragging.group === topic && dragging.slug !== entry.slug) {
                          move(topic, slugs, dragging.slug, index)
                        }
                        setDragging(null)
                      }}
                      onDragEnd={() => setDragging(null)}
                      className={`flex items-center gap-2 rounded-md border px-2.5 py-1 ${dragging?.slug === entry.slug ? "opacity-50" : ""}`}
                    >
                      <Checkbox
                        checked={selected.has(entry.slug)}
                        onCheckedChange={(checked) => toggleSelected(entry.slug, checked === true)}
                        aria-label={`Select ${entry.title}`}
                      />
                      {!filtering && <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-muted-foreground" aria-hidden />}
                      <span className="w-9 shrink-0 text-right font-mono text-xs text-muted-foreground">{entry.position}</span>
                      <button
                        type="button"
                        onClick={() => open(entry.slug)}
                        className="min-w-0 flex-1 truncate text-left text-sm hover:underline"
                      >
                        {entry.title}
                      </button>
                      {index === 0 && !filtering && <Badge variant="secondary">top answer</Badge>}
                      {!entry.published && <Badge variant="outline">draft</Badge>}
                      {!filtering && (
                        <>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Move to top"
                        disabled={index === 0}
                        onClick={() => move(topic, slugs, entry.slug, 0)}
                      >
                        <ChevronsUp className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Move up"
                        disabled={index === 0}
                        onClick={() => move(topic, slugs, entry.slug, index - 1)}
                      >
                        <ChevronUp className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Move down"
                        disabled={index === rows.length - 1}
                        onClick={() => move(topic, slugs, entry.slug, index + 1)}
                      >
                        <ChevronDown className="h-4 w-4" />
                      </Button>
                        </>
                      )}
                    </div>
                  ))}
                </CardContent>
                )}
              </Card>
            )
          })}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Searches with no answer</CardTitle>
              <CardDescription>Check the wording before writing one, it may already be covered.</CardDescription>
            </CardHeader>
            <CardContent className="divide-y">
              {misses.length === 0 && <p className="text-sm text-muted-foreground">None.</p>}
              {misses.map((miss) => (
                <div key={miss.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm">{miss.query}</p>
                    <p className="text-xs text-muted-foreground">{format(new Date(miss.created_at), "d MMM yyyy")}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button variant="ghost" size="sm" onClick={() => dismiss(miss)}>
                      Dismiss
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => open("new", { title: miss.query, slug: slugFrom(miss.query) })}>
                      Write an answer
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={editing !== null} onOpenChange={(next) => !next && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "New entry" : "Edit entry"}</DialogTitle>
            <DialogDescription>The short answer is what people see in the panel. The article is the full page.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="help-title">Title</Label>
              <Input
                id="help-title"
                value={draft.title}
                maxLength={200}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    title: event.target.value,
                    slug:
                      editing === "new" && current.slug === slugFrom(current.title) ? slugFrom(event.target.value) : current.slug,
                  }))
                }
              />
            </div>
            {editing === "new" && (
              <div className="space-y-1.5">
                <Label htmlFor="help-slug">Link name</Label>
                <Input
                  id="help-slug"
                  value={draft.slug}
                  maxLength={80}
                  onChange={(event) => setDraft((current) => ({ ...current, slug: event.target.value }))}
                />
                <p className="text-xs text-muted-foreground">
                  Lower case words joined by dashes. Links to the article use it, so it cannot change later.
                </p>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="help-summary">Short answer</Label>
              <Textarea
                id="help-summary"
                rows={3}
                value={draft.summary}
                maxLength={280}
                onChange={(event) => setDraft((current) => ({ ...current, summary: event.target.value }))}
              />
              <p className={`text-xs ${words > SHORT_ANSWER_WORDS ? "text-destructive" : "text-muted-foreground"}`}>
                {words} words{words > SHORT_ANSWER_WORDS ? `, aim for under ${SHORT_ANSWER_WORDS}` : ""} · {draft.summary.length}/280
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="help-body">Article</Label>
              <Textarea
                id="help-body"
                rows={8}
                value={draft.body}
                maxLength={20000}
                onChange={(event) => setDraft((current) => ({ ...current, body: event.target.value }))}
              />
              <p className="text-xs text-muted-foreground">
                Blank line between paragraphs. Start a heading with ## and bold with **words**.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="help-topics">Topics</Label>
              <Input
                id="help-topics"
                value={draft.topics}
                placeholder="e.g. roles.pot-mode"
                onChange={(event) => setDraft((current) => ({ ...current, topics: event.target.value }))}
              />
              <p className="text-xs text-muted-foreground">Comma separated. The first one decides which group it sits in here.</p>
              {newTopics.length > 0 && (
                <p className="text-xs text-amber-400">
                  New topic: {newTopics.join(", ")}. No helper uses it unless the name matches exactly. Check for a typo.
                </p>
              )}
              {suggestions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {suggestions.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() =>
                        setDraft((current) => ({
                          ...current,
                          topics: `${[...topicList(current.topics.split(",").slice(0, -1).join(",")), topic].join(", ")}, `,
                        }))
                      }
                      className="rounded-full border px-2 py-0.5 font-mono text-xs hover:bg-muted"
                    >
                      {topic}
                    </button>
                  ))}
                  {matches.length > suggestions.length && (
                    <span className="text-xs text-muted-foreground">
                      {matches.length - suggestions.length} more, keep typing to narrow
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Where it shows</Label>
                <Select
                  value={draft.area}
                  onValueChange={(value) => setDraft((current) => ({ ...current, area: value as Draft["area"] }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {AREAS.map((area) => (
                      <SelectItem key={area} value={area}>
                        {area}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="help-audience">Who can read it</Label>
              <Select value={draft.audience} onValueChange={(value) => setDraft((current) => ({ ...current, audience: value as Draft["audience"] }))}>
                <SelectTrigger id="help-audience">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {AUDIENCES.map((audience) => (
                    <SelectItem key={audience.value} value={audience.value}>
                      {audience.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">The lowest role that can open it. Higher roles can open it too, if they are signed in and work at a venue. Public needs no sign-in, so the plugin and anyone not linked can read it. Platform admins read everything.</p>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="help-published"
                checked={draft.published}
                onCheckedChange={(checked) => setDraft((current) => ({ ...current, published: checked === true }))}
              />
              <Label htmlFor="help-published">Published</Label>
            </div>
            <p className="-mt-2 text-xs text-muted-foreground">
              Off keeps it as a draft that only shows here. On makes it readable by the readers above.
            </p>
            {editing !== "new" && (
              <div className="space-y-1.5">
                <Label>Walkthrough video</Label>
                <div className="flex items-center gap-2">
                  <input
                    ref={videoInputRef}
                    type="file"
                    accept="video/mp4"
                    className="hidden"
                    aria-label="Walkthrough video file"
                    onChange={uploadVideo}
                  />
                  <Button variant="outline-blue" onClick={() => videoInputRef.current?.click()} disabled={uploading}>
                    {uploading ? "Uploading..." : entryVideo ? "Replace video" : "Choose video"}
                  </Button>
                  {entryVideo && (
                    <Button variant="outline" onClick={removeVideo} disabled={uploading}>
                      Remove
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {entryVideo ? (
                    <>
                      Has a video.{" "}
                      <a href={entryVideo} target="_blank" rel="noreferrer" className="underline">
                        Watch it
                      </a>
                      . Choosing another file replaces it.
                    </>
                  ) : (
                    "No video yet."
                  )}{" "}
                  An MP4 of 8 MB or less. Anyone with the link can watch it, whatever the audience above.
                </p>
              </div>
            )}
          </div>
          <DialogFooter className="gap-2 sm:justify-between">
            {editing !== "new" ? (
              confirmDelete ? (
                <Button variant="destructive" onClick={remove}>
                  Yes, delete it and its history
                </Button>
              ) : (
                <Button variant="outline" onClick={() => setConfirmDelete(true)}>
                  Delete
                </Button>
              )
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button
                onClick={save}
                disabled={saving || !draft.title.trim() || !draft.summary.trim() || !draft.body.trim() || (editing === "new" && !draft.slug)}
              >
                {saving ? "Saving..." : "Save"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
