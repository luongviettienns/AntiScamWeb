import { prisma } from "../../config/prisma.js";

type ReportStatus = "PENDING" | "APPROVED" | "REJECTED";

export class ScamReportRepository {
  async createReport(params: {
    reporterUserId: string;
    rawPhoneNumber: string;
    normalizedPhone: string;
    scamTactic: string;
    details?: string | null;
  }) {
    return prisma.scamPhoneReport.create({
      data: {
        reporterUserId: params.reporterUserId,
        rawPhoneNumber: params.rawPhoneNumber,
        normalizedPhone: params.normalizedPhone,
        scamTactic: params.scamTactic,
        details: params.details ?? null,
      },
    });
  }

  async listReportsByUser(params: {
    userId: string;
    limit: number;
    cursor?: string;
  }) {
    return prisma.scamPhoneReport.findMany({
      where: {
        reporterUserId: params.userId,
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...(params.cursor
        ? {
            cursor: { id: params.cursor },
            skip: 1,
          }
        : {}),
      take: params.limit + 1,
      include: {
        approvedPhone: true,
      },
    });
  }

  async listAdminReports(params: {
    limit: number;
    cursor?: string;
    status?: ReportStatus;
    normalizedPhone?: string;
  }) {
    return prisma.scamPhoneReport.findMany({
      where: {
        ...(params.status ? { status: params.status } : {}),
        ...(params.normalizedPhone ? { normalizedPhone: params.normalizedPhone } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...(params.cursor
        ? {
            cursor: { id: params.cursor },
            skip: 1,
          }
        : {}),
      take: params.limit + 1,
      include: {
        reporter: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        reviewedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        approvedPhone: true,
      },
    });
  }

  async findReportById(id: string) {
    return prisma.scamPhoneReport.findUnique({
      where: { id },
      include: {
        reporter: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        reviewedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        approvedPhone: true,
      },
    });
  }

  async approveReport(params: {
    reportId: string;
    reviewerUserId: string;
    reviewNote?: string | null;
    moderationSummary?: string | null;
    primaryScamTactic?: string;
  }) {
    return prisma.$transaction(async (tx) => {
      const report = await tx.scamPhoneReport.findUnique({
        where: { id: params.reportId },
      });

      if (!report) {
        return null;
      }

      const approvedPhone = await tx.approvedScamPhone.upsert({
        where: {
          normalizedPhone: report.normalizedPhone,
        },
        create: {
          normalizedPhone: report.normalizedPhone,
          displayPhoneNumber: report.rawPhoneNumber,
          primaryScamTactic: params.primaryScamTactic ?? report.scamTactic,
          moderationSummary: params.moderationSummary ?? report.details ?? null,
          approvedByUserId: params.reviewerUserId,
          latestReportId: report.id,
        },
        update: {
          displayPhoneNumber: report.rawPhoneNumber,
          primaryScamTactic: params.primaryScamTactic ?? report.scamTactic,
          moderationSummary: params.moderationSummary ?? report.details ?? null,
          approvedByUserId: params.reviewerUserId,
          latestReportId: report.id,
          lastApprovedAt: new Date(),
        },
      });

      const updatedReport = await tx.scamPhoneReport.update({
        where: { id: params.reportId },
        data: {
          status: "APPROVED",
          reviewedByUserId: params.reviewerUserId,
          reviewNote: params.reviewNote ?? null,
          reviewedAt: new Date(),
          approvedPhoneId: approvedPhone.id,
        },
        include: {
          reporter: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          reviewedBy: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          approvedPhone: true,
        },
      });

      return updatedReport;
    });
  }

  async rejectReport(params: {
    reportId: string;
    reviewerUserId: string;
    reviewNote: string;
  }) {
    return prisma.scamPhoneReport.update({
      where: { id: params.reportId },
      data: {
        status: "REJECTED",
        reviewedByUserId: params.reviewerUserId,
        reviewNote: params.reviewNote,
        reviewedAt: new Date(),
      },
      include: {
        reporter: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        reviewedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        approvedPhone: true,
      },
    });
  }

  async findApprovedPhoneByNormalized(normalizedPhone: string) {
    return prisma.approvedScamPhone.findUnique({
      where: { normalizedPhone },
    });
  }

  async findApprovedPhoneById(id: string) {
    return prisma.approvedScamPhone.findUnique({
      where: { id },
      include: {
        latestReport: true,
        knowledgeDocument: true,
      },
    });
  }

  async listRecentApprovedReportsByNormalizedPhone(normalizedPhone: string, limit: number) {
    return prisma.scamPhoneReport.findMany({
      where: {
        normalizedPhone,
        status: "APPROVED",
      },
      orderBy: [{ reviewedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      take: limit,
      include: {
        approvedPhone: true,
        reviewedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });
  }

  async countApprovedReportsByNormalizedPhone(normalizedPhone: string) {
    return prisma.scamPhoneReport.count({
      where: {
        normalizedPhone,
        status: "APPROVED",
      },
    });
  }

  async updateApprovedPhoneKnowledgeDocument(params: {
    approvedPhoneId: string;
    knowledgeDocumentId: string | null;
  }) {
    return prisma.approvedScamPhone.update({
      where: { id: params.approvedPhoneId },
      data: {
        knowledgeDocumentId: params.knowledgeDocumentId,
      },
    });
  }
}
