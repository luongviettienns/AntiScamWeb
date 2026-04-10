import { z } from "zod";

export const testGeminiApiKeySchema = z.object({
  apiKey: z.string().trim().min(10, "API key không hợp lệ"),
});

export const updateGeminiApiKeySchema = z.object({
  apiKey: z.string().trim().min(10, "API key không hợp lệ"),
  applyImmediately: z.boolean().optional().default(false),
});
