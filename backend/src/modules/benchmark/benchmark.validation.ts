import { z } from "zod";

export const benchmarkModeSchema = z.enum(["prompt_only", "rag", "rag_context", "research", "semantic", "hybrid"]);

export const benchmarkRequestSchema = z.object({
  mode: benchmarkModeSchema.optional(),
});
