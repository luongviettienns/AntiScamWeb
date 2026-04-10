import { z } from "zod";

export const benchmarkModeSchema = z.enum(["prompt_only", "rag", "rag_context", "research"]);

export const benchmarkRequestSchema = z.object({
  mode: benchmarkModeSchema.optional(),
});
