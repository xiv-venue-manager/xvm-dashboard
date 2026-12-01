export const MAX_ZOOM = 4

export interface Frame {
  width: number
  height: number
}

export interface Crop {
  natW: number
  natH: number
  zoom: number
  x: number
  y: number
}

export function coverScale(natW: number, natH: number, frame: Frame): number {
  return Math.max(frame.width / natW, frame.height / natH)
}

function scaleOf(c: Crop, frame: Frame): number {
  return coverScale(c.natW, c.natH, frame) * c.zoom
}

function bound(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function clampCrop(c: Crop, frame: Frame): Crop {
  const scale = scaleOf(c, frame)
  return {
    ...c,
    x: bound(c.x, frame.width - c.natW * scale, 0),
    y: bound(c.y, frame.height - c.natH * scale, 0),
  }
}

export function initialCrop(natW: number, natH: number, frame: Frame): Crop {
  const scale = coverScale(natW, natH, frame)
  return clampCrop(
    { natW, natH, zoom: 1, x: (frame.width - natW * scale) / 2, y: (frame.height - natH * scale) / 2 },
    frame,
  )
}

export function moveBy(c: Crop, dx: number, dy: number, frame: Frame): Crop {
  return clampCrop({ ...c, x: c.x + dx, y: c.y + dy }, frame)
}

export function zoomTo(c: Crop, zoom: number, frame: Frame): Crop {
  const next = bound(zoom, 1, MAX_ZOOM)
  const oldScale = scaleOf(c, frame)
  const newScale = coverScale(c.natW, c.natH, frame) * next
  const cx = frame.width / 2
  const cy = frame.height / 2
  const px = (cx - c.x) / oldScale
  const py = (cy - c.y) / oldScale
  return clampCrop({ ...c, zoom: next, x: cx - px * newScale, y: cy - py * newScale }, frame)
}

export function sourceRect(c: Crop, frame: Frame): { sx: number; sy: number; sw: number; sh: number } {
  const scale = scaleOf(c, frame)
  return { sx: -c.x / scale, sy: -c.y / scale, sw: frame.width / scale, sh: frame.height / scale }
}
