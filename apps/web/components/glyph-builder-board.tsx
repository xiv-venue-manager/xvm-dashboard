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
import { MAX_LINES, estimateLines } from "@/lib/glyph-lines"
import {
  GLYPH_MESSAGE_LIMIT,
  counterTone,
  hasEmoji,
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
  const lines = estimateLines(text)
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
    if (busy) return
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
        body: JSON.stringify({
          name: name.trim(),
          ...(selectedId === null || text !== saved.text ? { tokens: textToTokens(text) } : {}),
        }),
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
        <Button type="button" variant="outline" className="w-full" onClick={() => open(null)} disabled={busy}>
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
                  disabled={busy}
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
            disabled={!canManage || busy}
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
            readOnly={busy}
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
                Each symbol counts as 3, and letters with accents count as 2.
              </p>
              {hasEmoji(text) && (
                <p className="text-xs text-amber-400" role="status">
                  Emoji cannot be typed into the in-game box. Remove them, or the message will not paste.
                </p>
              )}
              {lines > MAX_LINES && (
                <p className="text-xs text-amber-400" role="status">
                  This looks like {lines} lines. The in-game box holds {MAX_LINES}, so the end would be cut off. The
                  estimate can be a character or two out.
                </p>
              )}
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
