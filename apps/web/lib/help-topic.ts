const NOT_A_VENUE = new Set(["account", "api-keys"])
const AN_ID = /^(\d+|[0-9a-f]{8}-[0-9a-f-]{27})$/i

export function pageHelpTopic(pathname: string | null): string | null {
  const parts = (pathname ?? "").split("/").filter(Boolean)
  if (parts[0] !== "dashboard") return null
  const rest = parts.slice(1)
  if (rest.length > 0 && !NOT_A_VENUE.has(rest[0])) rest.shift()
  const named = rest.filter((part) => !AN_ID.test(part))
  return `page.${named.length > 0 ? named.join(".") : "overview"}`
}
