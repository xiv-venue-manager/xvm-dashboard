import { describe, expect, it } from "vitest"
import { sellableServices } from "./sellable-services"

const sour = { id: 1, position_ids: [1] }
const set = { id: 2, position_ids: [2] }
const both = { id: 3, position_ids: [1, 2] }
const unassigned = { id: 4, position_ids: [] }

describe("sellableServices", () => {
  it("keeps only the services granted to one of the member's roles", () => {
    expect(sellableServices([sour, set, both], [1])).toEqual([sour, both])
  })

  it("covers every role the member holds", () => {
    expect(sellableServices([sour, set, unassigned], [1, 2])).toEqual([sour, set])
  })

  it("offers nothing for a service that no role is granted, like the old plugin did", () => {
    expect(sellableServices([unassigned], [1, 2])).toEqual([])
  })

  it("offers nothing to a member with no roles, owners and managers included", () => {
    expect(sellableServices([sour, set], [])).toEqual([])
  })
})
