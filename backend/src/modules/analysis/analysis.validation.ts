import { z } from "zod";

export const analysisPreviewSchema = z.object({
  content: z.string().trim().min(1).max(10000),
  mode: z.enum(["prompt_only", "rag", "rag_context"]).default("prompt_only"),
  conversationId: z.string().trim().min(1).optional(),
});
