import { z } from "zod";

export const createMessageSchema = z.object({
  content: z.string().trim().min(1).max(10000),
  mode: z.enum(["auto", "prompt_only", "rag", "rag_context", "research"]).default("auto"),
  attachments: z.array(z.record(z.string(), z.unknown())).default([]),
});

export const listMessagesQuerySchema = z.object({
  cursor: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
