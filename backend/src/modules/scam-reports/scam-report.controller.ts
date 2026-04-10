import type { Request, Response } from "express";
import { sendSuccess } from "../../utils/api-response.js";
import {
  approveScamReportSchema,
  createScamReportSchema,
  listAdminScamReportsQuerySchema,
  listMyScamReportsQuerySchema,
  rejectScamReportSchema,
} from "./scam-report.validation.js";

function getId(req: Request) {
  return Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
}

function getUserId(req: Request) {
  if (!req.user?.id) {
    throw new Error("Authenticated user is required");
  }

  return req.user.id;
}

type ScamReportControllerService = {
  createReport: (userId: string, payload: {
    phoneNumber: string;
    scamTactic: string;
    details?: string | null;
  }) => Promise<unknown>;
  listMine: (userId: string, query: { limit: number; cursor?: string }) => Promise<unknown>;
  listAdmin: (query: {
    limit: number;
    cursor?: string;
    status?: "PENDING" | "APPROVED" | "REJECTED";
    phoneNumber?: string;
  }) => Promise<unknown>;
  getById: (id: string) => Promise<unknown>;
  approve: (reportId: string, reviewerUserId: string, payload: {
    reviewNote?: string | null;
    moderationSummary?: string | null;
    primaryScamTactic?: string;
  }) => Promise<unknown>;
  reject: (reportId: string, reviewerUserId: string, payload: { reviewNote: string }) => Promise<unknown>;
};

export class ScamReportController {
  constructor(private readonly service: ScamReportControllerService) {}

  create = async (req: Request, res: Response) => {
    const body = createScamReportSchema.parse(req.body);
    const result = await this.service.createReport(getUserId(req), body);
    return sendSuccess(res, result, 201);
  };

  listMine = async (req: Request, res: Response) => {
    const query = listMyScamReportsQuerySchema.parse(req.query);
    const result = await this.service.listMine(getUserId(req), query);
    return sendSuccess(res, result);
  };

  listAdmin = async (req: Request, res: Response) => {
    const query = listAdminScamReportsQuerySchema.parse(req.query);
    const result = await this.service.listAdmin(query);
    return sendSuccess(res, result);
  };

  getById = async (req: Request, res: Response) => {
    const result = await this.service.getById(getId(req));
    return sendSuccess(res, result);
  };

  approve = async (req: Request, res: Response) => {
    const body = approveScamReportSchema.parse(req.body);
    const result = await this.service.approve(getId(req), getUserId(req), body);
    return sendSuccess(res, result);
  };

  reject = async (req: Request, res: Response) => {
    const body = rejectScamReportSchema.parse(req.body);
    const result = await this.service.reject(getId(req), getUserId(req), body);
    return sendSuccess(res, result);
  };
}
