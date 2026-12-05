import { z } from "zod"

export const glyphNameSchema = z.string().trim().min(1).max(100)

export const glyphTokensSchema = z
  .array(z.object({ type: z.enum(["text", "symbol"]), value: z.string().min(1).max(192) }))
  .max(192)
