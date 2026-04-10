import { z } from "zod";

export const retrievalSearchSchema = z.object({
  query: z.string().trim().min(1).max(1000),
  topK: z.number().int().min(1).max(20).default(5),
  strategy: z.enum(["lexical", "semantic", "hybrid"]).optional(),
  filters: z
    .object({
      sourceTypes: z.array(z.enum(["OFFICIAL", "NEWS", "COMMUNITY", "INTERNAL", "FAQ"])).optional(),
      categories: z.array(z.string().trim().min(1).max(120)).optional(),
    })
    .optional()
    .default({}),
});
