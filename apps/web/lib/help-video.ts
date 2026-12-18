import { MAX_UPLOAD_BYTES } from "./upload-limits"

const MEGABYTE = 1024 * 1024

export function helpVideoProblem(file: Pick<File, "type" | "size">): string | null {
  if (file.type !== "video/mp4") return "The video has to be an MP4."
  if (file.size === 0) return "That file is empty."
  if (file.size > MAX_UPLOAD_BYTES) {
    return `That video is ${(file.size / MEGABYTE).toFixed(1)} MB. The limit is ${MAX_UPLOAD_BYTES / MEGABYTE} MB.`
  }
  return null
}
