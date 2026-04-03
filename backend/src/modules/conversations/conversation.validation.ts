import { z } from "zod";

export const createConversationSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
});

export const updateConversationSchema = z.object({
  title: z.string().trim().min(1).max(255),
});
