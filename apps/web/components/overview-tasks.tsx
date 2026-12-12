"use client"

import { useState } from "react"
import { CheckCircle2, Circle, ListTodo } from "lucide-react"
import { cn } from "@/lib/utils"

interface Task {
  id: string
  title: string
  dueDate?: string | null
  priority?: string | null
}

export function OverviewTasks({ slug, tasks }: { slug: string; tasks: Task[] }) {
  const [done, setDone] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string | null>(null)

  const mark = (id: string, isDone: boolean) =>
    setDone((prev) => {
      const next = new Set(prev)
      if (isDone) next.add(id)
      else next.delete(id)
      return next
    })

  const toggle = async (id: string) => {
    const completing = !done.has(id)
    setError(null)
    mark(id, completing)
    try {
      const res = await fetch(`/api/venues/${slug}/tasks/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: completing ? "complete" : "reopen" }),
      })
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Could not update the task")
    } catch (err) {
      mark(id, !completing)
      setError(err instanceof Error ? err.message : "Could not update the task")
    }
  }

  const open = tasks.filter((t) => !done.has(t.id))

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2 -mx-5 -mt-5 px-5 py-3 mb-4 border-b border-[var(--blue-008)] font-semibold text-sm">
        <ListTodo className="w-4 h-4 text-[var(--xiv-blue)]" />
        Open tasks
        <span className="ml-auto text-xs text-[var(--fg-faint)] font-normal">{open.length} open</span>
      </div>
      {error && (
        <p role="alert" className="px-3 pb-1 text-xs text-destructive">
          {error}
        </p>
      )}
      {tasks.map((t) => {
        const checked = done.has(t.id)
        return (
          <button
            key={t.id}
            onClick={() => toggle(t.id)}
            className={cn(
              "w-full flex items-start gap-3 px-3 py-2.5 rounded-lg text-left transition-colors",
              "hover:bg-[var(--blue-007)] border border-transparent hover:border-[var(--blue-008)]",
              checked && "opacity-50"
            )}
          >
            {checked ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[var(--success-text)]" />
            ) : (
              <Circle className="h-4 w-4 shrink-0 mt-0.5 text-muted-foreground" />
            )}
            <div className="flex-1 min-w-0">
              <p className={cn("text-sm", checked && "line-through text-muted-foreground")}>{t.title}</p>
              {t.dueDate && !checked && <p className="text-xs text-muted-foreground mt-0.5">Due {t.dueDate}</p>}
            </div>
          </button>
        )
      })}
    </div>
  )
}
