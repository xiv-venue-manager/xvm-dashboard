"use client"

import { useEffect, useId, useRef, useState } from "react"
import { Check, ChevronDown } from "lucide-react"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

export interface SearchableOption {
  value: string
  label: string
  searchText?: string
  color?: number
}

interface SearchableSelectProps {
  id?: string
  ariaLabel?: string
  value: string
  onChange: (value: string) => void
  options: SearchableOption[]
  placeholder?: string
  disabled?: boolean
  className?: string
}

export function SearchableSelect({
  id,
  ariaLabel,
  value,
  onChange,
  options,
  placeholder = "Select…",
  disabled,
  className,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [active, setActive] = useState(0)
  const listId = useId()
  const anchorRef = useRef<HTMLDivElement>(null)

  const selected = options.find((o) => o.value === value)
  const needle = query.trim().toLowerCase()
  const shown = needle ? options.filter((o) => (o.searchText ?? o.label).toLowerCase().includes(needle)) : options

  const activeIndex = Math.min(active, shown.length - 1)
  const optionId = (i: number) => `${listId}-${i}`

  useEffect(() => {
    if (open && activeIndex >= 0) document.getElementById(`${listId}-${activeIndex}`)?.scrollIntoView({ block: "nearest" })
  }, [open, activeIndex, listId])

  function close() {
    setOpen(false)
    setQuery("")
  }

  function openList() {
    if (open) return
    setActive(Math.max(0, options.findIndex((o) => o.value === value)))
    setOpen(true)
  }

  function choose(o: SearchableOption) {
    onChange(o.value)
    close()
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault()
      if (!open) return openList()
      const step = e.key === "ArrowDown" ? 1 : -1
      setActive(Math.max(0, Math.min(shown.length - 1, activeIndex + step)))
    } else if (e.key === "Home" && open) {
      e.preventDefault()
      setActive(0)
    } else if (e.key === "End" && open) {
      e.preventDefault()
      setActive(Math.max(0, shown.length - 1))
    } else if (e.key === "Enter" && open) {
      e.preventDefault()
      if (shown[activeIndex]) choose(shown[activeIndex])
    } else if (e.key === "Tab" && open) {
      close()
    }
  }

  return (
    <Popover open={open} onOpenChange={(next) => (next ? openList() : close())}>
      <PopoverAnchor asChild>
        <div ref={anchorRef} className="relative">
          <input
            id={id}
            aria-label={ariaLabel}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
            autoComplete="off"
            disabled={disabled}
            value={open ? query : (selected?.label ?? "")}
            placeholder={open ? (selected?.label ?? placeholder) : placeholder}
            onFocus={openList}
            onClick={openList}
            onKeyDown={onKeyDown}
            onChange={(e) => {
              openList()
              setActive(0)
              setQuery(e.target.value)
            }}
            className={cn(
              "border-[rgba(0,180,255,0.2)] hover:border-[rgba(0,180,255,0.4)] focus-visible:border-[rgba(0,180,255,0.5)] focus-visible:ring-[rgba(0,180,255,0.2)] bg-[rgba(0,180,255,0.04)] h-9 w-full truncate rounded-lg border py-2 pr-9 pl-3 text-sm outline-none transition-[color,border-color,box-shadow] focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 placeholder:text-muted-foreground",
              open && "rounded-b-none",
              className
            )}
          />
          <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 opacity-50" />
        </div>
      </PopoverAnchor>
      <PopoverContent
        align="start"
        sideOffset={-1}
        onOpenAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          if (anchorRef.current?.contains(e.target as Node)) e.preventDefault()
        }}
        className="w-(--radix-popover-trigger-width) rounded-t-none p-1"
      >
        <div id={listId} role="listbox" className="max-h-56 overflow-y-auto">
          {shown.length === 0 ? (
            <p className="px-2 py-1.5 text-sm text-muted-foreground">No matches</p>
          ) : (
            shown.map((o, i) => (
              <button
                key={o.value}
                id={optionId(i)}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={o.value === value}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none",
                  i === activeIndex && "bg-accent"
                )}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(o)}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {o.color ? (
                    <span
                      aria-hidden
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: `#${o.color.toString(16).padStart(6, "0")}` }}
                    />
                  ) : null}
                  <span className="truncate">{o.label}</span>
                </span>
                {o.value === value && <Check className="size-4 shrink-0" />}
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
