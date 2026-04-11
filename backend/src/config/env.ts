import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({
  path: process.env.NODE_ENV === "test" ? ".env.test" : ".env",
  override: true,
});

const envSchema = z.object({
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DB_ALLOW_PUBLIC_KEY_RETRIEVAL: z
    .string()
    .optional()
    .transform((value) => value === "true"),
  DB_SSL: z
    .string()
    .optional()
    .transform((value) => value === "true"),
  JWT_SECRET: z.string().min(1, "JWT_SECRET is required"),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(60_000),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().default(20),
  CHAT_RATE_LIMIT_MAX: z.coerce.number().default(60),
  ENABLE_RETRIEVAL_LOGS: z
    .string()
    .optional()
    .transform((value) => value === "true"),
  GEMINI_TIMEOUT_MS: z.coerce.number().default(30_000),
  GEMINI_MAX_RETRIES: z.coerce.number().default(2),
  GEMINI_API_KEY: z.string().default(""),
  GEMINI_MODEL: z.string().default("gemini-3-flash-preview"),
  GEMINI_FALLBACK_MODELS: z.string().default(""),
  GEMINI_RESEARCH_FALLBACK_MODELS: z.string().default(""),
  SETTINGS_ENCRYPTION_KEY: z.string().min(1, "SETTINGS_ENCRYPTION_KEY is required").default("dev-only-settings-encryption-key-change-me"),
  ENABLE_WEB_GROUNDING: z
    .string()
    .optional()
    .transform((value) => value === "true"),
  GROUNDING_PROVIDER: z.enum(["serper", "google_native"]).default("serper"),
  SERPER_API_KEY: z.string().default(""),
  SERPER_SEARCH_TIMEOUT_MS: z.coerce.number().default(10_000),
  SERPER_MAX_RESULTS: z.coerce.number().int().min(1).max(10).default(5),
  ENABLE_GOOGLE_GROUNDING: z
    .string()
    .optional()
    .transform((value) => value === "true"),
  GEMINI_RESEARCH_MODEL: z.string().default(""),
  RESEARCH_MAX_SOURCES: z.coerce.number().int().min(1).max(10).default(5),
  RETRIEVAL_STRATEGY: z.enum(["lexical", "semantic", "hybrid"]).default("hybrid"),
  SEMANTIC_TOP_K: z.coerce.number().int().min(1).max(20).default(4),
  SEMANTIC_MIN_SCORE: z.coerce.number().min(0).max(1).default(0.2),
  EMBEDDING_PROVIDER: z.enum(["internal", "gemini"]).default("internal"),
  EMBEDDING_MODEL: z.string().default("internal-bow-v1"),
  VECTOR_STORE_PROVIDER: z.enum(["internal", "qdrant"]).default("internal"),
  QDRANT_URL: z.string().default(""),
  QDRANT_API_KEY: z.string().default(""),
  QDRANT_COLLECTION: z.string().default("knowledge_chunks"),
  QDRANT_VECTOR_SIZE: z.coerce.number().int().min(8).max(4096).default(256),
});

export const env = envSchema.parse(process.env);
