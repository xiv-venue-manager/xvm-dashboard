import { describe, it, expect } from "vitest"
import { MAX_UPLOAD_BYTES } from "./upload-limits"
import { helpVideoProblem } from "./help-video"

const file = (type: string, size: number) => ({ type, size }) as File

describe("helpVideoProblem", () => {
  it("accepts an MP4 up to the limit", () => {
    expect(helpVideoProblem(file("video/mp4", 1))).toBeNull()
    expect(helpVideoProblem(file("video/mp4", MAX_UPLOAD_BYTES))).toBeNull()
  })

  it("rejects anything that is not an MP4", () => {
    expect(helpVideoProblem(file("video/webm", 1000))).toMatch(/MP4/)
    expect(helpVideoProblem(file("image/gif", 1000))).toMatch(/MP4/)
    expect(helpVideoProblem(file("", 1000))).toMatch(/MP4/)
  })

  it("rejects an empty file", () => {
    expect(helpVideoProblem(file("video/mp4", 0))).toMatch(/empty/i)
  })

  it("rejects a file over 8 MB and says how big it was", () => {
    const problem = helpVideoProblem(file("video/mp4", MAX_UPLOAD_BYTES + 1))
    expect(problem).toMatch(/limit is 8 MB/)
    expect(problem).toMatch(/8\.0 MB/)
  })

  it("reports the real size of a much larger file", () => {
    expect(helpVideoProblem(file("video/mp4", 12 * 1024 * 1024))).toMatch(/12\.0 MB/)
  })
})
