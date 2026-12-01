import { describe, expect, it } from "vitest"
import { MAX_ZOOM, clampCrop, coverScale, initialCrop, moveBy, sourceRect, zoomTo } from "@/lib/crop"

const square = { width: 200, height: 200 }

describe("coverScale", () => {
  it("is the larger of the two fits, so the frame is always covered", () => {
    expect(coverScale(400, 100, square)).toBe(2)
    expect(coverScale(100, 400, square)).toBe(2)
    expect(coverScale(100, 100, square)).toBe(2)
  })
})

describe("initialCrop", () => {
  it("centres the image at zoom 1", () => {
    expect(initialCrop(400, 100, square)).toEqual({ natW: 400, natH: 100, zoom: 1, x: -300, y: 0 })
  })
})

describe("clampCrop", () => {
  it("keeps the frame covered on every side", () => {
    const c = { natW: 400, natH: 100, zoom: 1, x: 50, y: 50 }
    expect(clampCrop(c, square)).toEqual({ ...c, x: 0, y: 0 })
    expect(clampCrop({ ...c, x: -9999, y: -9999 }, square)).toEqual({ ...c, x: -600, y: 0 })
  })
})

describe("moveBy", () => {
  it("moves by the delta and stops at the edge", () => {
    const c = initialCrop(400, 100, square)
    expect(moveBy(c, 100, 40, square)).toEqual({ ...c, x: -200, y: 0 })
    expect(moveBy(c, 1000, 0, square).x).toBe(0)
  })
})

describe("zoomTo", () => {
  it("keeps the image point under the frame centre where it was", () => {
    const c = initialCrop(100, 100, square)
    const z = zoomTo(c, 2, square)
    expect(z.zoom).toBe(2)
    const r = sourceRect(z, square)
    expect(r.sx + r.sw / 2).toBeCloseTo(50)
    expect(r.sy + r.sh / 2).toBeCloseTo(50)
  })

  it("clamps zoom to 1 and the maximum", () => {
    const c = initialCrop(100, 100, square)
    expect(zoomTo(c, 0.2, square).zoom).toBe(1)
    expect(zoomTo(c, 99, square).zoom).toBe(MAX_ZOOM)
  })

  it("keeps an off-centre point under the frame centre on a non-square frame", () => {
    const wide = { width: 360, height: 189 }
    const moved = moveBy(zoomTo(initialCrop(2000, 1000, wide), 2, wide), 40, 20, wide)
    const before = sourceRect(moved, wide)
    const after = sourceRect(zoomTo(moved, 3, wide), wide)
    expect(after.sx + after.sw / 2).toBeCloseTo(before.sx + before.sw / 2)
    expect(after.sy + after.sh / 2).toBeCloseTo(before.sy + before.sh / 2)
  })

  it("stays inside the image when zooming out from a pinned corner", () => {
    const pinned = moveBy(zoomTo(initialCrop(100, 100, square), 4, square), 99999, 99999, square)
    const out = zoomTo(pinned, 1, square)
    const r = sourceRect(out, square)
    expect(out.zoom).toBe(1)
    expect(out.natW).toBe(100)
    expect(out.natH).toBe(100)
    expect(r.sx).toBeGreaterThanOrEqual(-1e-9)
    expect(r.sy).toBeGreaterThanOrEqual(-1e-9)
    expect(r.sx + r.sw).toBeLessThanOrEqual(100 + 1e-9)
    expect(r.sy + r.sh).toBeLessThanOrEqual(100 + 1e-9)
  })

  it("keeps the source rect inside the image across a sequence of zooms and moves", () => {
    const wide = { width: 360, height: 189 }
    let c = initialCrop(1200, 800, wide)
    for (const zoom of [1, 1.5, 2, 3.7, 4, 1.2, 1]) {
      c = moveBy(moveBy(zoomTo(c, zoom, wide), -500, -500, wide), 123, 77, wide)
      const r = sourceRect(c, wide)
      expect(r.sx).toBeGreaterThanOrEqual(-1e-9)
      expect(r.sy).toBeGreaterThanOrEqual(-1e-9)
      expect(r.sx + r.sw).toBeLessThanOrEqual(1200 + 1e-9)
      expect(r.sy + r.sh).toBeLessThanOrEqual(800 + 1e-9)
    }
  })
})

describe("sourceRect", () => {
  it("is the whole image for a square image at zoom 1", () => {
    const r = sourceRect(initialCrop(100, 100, square), square)
    expect(r.sx).toBeCloseTo(0)
    expect(r.sy).toBeCloseTo(0)
    expect(r.sw).toBeCloseTo(100)
    expect(r.sh).toBeCloseTo(100)
  })

  it("is the middle of a wide image at zoom 1", () => {
    const r = sourceRect(initialCrop(400, 100, square), square)
    expect(r.sx).toBeCloseTo(150)
    expect(r.sy).toBeCloseTo(0)
    expect(r.sw).toBeCloseTo(100)
    expect(r.sh).toBeCloseTo(100)
  })

  it("halves the side at zoom 2", () => {
    const r = sourceRect(zoomTo(initialCrop(100, 100, square), 2, square), square)
    expect(r.sx).toBeCloseTo(25)
    expect(r.sy).toBeCloseTo(25)
    expect(r.sw).toBeCloseTo(50)
    expect(r.sh).toBeCloseTo(50)
  })

  it("covers a non-square frame", () => {
    const wide = { width: 360, height: 189 }
    const r = sourceRect(initialCrop(1200, 1200, wide), wide)
    expect(r.sw).toBeCloseTo(1200)
    expect(r.sh).toBeCloseTo(630)
    expect(r.sy).toBeCloseTo(285)
  })
})
