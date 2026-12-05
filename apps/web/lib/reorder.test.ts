import { describe, it, expect } from "vitest"
import { reorderChanges } from "./reorder"

const row = (id: number, sort_order: number) => ({ id, sort_order })

describe("reorderChanges", () => {
  it("swaps two neighbours with distinct positions", () => {
    expect(reorderChanges([row(1, 0), row(2, 1), row(3, 2)], 0, 1)).toEqual([
      { id: 2, sortOrder: 0 },
      { id: 1, sortOrder: 1 },
    ])
  })

  it("moves a row that shares its position with a neighbour", () => {
    const changes = reorderChanges([row(1, 5), row(2, 5), row(3, 5)], 1, -1)
    expect(changes).toContainEqual({ id: 2, sortOrder: 0 })
    expect(changes).toContainEqual({ id: 1, sortOrder: 1 })
    expect(changes.length).toBeGreaterThan(0)
  })

  it("does nothing past either end", () => {
    expect(reorderChanges([row(1, 0), row(2, 1)], 0, -1)).toEqual([])
    expect(reorderChanges([row(1, 0), row(2, 1)], 1, 1)).toEqual([])
  })
})
