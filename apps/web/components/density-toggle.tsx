"use client"

import type { Density } from "@/lib/use-density"

const options: { value: Density; label: string }[] = [
  { value: "comfortable", label: "Comfortable" },
  { value: "compact", label: "Compact" },
]

export function DensityToggle({ value, onChange }: { value: Density; onChange: (next: Density) => void }) {
  return (
    <div
      role="group"
      aria-label="Spacing"
      className="ml-auto flex gap-1 bg-[var(--card)] border border-[var(--blue-015)] rounded-full p-1"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`text-sm font-semibold px-4 py-1.5 rounded-full transition-colors ${
            value === o.value
              ? "bg-[var(--xiv-blue)] text-[var(--xiv-navy)]"
              : "text-muted-foreground hover:text-foreground hover:bg-[var(--blue-007)]"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
