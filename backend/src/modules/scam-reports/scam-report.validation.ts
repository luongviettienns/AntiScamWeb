import { z } from "zod";

const reportStatusSchema = z.enum(["PENDING", "APPROVED", "REJECTED"]);

export const createScamReportSchema = z.object({
  phoneNumber: z.string().trim().min(8).max(64),
  scamTactic: z.string().trim().min(3).max(255),
  details: z.string().trim().max(5000).optional().nullable(),
});

export const listMyScamReportsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().trim().min(1).optional(),
});

export const listAdminScamReportsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().trim().min(1).optional(),
  status: reportStatusSchema.optional(),
  phoneNumber: z.string().trim().min(3).max(64).optional(),
});

export const approveScamReportSchema = z.object({
  reviewNote: z.string().trim().max(2000).optional().nullable(),
  moderationSummary: z.string().trim().max(5000).optional().nullable(),
  primaryScamTactic: z.string().trim().min(3).max(255).optional(),
});

export const rejectScamReportSchema = z.object({
  reviewNote: z.string().trim().min(3).max(2000),
});
