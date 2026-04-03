import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.email().trim().max(191),
  password: z.string().min(8).max(255),
});

export const loginSchema = z.object({
  email: z.email().trim().max(191),
  password: z.string().min(8).max(255),
});
