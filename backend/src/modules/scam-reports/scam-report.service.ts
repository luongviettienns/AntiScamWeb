import { logger } from "../../config/logger.js";
import { AppError } from "../../utils/app-error.js";
import { normalizePhoneNumber } from "../../utils/phone.js";
import { ApprovedPhoneKnowledgeService } from "./approved-phone-knowledge.service.js";
import { ScamReportRepository } from "./scam-report.repository.js";

function mapReport(report: {
  id: string;
  rawPhoneNumber: string;
  normalizedPhone: string;
  scamTactic: string;
  details: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewNote: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  reporter?: { id: string; name: string; email: string };
  reviewedBy?: { id: string; name: string; email: string } | null;
  approvedPhone?: {
    id: string;
    displayPhoneNumber: string;
    normalizedPhone: string;
    primaryScamTactic: string;
    moderationSummary: string | null;
    firstApprovedAt: Date;
    lastApprovedAt: Date;
  } | null;
}) {
  return {
    id: report.id,
    phoneNumber: report.rawPhoneNumber,
    normalizedPhone: report.normalizedPhone,
    scamTactic: report.scamTactic,
    details: report.details,
    status: report.status,
    reviewNote: report.reviewNote,
    reviewedAt: report.reviewedAt,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
    reporter: report.reporter,
    reviewedBy: report.reviewedBy ?? null,
    approvedPhone: report.approvedPhone
      ? {
          id: report.approvedPhone.id,
          phoneNumber: report.approvedPhone.displayPhoneNumber,
          normalizedPhone: report.approvedPhone.normalizedPhone,
          primaryScamTactic: report.approvedPhone.primaryScamTactic,
          moderationSummary: report.approvedPhone.moderationSummary,
          firstApprovedAt: report.approvedPhone.firstApprovedAt,
          lastApprovedAt: report.approvedPhone.lastApprovedAt,
        }
      : null,
  };
}

export class ScamReportService {
  constructor(
    private readonly repository: ScamReportRepository,
    private readonly approvedPhoneKnowledgeService: ApprovedPhoneKnowledgeService,
  ) {}

  async createReport(userId: string, payload: {
    phoneNumber: string;
    scamTactic: string;
    details?: string | null;
  }) {
    const normalizedPhone = normalizePhoneNumber(payload.phoneNumber);
    if (!normalizedPhone) {
      throw new AppError(400, "INVALID_PHONE_NUMBER", "Phone number is invalid");
    }

    const report = await this.repository.createReport({
      reporterUserId: userId,
      rawPhoneNumber: payload.phoneNumber.trim(),
      normalizedPhone,
      scamTactic: payload.scamTactic.trim(),
      details: payload.details?.trim() || null,
    });

    return mapReport(report);
  }

  async listMine(userId: string, query: { limit: number; cursor?: string }) {
    const reports = await this.repository.listReportsByUser({
      userId,
      limit: query.limit,
      cursor: query.cursor,
    });

    const hasMore = reports.length > query.limit;
    const visibleReports = hasMore ? reports.slice(0, query.limit) : reports;

    return {
      items: visibleReports.map(mapReport),
      pagination: {
        cursor: hasMore ? visibleReports[visibleReports.length - 1]?.id ?? null : null,
        hasMore,
      },
    };
  }

  async listAdmin(query: {
    limit: number;
    cursor?: string;
    status?: "PENDING" | "APPROVED" | "REJECTED";
    phoneNumber?: string;
  }) {
    const normalizedPhone = query.phoneNumber ? normalizePhoneNumber(query.phoneNumber) ?? undefined : undefined;
    const reports = await this.repository.listAdminReports({
      limit: query.limit,
      cursor: query.cursor,
      status: query.status,
      normalizedPhone,
    });

    const hasMore = reports.length > query.limit;
    const visibleReports = hasMore ? reports.slice(0, query.limit) : reports;

    return {
      items: visibleReports.map(mapReport),
      pagination: {
        cursor: hasMore ? visibleReports[visibleReports.length - 1]?.id ?? null : null,
        hasMore,
      },
    };
  }

  async getById(id: string) {
    const report = await this.repository.findReportById(id);
    if (!report) {
      throw new AppError(404, "NOT_FOUND", "Scam report not found");
    }

    return mapReport(report);
  }

  async approve(reportId: string, reviewerUserId: string, payload: {
    reviewNote?: string | null;
    moderationSummary?: string | null;
    primaryScamTactic?: string;
  }) {
    const existing = await this.repository.findReportById(reportId);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Scam report not found");
    }

    if (existing.status === "APPROVED") {
      throw new AppError(409, "CONFLICT", "Scam report is already approved");
    }

    const report = await this.repository.approveReport({
      reportId,
      reviewerUserId,
      reviewNote: payload.reviewNote?.trim() || null,
      moderationSummary: payload.moderationSummary?.trim() || null,
      primaryScamTactic: payload.primaryScamTactic?.trim(),
    });

    if (!report) {
      throw new AppError(404, "NOT_FOUND", "Scam report not found");
    }

    if (report.approvedPhone?.id) {
      try {
        const syncResult = await this.approvedPhoneKnowledgeService.syncApprovedPhoneKnowledge(report.approvedPhone.id);
        logger.info(
          {
            reportId,
            approvedPhoneId: report.approvedPhone.id,
            knowledgeDocumentId: syncResult.knowledgeDocumentId,
            chunkCount: syncResult.chunkCount,
            approvedReportCount: syncResult.approvedReportCount,
          },
          "Approved scam phone knowledge synced",
        );
      } catch (error) {
        logger.error(
          {
            reportId,
            approvedPhoneId: report.approvedPhone.id,
            errorMessage: error instanceof Error ? error.message : String(error),
          },
          "Failed to sync approved scam phone knowledge",
        );
      }
    }

    return mapReport(report);
  }

  async reject(reportId: string, reviewerUserId: string, payload: { reviewNote: string }) {
    const existing = await this.repository.findReportById(reportId);
    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "Scam report not found");
    }

    if (existing.status === "APPROVED") {
      throw new AppError(409, "CONFLICT", "Approved reports cannot be rejected");
    }

    const report = await this.repository.rejectReport({
      reportId,
      reviewerUserId,
      reviewNote: payload.reviewNote.trim(),
    });

    return mapReport(report);
  }
}
