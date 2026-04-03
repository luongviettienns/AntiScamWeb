import { z } from "zod";

const sourceTypeSchema = z.enum(["OFFICIAL", "NEWS", "COMMUNITY", "INTERNAL", "FAQ"]);
const statusSchema = z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]);
const verificationStatusSchema = z.enum(["UNVERIFIED", "PARTIALLY_VERIFIED", "VERIFIED"]);

export const createKnowledgeSchema = z.object({
  title: z.string().trim().min(1).max(255),
  sourceType: sourceTypeSchema,
  sourceName: z.string().trim().max(191).optional().nullable(),
  sourceUrl: z.url().max(500).optional().nullable(),
  category: z.string().trim().min(1).max(120),
  content: z.string().trim().min(1).max(100_000),
  trustScore: z.number().min(0).max(1),
  language: z.string().trim().min(2).max(10).default("vi"),
  publishedAt: z.iso.datetime().optional().nullable(),
  verificationStatus: verificationStatusSchema.default("UNVERIFIED"),
  editorNote: z.string().trim().max(1000).optional().nullable(),
});

export const updateKnowledgeSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
  sourceType: sourceTypeSchema.optional(),
  sourceName: z.string().trim().max(191).optional().nullable(),
  sourceUrl: z.url().max(500).optional().nullable(),
  category: z.string().trim().min(1).max(120).optional(),
  content: z.string().trim().min(1).max(100_000).optional(),
  trustScore: z.number().min(0).max(1).optional(),
  language: z.string().trim().min(2).max(10).optional(),
  status: statusSchema.optional(),
  publishedAt: z.iso.datetime().optional().nullable(),
  verificationStatus: verificationStatusSchema.optional(),
  editorNote: z.string().trim().max(1000).optional().nullable(),
});

export const listKnowledgeQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().trim().min(1).optional(),
  status: statusSchema.optional(),
});
