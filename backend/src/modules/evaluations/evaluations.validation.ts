import { z } from "zod";

export const createEvaluationRunSchema = z.object({
  name: z.string().trim().min(1).max(191),
  mode: z.enum(["prompt_only", "rag", "rag_context", "research"]),
  datasetName: z.string().trim().min(1).max(191),
});
