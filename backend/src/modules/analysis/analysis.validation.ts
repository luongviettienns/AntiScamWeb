import { z } from "zod";

export const analysisPreviewSchema = z.object({
  content: z.string().trim().min(1).max(10000),
  mode: z.enum(["auto", "prompt_only", "rag", "rag_context", "research"]).default("auto"),
  conversationId: z.string().trim().min(1).optional(),
});
