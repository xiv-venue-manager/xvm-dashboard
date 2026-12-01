"use client"

import { useRef, useState, useCallback } from "react"
import { ImageIcon, Trash2, Upload } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { ImageCropper } from "@/components/image-cropper"
import { ApiError, apiFetch, apiRoute } from "@/lib/api-fetch"

interface LogoUploadProps {
  venueSlug: string
  initialUrl: string | null
  galleryImages: string[]
  onUpdate: (url: string | null) => void
}

type Tab = "upload" | "gallery"
type Stage = "idle" | "cropping" | "saving"

export function LogoUpload({ venueSlug, initialUrl, galleryImages, onUpdate }: LogoUploadProps) {
  const [savedUrl, setSavedUrl] = useState<string | null>(initialUrl)
  const [tab, setTab] = useState<Tab>("upload")
  const [stage, setStage] = useState<Stage>("idle")
  const [source, setSource] = useState<string | null>(null)
  const [removing, setRemoving] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const loadImage = useCallback((src: string) => {
    setSource(src)
    setStage("cropping")
  }, [])

  const handleFile = (file: File) => {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("JPEG, PNG or WebP only")
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Max 10 MB")
      return
    }
    const reader = new FileReader()
    reader.onload = (e) => {
      if (e.target?.result) loadImage(e.target.result as string)
    }
    reader.onerror = () => toast.error("Failed to read file")
    reader.readAsDataURL(file)
  }

  const handleGalleryPick = (url: string) => {
    loadImage(`/api/proxy-image?url=${encodeURIComponent(url)}`)
  }

  // ── Crop + upload ───────────────────────────────────────────────────────
  const saveBlob = async (blob: Blob) => {
    setStage("saving")
    try {
      const { uploadUrl, storedUrl } = await apiRoute<{ uploadUrl: string; storedUrl: string }>("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: "logo.jpg", contentType: "image/jpeg", size: blob.size }),
      })

      await apiFetch(uploadUrl, { method: "PUT", body: blob, headers: { "Content-Type": "image/jpeg" } })

      await apiRoute("/api/venues/[venueId]", {
        params: { venueId: venueSlug },
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ logoUrl: storedUrl }),
      })

      setSavedUrl(storedUrl)
      onUpdate(storedUrl)
      setStage("idle")
      setSource(null)
      toast.success("Logo updated")
    } catch (e: unknown) {
      toast.error(e instanceof ApiError ? e.message : "Failed to save logo. Please try again.")
      setStage("cropping")
    }
  }

  const remove = async () => {
    if (removing) return
    setRemoving(true)
    try {
      await apiRoute("/api/venues/[venueId]", {
        params: { venueId: venueSlug },
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ logoUrl: null }),
      })
      setSavedUrl(null)
      onUpdate(null)
      toast.success("Logo removed")
    } catch (e: unknown) {
      toast.error(e instanceof ApiError ? e.message : "Failed to remove logo. Please try again.")
    } finally {
      setRemoving(false)
    }
  }

  const cancelCrop = () => {
    setStage("idle")
    setSource(null)
  }

  // ── Render ──────────────────────────────────────────────────────────────
  return (
    <div className="space-y-3">
      {/* Saved state */}
      {stage === "idle" && savedUrl && (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={savedUrl}
            alt="Venue logo"
            className="w-20 h-20 rounded-lg object-cover border border-[var(--blue-015)]"
          />
          <div className="flex flex-col gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              disabled={removing}
              className="h-7 text-xs border-[var(--blue-020)] hover:border-[var(--xiv-blue)]"
            >
              <Upload className="w-3 h-3 mr-1" /> Change
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={remove}
              disabled={removing}
              className="h-7 text-xs border-[rgba(243,139,168,0.3)] text-[var(--destructive)] hover:bg-[var(--destructive-soft)]"
            >
              <Trash2 className="w-3 h-3 mr-1" /> {removing ? "Removing..." : "Remove"}
            </Button>
          </div>
        </div>
      )}

      {/* Idle, no logo yet — show tabs */}
      {stage === "idle" && !savedUrl && (
        <div className="space-y-2">
          <div className="flex gap-2 border-b border-[var(--blue-015)] pb-2">
            {(["upload", "gallery"] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`text-xs px-3 py-1 rounded-md transition-colors ${tab === t ? "bg-[rgba(0,180,255,0.12)] text-[var(--xiv-blue)] border border-[rgba(0,180,255,0.3)]" : "text-muted-foreground hover:text-foreground"}`}
              >
                {t === "upload" ? "Upload image" : "From gallery"}
              </button>
            ))}
          </div>

          {tab === "upload" && (
            <button
              onClick={() => fileInputRef.current?.click()}
              className="w-full border border-dashed border-[var(--blue-015)] rounded-xl p-5 flex flex-col items-center gap-2 text-muted-foreground hover:border-[var(--blue-035)] hover:bg-[var(--blue-007)] transition-colors cursor-pointer"
            >
              <ImageIcon className="w-7 h-7 opacity-40" />
              <span className="text-sm font-medium text-[var(--xiv-blue)]">Upload a logo image</span>
              <p className="text-xs opacity-60">Square images work best · JPEG, PNG or WebP · max 10 MB</p>
            </button>
          )}

          {tab === "gallery" &&
            (galleryImages.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">
                No gallery images yet. Upload some in the Gallery section below.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {galleryImages.map((url) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={url}
                    src={url}
                    alt=""
                    onClick={() => handleGalleryPick(url)}
                    className="w-full aspect-square object-cover rounded-lg border border-[var(--blue-015)] cursor-pointer hover:border-[var(--xiv-blue)] hover:opacity-90 transition-all"
                  />
                ))}
              </div>
            ))}
        </div>
      )}

      {(stage === "cropping" || stage === "saving") && source && (
        <ImageCropper
          src={source}
          frameWidth={200}
          aspect={1}
          outputWidth={256}
          outputHeight={256}
          previewWidth={44}
          saving={stage === "saving"}
          onConfirm={saveBlob}
          onCancel={cancelCrop}
        />
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ""
          if (f) handleFile(f)
        }}
      />
    </div>
  )
}
