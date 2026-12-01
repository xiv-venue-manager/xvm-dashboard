"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { MAX_ZOOM, coverScale, initialCrop, moveBy, sourceRect, zoomTo, type Crop } from "@/lib/crop"

const MARGIN = 20

interface ImageCropperProps {
  src: string
  frameWidth: number
  aspect: number
  outputWidth: number
  outputHeight: number
  previewWidth: number
  saving: boolean
  onConfirm: (blob: Blob) => void
  onCancel: () => void
}

interface Drag {
  pointerX: number
  pointerY: number
  ratio: number
  crop: Crop
}

export function ImageCropper({
  src,
  frameWidth,
  aspect,
  outputWidth,
  outputHeight,
  previewWidth,
  saving,
  onConfirm,
  onCancel,
}: ImageCropperProps) {
  const frame = useMemo(() => ({ width: frameWidth, height: Math.round(frameWidth / aspect) }), [frameWidth, aspect])
  const canvasW = frame.width + MARGIN * 2
  const canvasH = frame.height + MARGIN * 2
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [crop, setCrop] = useState<Crop | null>(null)
  const [failed, setFailed] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const dragRef = useRef<Drag | null>(null)
  const exporting = useRef(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    const el = new Image()
    el.onload = () => {
      if (!el.naturalWidth || !el.naturalHeight) {
        setFailed(true)
        return
      }
      setImg(el)
      setCrop(initialCrop(el.naturalWidth, el.naturalHeight, frame))
    }
    el.onerror = () => setFailed(true)
    el.src = src
  }, [src, frame])

  useEffect(() => {
    if (!img || !crop || !canvasRef.current) return
    const ctx = canvasRef.current.getContext("2d", { willReadFrequently: true })
    if (!ctx) return
    const scale = coverScale(crop.natW, crop.natH, frame) * crop.zoom
    ctx.clearRect(0, 0, canvasW, canvasH)
    ctx.drawImage(img, MARGIN + crop.x, MARGIN + crop.y, crop.natW * scale, crop.natH * scale)
    ctx.fillStyle = "rgba(7,11,20,0.7)"
    ctx.fillRect(0, 0, canvasW, MARGIN)
    ctx.fillRect(0, MARGIN + frame.height, canvasW, MARGIN)
    ctx.fillRect(0, MARGIN, MARGIN, frame.height)
    ctx.fillRect(MARGIN + frame.width, MARGIN, MARGIN, frame.height)
    ctx.strokeStyle = "rgba(0,180,255,0.8)"
    ctx.lineWidth = 2
    ctx.strokeRect(MARGIN + 1, MARGIN + 1, frame.width - 2, frame.height - 2)
  }, [img, crop, frame, canvasW, canvasH])

  const changeZoom = useCallback(
    (zoom: number) => {
      if (!Number.isFinite(zoom)) return
      setCrop((c) => (c ? zoomTo(c, zoom, frame) : c))
    },
    [frame],
  )

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      setCrop((c) => (c ? zoomTo(c, c.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1), frame) : c))
    }
    canvas.addEventListener("wheel", onWheel, { passive: false })
    return () => canvas.removeEventListener("wheel", onWheel)
  }, [img, frame])

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!crop || dragRef.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const rect = e.currentTarget.getBoundingClientRect()
    dragRef.current = { pointerX: e.clientX, pointerY: e.clientY, ratio: canvasW / rect.width, crop }
  }

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current
    if (!drag) return
    setCrop(moveBy(drag.crop, (e.clientX - drag.pointerX) * drag.ratio, (e.clientY - drag.pointerY) * drag.ratio, frame))
  }

  const onPointerUp = () => {
    dragRef.current = null
  }

  const confirm = () => {
    if (!img || !crop) return
    if (exporting.current) return
    exporting.current = true
    setSaveError(null)
    const canvas = document.createElement("canvas")
    canvas.width = outputWidth
    canvas.height = outputHeight
    const ctx = canvas.getContext("2d", { willReadFrequently: true })
    if (!ctx) {
      exporting.current = false
      setSaveError("Could not prepare the image. Please try again.")
      return
    }
    ctx.imageSmoothingQuality = "high"
    ctx.fillStyle = "#070b14"
    ctx.fillRect(0, 0, outputWidth, outputHeight)
    const { sx, sy, sw, sh } = sourceRect(crop, frame)
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outputWidth, outputHeight)
    canvas.toBlob(
      (blob) => {
        if (blob) {
          onConfirm(blob)
          exporting.current = false
        } else {
          exporting.current = false
          setSaveError("Could not prepare the image. Please try again.")
        }
      },
      "image/jpeg",
      0.9,
    )
  }

  if (failed) {
    return (
      <div className="space-y-2">
        <p className="text-xs text-[var(--destructive)]">Could not load that image.</p>
        <Button size="sm" variant="outline" onClick={onCancel} className="text-xs border-[var(--blue-020)]">
          Back
        </Button>
      </div>
    )
  }
  if (!img || !crop) {
    return (
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground animate-pulse">Loading…</p>
        <Button size="sm" variant="outline" onClick={onCancel} className="text-xs border-[var(--blue-020)]">
          Cancel
        </Button>
      </div>
    )
  }

  const previewScale = previewWidth / frame.width
  const scale = coverScale(crop.natW, crop.natH, frame) * crop.zoom

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Drag to position, scroll or use the slider to zoom. The highlighted area is what will be saved.
      </p>
      <div className="flex gap-4 items-start flex-wrap">
        <canvas
          ref={canvasRef}
          width={canvasW}
          height={canvasH}
          aria-label="Crop area"
          className="rounded-lg border border-[var(--blue-015)] cursor-grab active:cursor-grabbing flex-shrink-0 touch-none max-w-full h-auto"
          style={{ background: "#070b14" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
        <div className="flex flex-col items-start gap-1">
          <p className="text-xs text-muted-foreground">Preview</p>
          <div
            className="rounded-lg border border-[var(--blue-015)] overflow-hidden bg-[var(--surface1)]"
            style={{ width: previewWidth, height: frame.height * previewScale }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt=""
              style={{
                width: crop.natW * scale * previewScale,
                height: crop.natH * scale * previewScale,
                marginLeft: crop.x * previewScale,
                marginTop: crop.y * previewScale,
                display: "block",
                maxWidth: "none",
              }}
            />
          </div>
        </div>
      </div>
      <label className="flex items-center gap-3 text-xs text-muted-foreground">
        Zoom
        <input
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={crop.zoom}
          onChange={(e) => changeZoom(Number(e.target.value))}
          className="w-48 accent-[var(--xiv-blue)]"
        />
      </label>
      {saveError && <p role="alert" className="text-xs text-[var(--destructive)]">{saveError}</p>}
      <div className="flex gap-2">
        <Button
          size="sm"
          onClick={confirm}
          disabled={saving}
          className="text-xs bg-[var(--xiv-blue)] text-[#070b14] hover:opacity-90"
        >
          {saving ? "Saving…" : "Save"}
        </Button>
        <Button size="sm" variant="outline" onClick={onCancel} disabled={saving} className="text-xs border-[var(--blue-020)]">
          Cancel
        </Button>
      </div>
    </div>
  )
}
