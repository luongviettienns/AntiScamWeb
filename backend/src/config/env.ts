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
});

export const env = envSchema.parse(process.env);
