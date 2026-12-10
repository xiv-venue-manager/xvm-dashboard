import { describe, it, expect } from "vitest"
import { pageHelpTopic } from "./help-topic"

describe("pageHelpTopic", () => {
  it("drops the venue slug", () => {
    expect(pageHelpTopic("/dashboard/the-lilypad-lounge/staff/roles")).toBe("page.staff.roles")
  })
  it("names a venue's home page overview", () => {
    expect(pageHelpTopic("/dashboard/the-lilypad-lounge")).toBe("page.overview")
  })
  it("keeps account-level pages as they are", () => {
    expect(pageHelpTopic("/dashboard/api-keys")).toBe("page.api-keys")
    expect(pageHelpTopic("/dashboard/account/profile")).toBe("page.account.profile")
  })
  it("drops numeric and uuid ids so detail pages share a topic", () => {
    expect(pageHelpTopic("/dashboard/v/events/42")).toBe("page.events")
    expect(pageHelpTopic("/dashboard/v/events/3f2b8c1e-1111-4222-8333-944455556666/edit")).toBe("page.events.edit")
  })
  it("returns nothing outside the dashboard", () => {
    expect(pageHelpTopic("/discover")).toBeNull()
    expect(pageHelpTopic(null)).toBeNull()
  })
})
