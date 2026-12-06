export function GlyphIcon({ codepoint, label, className }: { codepoint: number; label: string; className?: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      className={className}
      style={{ fontFamily: "var(--font-ffxiv-glyphs)", fontStyle: "normal", fontWeight: "normal", lineHeight: 1 }}
    >
      {String.fromCodePoint(codepoint)}
    </span>
  )
}
